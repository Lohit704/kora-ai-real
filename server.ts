import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { createServer as createViteServer } from 'vite';
import type { ChatMessage, GeminiModelId, MemoryItem, ThinkingDepth } from './src/types/app.ts';
import {
  extractCustomersFromDataSheet,
  GeminiServiceError,
  isGeminiConfigured,
  looksLikeCustomerData,
  shouldAutoRememberMessage,
  streamGeminiChat,
} from './server/services/geminiService.ts';
import {
  clearBankMemories,
  createMemoryBank,
  deleteMemory,
  getHindsightStatus,
  listMemoryBanks,
  retrieveMemory,
  saveMemory,
  saveMemoryBatch,
  searchMemory,
} from './server/services/hindsightService.ts';
import {
  appendMessagesToConversation,
  clearUserConversations,
  createConversation,
  deleteConversation,
  getConversation,
  getUserSettings,
  listConversations,
  updateUserSettings,
  USER_PROFILES,
} from './server/services/conversationStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize Firebase Admin for ID token verification only (requires no IAM role)
let firebaseAdminReady = false;
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const rawCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
    if (rawCfg.projectId && rawCfg.projectId !== 'remixed-project-id') {
      if (!getApps().length) {
        initializeApp({ projectId: rawCfg.projectId });
      }
      firebaseAdminReady = true;
    }
  }
} catch (err) {
  console.warn('[Auth] Firebase Admin token verifier unavailable:', err);
}

interface AuthedRequest extends express.Request {
  authUid?: string;
  authEmail?: string;
}

function sanitizeUserId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const hash = crypto.createHash('sha256').update(trimmed).digest('hex').slice(0, 16);
  return `u_${hash}`;
}

function sanitizeBankId(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return cleaned || fallback;
}

async function requireAuth(
  req: AuthedRequest,
  res: express.Response,
  next: express.NextFunction
) {
  if (!firebaseAdminReady) {
    res.status(503).json({ error: 'Authentication service is not ready yet.' });
    return;
  }

  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please sign in to access your workspace.' });
    return;
  }

  const idToken = header.slice(7).trim();
  if (!idToken) {
    res.status(401).json({ error: 'Authentication token missing. Please sign in again.' });
    return;
  }

  try {
    const decoded = await getAdminAuth(getApp()).verifyIdToken(idToken);
    const scopedUid = sanitizeUserId(decoded.uid);
    if (!scopedUid) {
      res.status(401).json({ error: 'Invalid account identifier. Please sign in again.' });
      return;
    }
    req.authUid = scopedUid;
    req.authEmail = decoded.email;
    next();
  } catch {
    res.status(401).json({ error: 'Your session expired or is invalid. Please sign in again.' });
  }
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  // Health & integration readiness endpoint (never exposes secrets)
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: isGeminiConfigured(),
      hindsight: getHindsightStatus(),
      profiles: USER_PROFILES,
    });
  });

  // Settings endpoints (authenticated)
  app.get('/api/settings', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUid!;
    res.json({
      settings: getUserSettings(userId),
      profiles: USER_PROFILES,
    });
  });

  app.put('/api/settings', requireAuth, (req: AuthedRequest, res) => {
    const body = req.body || {};
    const userId = req.authUid!;
    const validModels: GeminiModelId[] = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
    const validDepths: ThinkingDepth[] = ['low', 'medium', 'high'];

    const patch: Record<string, unknown> = {};
    if (validModels.includes(body.model)) patch.model = body.model;
    if (validDepths.includes(body.thinkingDepth)) patch.thinkingDepth = body.thinkingDepth;
    if (typeof body.systemInstruction === 'string') {
      patch.systemInstruction = body.systemInstruction.slice(0, 2000);
    }
    if (typeof body.activeBankId === 'string') {
      patch.activeBankId = sanitizeBankId(body.activeBankId, 'personal-workspace');
    }
    if (typeof body.autoRecallMemory === 'boolean') {
      patch.autoRecallMemory = body.autoRecallMemory;
    }
    if (body.theme === 'light' || body.theme === 'dark') {
      patch.theme = body.theme;
    }

    const updated = updateUserSettings(userId, patch);
    res.json({ settings: updated });
  });

  // Conversation management endpoints (authenticated)
  app.get('/api/conversations', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUid!;
    res.json({ conversations: listConversations(userId) });
  });

  app.post('/api/conversations', requireAuth, (req: AuthedRequest, res) => {
    const body = req.body || {};
    const userId = req.authUid!;
    const settings = getUserSettings(userId);
    const bankId = sanitizeBankId(body.bankId, settings.activeBankId);
    const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 80) : 'New conversation';

    const conversation = createConversation(userId, bankId, title);
    res.status(201).json({ conversation });
  });

  app.get('/api/conversations/:id', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUid!;
    const conversation = getConversation(userId, req.params.id);
    if (!conversation) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json({ conversation });
  });

  app.delete('/api/conversations/:id', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUid!;
    const deleted = deleteConversation(userId, req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.delete('/api/conversations', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUid!;
    clearUserConversations(userId);
    res.json({ cleared: true });
  });

  // Modular Hindsight Memory & Bank endpoints (authenticated)
  app.get('/api/banks', requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      const userId = req.authUid!;
      const data = await listMemoryBanks(userId);
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/banks', requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      const body = req.body || {};
      const userId = req.authUid!;
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const description = typeof body.description === 'string' ? body.description.trim() : '';

      if (!name || name.length > 64) {
        res.status(400).json({ error: 'Please provide a valid memory bank name (1–64 characters).' });
        return;
      }

      const data = await createMemoryBank(userId, name, description);
      res.status(201).json(data);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/memories', requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      const userId = req.authUid!;
      const settings = getUserSettings(userId);
      const bankId = sanitizeBankId(req.query.bankId, settings.activeBankId);
      const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);

      const data = await retrieveMemory(userId, bankId, limit);
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/memories', requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      const body = req.body || {};
      const userId = req.authUid!;
      const settings = getUserSettings(userId);
      const bankId = sanitizeBankId(body.bankId, settings.activeBankId);
      const content = typeof body.content === 'string' ? body.content.trim() : '';
      const validCategories = ['preference', 'fact', 'project', 'note'] as const;
      const category = validCategories.includes(body.category) ? body.category : 'note';

      if (!content || content.length > 2000) {
        res.status(400).json({ error: 'Memory content must be between 1 and 2000 characters.' });
        return;
      }

      const result = await saveMemory(userId, bankId, content, category);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/memories/search', requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      const body = req.body || {};
      const userId = req.authUid!;
      const settings = getUserSettings(userId);
      const bankId = sanitizeBankId(body.bankId, settings.activeBankId);
      const query = typeof body.query === 'string' ? body.query.trim() : '';
      const limit = Math.min(Math.max(Number(req.query.limit ?? body.limit) || 10, 1), 50);

      const result = await searchMemory(userId, bankId, query, limit);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/memories/:id', requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      const userId = req.authUid!;
      const settings = getUserSettings(userId);
      const bankId = sanitizeBankId(req.query.bankId, settings.activeBankId);
      const result = await deleteMemory(userId, bankId, req.params.id);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/memories', requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      const userId = req.authUid!;
      const settings = getUserSettings(userId);
      const bankId = sanitizeBankId(req.query.bankId, settings.activeBankId);
      const result = await clearBankMemories(userId, bankId);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Primary Gemini streaming chat endpoint (SSE, authenticated)
  app.post('/api/chat', requireAuth, async (req: AuthedRequest, res) => {
    const body = req.body || {};
    const userId = req.authUid!;
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';

    if (!prompt || prompt.length > 16000) {
      res.status(400).json({ error: 'Message prompt must be between 1 and 16,000 characters.' });
      return;
    }

    const settings = getUserSettings(userId);
    const bankId = sanitizeBankId(body.bankId, settings.activeBankId);

    let conversation =
      typeof body.conversationId === 'string' && body.conversationId
        ? getConversation(userId, body.conversationId)
        : null;

    if (!conversation) {
      conversation = createConversation(userId, bankId);
    }

    const useMemory =
      typeof body.useMemory === 'boolean' ? body.useMemory : settings.autoRecallMemory;
    const mode: 'auto' | 'ingest' | 'chat' =
      body.mode === 'ingest' || body.mode === 'chat' ? body.mode : 'auto';

    // Configure SSE stream immediately so the client gets instant feedback
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const shouldAttemptIngest =
        mode === 'ingest' || (mode === 'auto' && looksLikeCustomerData(prompt));

      if (shouldAttemptIngest) {
        sendEvent('meta', {
          conversationId: conversation.id,
          recalledMemories: [],
          model: settings.model,
        });

        // Keep SSE connection alive during multi-customer extraction & Hindsight retention
        const heartbeat = setInterval(() => {
          try {
            res.write(': keepalive\n\n');
          } catch {
            // Stream closed
          }
        }, 3000);

        let extracted: Awaited<ReturnType<typeof extractCustomersFromDataSheet>> = [];
        try {
          extracted = await extractCustomersFromDataSheet(prompt, settings.model);
        } finally {
          clearInterval(heartbeat);
        }

        if (extracted.length > 0) {
          const saveHeartbeat = setInterval(() => {
            try {
              res.write(': keepalive\n\n');
            } catch {
              // Stream closed
            }
          }, 3000);
          let batchRes: Awaited<ReturnType<typeof saveMemoryBatch>>;
          try {
            batchRes = await saveMemoryBatch(
              userId,
              bankId,
              extracted.map((c) => ({
                content: c.summary,
                category: 'fact',
                metadata: {
                  customerName: c.customerName,
                  product: c.product,
                  timing: c.timing,
                  period: c.period,
                  amount: c.amount,
                },
              }))
            );
          } finally {
            clearInterval(saveHeartbeat);
          }

          const syncLabel = batchRes.status.connected
            ? `Hindsight AI (\`${bankId}\`)`
            : `session memory (\`${bankId}\`)`;

          const summaryLines = [
            `Saved **${extracted.length} ${extracted.length === 1 ? 'customer record' : 'customer records'}** into ${syncLabel}.`,
            '',
            'You can now open a **New Conversation** and ask which customer fits a specific product, timing, period, or budget.',
          ];
          const replyText = summaryLines.join('\n');
          sendEvent('delta', { text: replyText });

          const now = new Date().toISOString();
          const userMessage: ChatMessage = {
            id: crypto.randomUUID(),
            role: 'user',
            content: prompt,
            createdAt: now,
          };
          const assistantMessage: ChatMessage = {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: replyText,
            createdAt: new Date().toISOString(),
            model: settings.model,
            savedCustomers: extracted,
          };

          const updatedConv = appendMessagesToConversation(
            userId,
            conversation.id,
            userMessage,
            assistantMessage
          );

          sendEvent('done', {
            conversation: updatedConv,
            userMessage,
            assistantMessage,
          });
          res.end();
          return;
        }

        if (mode === 'ingest') {
          // Store general free-form info even if no structured customer columns are present
          const savedNote = await saveMemory(userId, bankId, prompt, 'note');
          const syncLabel = savedNote.status.connected
            ? `Hindsight AI (\`${bankId}\`)`
            : `session memory (\`${bankId}\`)`;

          const replyText = [
            `Saved your information into ${syncLabel}.`,
            '',
            'Open a **New Conversation** anytime and ask a question—I will analyze this and all previous memory records to answer.',
          ].join('\n');
          sendEvent('delta', { text: replyText });

          const now = new Date().toISOString();
          const userMessage: ChatMessage = {
            id: crypto.randomUUID(),
            role: 'user',
            content: prompt,
            createdAt: now,
          };
          const assistantMessage: ChatMessage = {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: replyText,
            createdAt: new Date().toISOString(),
            model: settings.model,
            savedMemoryNote: true,
          };

          const updatedConv = appendMessagesToConversation(
            userId,
            conversation.id,
            userMessage,
            assistantMessage
          );

          sendEvent('done', {
            conversation: updatedConv,
            userMessage,
            assistantMessage,
          });
          res.end();
          return;
        }
      }

      // 1. Retrieve relevant + full bank customer memories within a strict 2.5s cap
      let recalledMemories: MemoryItem[] = [];
      if (useMemory) {
        try {
          const recallWithTimeout = Promise.race([
            Promise.all([
              searchMemory(userId, bankId, prompt, 25),
              retrieveMemory(userId, bankId, 50),
            ]),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
          ]);
          const results = await recallWithTimeout;
          if (results) {
            const [searchRes, listRes] = results;
            const seen = new Set<string>();
            for (const item of [...searchRes.memories, ...listRes.memories]) {
              const norm = item.content.trim().toLowerCase();
              if (!norm || seen.has(norm)) continue;
              seen.add(norm);
              recalledMemories.push(item);
              if (recalledMemories.length >= 40) break;
            }
          }
        } catch (memErr) {
          console.warn('[Memory] Context recall skipped due to error:', memErr);
        }
      }

      sendEvent('meta', {
        conversationId: conversation.id,
        recalledMemories,
        model: settings.model,
      });

      // Automatically store declarative/informational chat messages for future new chats
      const normalizedPrompt = prompt.trim().toLowerCase();
      const alreadyStored = recalledMemories.some(
        (m) => m.content.trim().toLowerCase() === normalizedPrompt
      );
      const shouldAutoSave =
        mode === 'auto' && !alreadyStored && shouldAutoRememberMessage(prompt);

      const autoSavePromise = shouldAutoSave
        ? saveMemory(userId, bankId, prompt, 'note')
            .then(() => true)
            .catch((saveErr) => {
              console.warn('[Memory] Auto-save skipped due to error:', saveErr);
              return false;
            })
        : Promise.resolve(false);

      const [result, savedMemoryNote] = await Promise.all([
        streamGeminiChat({
          model: settings.model,
          thinkingDepth: settings.thinkingDepth,
          systemInstruction: settings.systemInstruction,
          history: conversation.messages,
          prompt,
          previousInteractionId: conversation.lastInteractionId,
          recalledMemories,
          onDelta: (chunk) => {
            sendEvent('delta', { text: chunk });
          },
        }),
        autoSavePromise,
      ]);

      const now = new Date().toISOString();
      const userMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'user',
        content: prompt,
        createdAt: now,
      };
      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: result.text || 'No response generated.',
        createdAt: new Date().toISOString(),
        model: result.modelUsed,
        recalledMemories: recalledMemories.length > 0 ? recalledMemories : undefined,
        savedMemoryNote: savedMemoryNote || undefined,
      };

      const updatedConv = appendMessagesToConversation(
        userId,
        conversation.id,
        userMessage,
        assistantMessage,
        result.interactionId
      );

      sendEvent('done', {
        conversation: updatedConv,
        userMessage,
        assistantMessage,
      });
    } catch (err) {
      const mapped =
        err instanceof GeminiServiceError
          ? err
          : new GeminiServiceError(
              err instanceof Error ? err.message : 'Unexpected server error',
              500,
              'INTERNAL_ERROR'
            );

      sendEvent('error', {
        status: mapped.status,
        code: mapped.code,
        message: mapped.message,
      });
    } finally {
      res.end();
    }
  });

  // JSON error handler for non-SSE routes
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[Server Error]', err);
    const message = err instanceof Error ? err.message : 'Internal server error';
    res.status(500).json({ error: message });
  });

  // Vite dev middleware or static production assets
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Kora server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
