import crypto from 'crypto';
import type { HindsightStatus, MemoryBank, MemoryItem } from '../../src/types/app.ts';

/**
 * Modular Hindsight AI Long-Term Memory Service
 *
 * Designed as an isolated service layer completely separate from Gemini AI calls.
 * When HINDSIGHT_API_URL and HINDSIGHT_API_KEY are provided in server environment
 * variables, all operations route directly to the external Hindsight AI API.
 *
 * Before credentials are configured, this service explicitly reports
 * `connected: false` (`awaiting_credentials`) and uses an ephemeral server-side
 * staging buffer (not browser localStorage) so developers can inspect and test
 * multi-user memory banks and Gemini context-injection payloads safely.
 */

interface SessionStagingStore {
  banks: Map<string, MemoryBank[]>; // keyed by userId
  memories: Map<string, MemoryItem[]>; // keyed by `${userId}::${bankId}`
}

const stagingStore: SessionStagingStore = {
  banks: new Map(),
  memories: new Map(),
};

const DEFAULT_BANKS_BY_USER: Record<string, Array<{ id: string; name: string; description: string }>> = {
  'alex-chen': [
    {
      id: 'personal-workspace',
      name: 'Personal Workspace',
      description: 'Core preferences, coding stack, and communication style for Alex Chen.',
    },
    {
      id: 'product-launch',
      name: 'Q4 Product Launch',
      description: 'Roadmap notes, launch milestones, and architectural decisions.',
    },
  ],
  'maya-patel': [
    {
      id: 'research-vault',
      name: 'Research Vault',
      description: 'Literature summaries, experiment findings, and citations for Maya Patel.',
    },
    {
      id: 'design-systems',
      name: 'Design Systems',
      description: 'Typography tokens, color accessibility standards, and UI notes.',
    },
  ],
};

function getConfig() {
  const apiUrl = (process.env.HINDSIGHT_API_URL || '').trim().replace(/\/+$/, '');
  const apiKey = (process.env.HINDSIGHT_API_KEY || '').trim();
  const defaultBankId = (process.env.HINDSIGHT_DEFAULT_BANK_ID || 'personal-workspace').trim();

  let validUrl = false;
  if (apiUrl) {
    try {
      const parsed = new URL(apiUrl);
      validUrl = parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      validUrl = false;
    }
  }

  return {
    apiUrl: validUrl ? apiUrl : '',
    apiKey,
    defaultBankId,
    isConnected: Boolean(validUrl && apiKey),
  };
}

function bankKey(userId: string, bankId: string): string {
  return `${userId}::${bankId}`;
}

function ensureUserBanks(userId: string): MemoryBank[] {
  const existing = stagingStore.banks.get(userId);
  if (existing) {
    return existing;
  }

  const now = new Date().toISOString();
  const cfg = getConfig();
  const templates = [...(DEFAULT_BANKS_BY_USER[userId] || [
    {
      id: 'personal-workspace',
      name: 'Personal Workspace',
      description: `Isolated long-term memory bank for ${userId}.`,
    },
  ])];

  if (cfg.defaultBankId && !templates.some((t) => t.id === cfg.defaultBankId)) {
    templates.unshift({
      id: cfg.defaultBankId,
      name: `Primary Bank (${cfg.defaultBankId})`,
      description: 'Default Hindsight memory bank configured in your workspace environment.',
    });
  }

  const banks: MemoryBank[] = templates.map((tpl) => ({
    id: tpl.id,
    userId,
    name: tpl.name,
    description: tpl.description,
    createdAt: now,
    memoryCount: 0,
  }));

  stagingStore.banks.set(userId, banks);
  return banks;
}

function syncBankCounts(userId: string): MemoryBank[] {
  const banks = ensureUserBanks(userId);
  return banks.map((bank) => {
    const items = stagingStore.memories.get(bankKey(userId, bank.id)) || [];
    return {
      ...bank,
      memoryCount: items.length,
    };
  });
}

async function hindsightFetch<T>(
  path: string,
  init: RequestInit,
  timeoutMs = 8000
): Promise<T> {
  const { apiUrl, apiKey } = getConfig();
  if (!apiUrl || !apiKey) {
    throw new Error('Hindsight AI credentials are not configured.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${apiUrl}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        ...(init.headers || {}),
      },
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(`Hindsight API responded with ${response.status}: ${errorText || response.statusText}`);
    }

    const text = await response.text().catch(() => '');
    if (!text) {
      return {} as T;
    }
    try {
      return JSON.parse(text) as T;
    } catch {
      return {} as T;
    }
  } finally {
    clearTimeout(timer);
  }
}

export function getHindsightStatus(): HindsightStatus {
  const cfg = getConfig();
  if (cfg.isConnected) {
    return {
      connected: true,
      mode: 'connected',
      endpointConfigured: true,
      apiKeyConfigured: true,
      defaultBankId: cfg.defaultBankId,
      message: 'Connected to Hindsight AI external memory service.',
    };
  }

  return {
    connected: false,
    mode: 'awaiting_credentials',
    endpointConfigured: Boolean(cfg.apiUrl),
    apiKeyConfigured: Boolean(cfg.apiKey),
    defaultBankId: cfg.defaultBankId,
    message:
      'Hindsight AI is not connected yet. Add HINDSIGHT_API_URL and HINDSIGHT_API_KEY in server environment variables when ready to enable persistent external memory.',
  };
}

function toRemoteBankId(userId: string, bankId: string): string {
  const cfg = getConfig();
  if (cfg.defaultBankId && bankId === cfg.defaultBankId && bankId !== 'personal-workspace') {
    return bankId;
  }
  return `${userId}--${bankId}`;
}

function normalizeRemoteCategory(raw: unknown): MemoryItem['category'] {
  if (raw === 'preference' || raw === 'fact' || raw === 'project' || raw === 'note') {
    return raw;
  }
  return 'note';
}

function mapRemoteMemoryItem(
  raw: Record<string, unknown>,
  userId: string,
  bankId: string
): MemoryItem {
  const metadata =
    raw.metadata && typeof raw.metadata === 'object'
      ? (raw.metadata as Record<string, unknown>)
      : {};
  const text =
    (typeof raw.text === 'string' && raw.text) ||
    (typeof raw.content === 'string' && raw.content) ||
    '';
  const createdAt =
    (typeof raw.created_at === 'string' && raw.created_at) ||
    (typeof raw.occurred_start === 'string' && raw.occurred_start) ||
    (typeof raw.date === 'string' && raw.date) ||
    (typeof raw.createdAt === 'string' && raw.createdAt) ||
    new Date().toISOString();

  return {
    id: String(raw.id || raw.memory_id || crypto.randomUUID()),
    userId,
    bankId,
    content: text,
    category: normalizeRemoteCategory(metadata.category ?? raw.context),
    createdAt,
    source: 'hindsight_api',
    ...(typeof raw.score === 'number'
      ? { relevanceScore: Number(raw.score.toFixed(2)) }
      : {}),
  };
}

export async function listMemoryBanks(userId: string): Promise<{
  status: HindsightStatus;
  banks: MemoryBank[];
}> {
  const status = getHindsightStatus();
  const baseBanks = syncBankCounts(userId);
  const cfg = getConfig();

  if (status.connected) {
    try {
      const remote = await hindsightFetch<{
        banks?: Array<Record<string, unknown>>;
      }>('/v1/default/banks', { method: 'GET' }, 5000);

      if (Array.isArray(remote.banks)) {
        const prefix = `${userId}--`;
        const merged = new Map<string, MemoryBank>();

        for (const tpl of baseBanks) {
          merged.set(tpl.id, { ...tpl });
        }

        for (const rb of remote.banks) {
          const rawId = typeof rb.bank_id === 'string' ? rb.bank_id : String(rb.id || '');
          if (!rawId) continue;

          const isDefaultDirect = Boolean(cfg.defaultBankId && rawId === cfg.defaultBankId);
          if (!rawId.startsWith(prefix) && !isDefaultDirect) continue;

          const localId = isDefaultDirect ? rawId : rawId.slice(prefix.length);
          const existing = merged.get(localId);
          merged.set(localId, {
            id: localId,
            userId,
            name:
              (typeof rb.name === 'string' && rb.name) ||
              existing?.name ||
              localId,
            description:
              (typeof rb.mission === 'string' && rb.mission) ||
              (typeof rb.background === 'string' && rb.background) ||
              existing?.description ||
              `Hindsight memory bank for ${userId}`,
            createdAt:
              (typeof rb.created_at === 'string' && rb.created_at) ||
              existing?.createdAt ||
              new Date().toISOString(),
            memoryCount:
              typeof rb.memory_count === 'number'
                ? rb.memory_count
                : existing?.memoryCount || 0,
          });
        }

        return { status, banks: Array.from(merged.values()) };
      }
    } catch (error) {
      console.error('[Hindsight] Failed to list remote banks:', error);
    }
  }

  return {
    status,
    banks: baseBanks,
  };
}

export async function createMemoryBank(
  userId: string,
  name: string,
  description: string
): Promise<{ status: HindsightStatus; bank: MemoryBank }> {
  const status = getHindsightStatus();
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || `bank-${Date.now()}`;

  if (status.connected) {
    const remoteId = toRemoteBankId(userId, slug);
    const payload = JSON.stringify({
      name: name.trim(),
      mission: description.trim() || `Memory bank for ${userId}`,
    });

    try {
      await hindsightFetch<Record<string, unknown>>(
        `/v1/default/banks/${encodeURIComponent(remoteId)}`,
        { method: 'PUT', body: payload }
      );
    } catch {
      await hindsightFetch<Record<string, unknown>>(
        `/v1/default/banks/${encodeURIComponent(remoteId)}`,
        { method: 'POST', body: payload }
      );
    }

    const bank: MemoryBank = {
      id: slug,
      userId,
      name: name.trim(),
      description: description.trim() || `Memory bank for ${userId}`,
      createdAt: new Date().toISOString(),
      memoryCount: 0,
    };
    return { status, bank };
  }

  const banks = ensureUserBanks(userId);
  const existing = banks.find((b) => b.id === slug);
  if (existing) {
    return { status, bank: { ...existing, memoryCount: (stagingStore.memories.get(bankKey(userId, existing.id)) || []).length } };
  }

  const bank: MemoryBank = {
    id: slug,
    userId,
    name: name.trim(),
    description: description.trim() || `Memory bank for ${userId}`,
    createdAt: new Date().toISOString(),
    memoryCount: 0,
  };
  banks.push(bank);
  return { status, bank };
}

export async function saveMemory(
  userId: string,
  bankId: string,
  content: string,
  category: MemoryItem['category'] = 'note',
  metadata?: Record<string, unknown>
): Promise<{ status: HindsightStatus; memory: MemoryItem }> {
  const res = await saveMemoryBatch(userId, bankId, [{ content, category, metadata }]);
  return { status: res.status, memory: res.memories[0] };
}

export async function saveMemoryBatch(
  userId: string,
  bankId: string,
  entries: Array<{
    content: string;
    category?: MemoryItem['category'];
    metadata?: Record<string, unknown>;
  }>
): Promise<{ status: HindsightStatus; memories: MemoryItem[] }> {
  const status = getHindsightStatus();
  const validEntries = entries
    .map((entry) => ({
      content: entry.content.trim(),
      category: entry.category || ('note' as const),
      metadata: entry.metadata,
    }))
    .filter((entry) => entry.content.length > 0);

  if (validEntries.length === 0) {
    throw new Error('Memory content cannot be empty.');
  }

  const now = new Date().toISOString();

  if (status.connected) {
    const remoteId = toRemoteBankId(userId, bankId);
    const itemsPayload = validEntries.map((entry) => ({
      content: entry.content,
      context: entry.category,
      metadata: {
        userId,
        bankId,
        category: entry.category,
        ...(entry.metadata || {}),
      },
    }));

    let remote: Record<string, unknown> = {};
    try {
      remote = await hindsightFetch<Record<string, unknown>>(
        `/v1/default/banks/${encodeURIComponent(remoteId)}/memories`,
        {
          method: 'POST',
          body: JSON.stringify({
            items: itemsPayload,
            async: false,
          }),
        },
        15000
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const isTimeout = msg.toLowerCase().includes('abort') || msg.toLowerCase().includes('timeout');
      if (!isTimeout) {
        throw err;
      }
      // Large batches may exceed sync timeout; queue asynchronously in Hindsight
      remote = await hindsightFetch<Record<string, unknown>>(
        `/v1/default/banks/${encodeURIComponent(remoteId)}/memories`,
        {
          method: 'POST',
          body: JSON.stringify({
            items: itemsPayload,
            async: true,
          }),
        },
        10000
      );
    }

    const memories: MemoryItem[] = validEntries.map((entry, idx) => ({
      id:
        (idx === 0 && typeof remote.id === 'string' && remote.id) ||
        crypto.randomUUID(),
      userId,
      bankId,
      content: entry.content,
      category: entry.category,
      createdAt: now,
      source: 'hindsight_api',
    }));

    // Mirror into stagingStore for instant zero-lag availability across new chats
    const key = bankKey(userId, bankId);
    const existing = stagingStore.memories.get(key) || [];
    stagingStore.memories.set(key, [...memories, ...existing]);

    return { status, memories };
  }

  // Ensure bank exists for this user
  const banks = ensureUserBanks(userId);
  if (!banks.some((b) => b.id === bankId)) {
    banks.push({
      id: bankId,
      userId,
      name: bankId,
      description: `Session memory bank for ${userId}`,
      createdAt: now,
      memoryCount: 0,
    });
  }

  const key = bankKey(userId, bankId);
  const existing = stagingStore.memories.get(key) || [];
  const created: MemoryItem[] = validEntries.map((entry) => ({
    id: crypto.randomUUID(),
    userId,
    bankId,
    content: entry.content,
    category: entry.category,
    createdAt: now,
    source: 'session_staging',
  }));
  stagingStore.memories.set(key, [...created, ...existing]);

  return { status, memories: created };
}

function mergeUniqueMemories(primary: MemoryItem[], secondary: MemoryItem[], limit: number): MemoryItem[] {
  const seen = new Set<string>();
  const out: MemoryItem[] = [];
  for (const item of [...primary, ...secondary]) {
    const norm = item.content.trim().toLowerCase();
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

export async function retrieveMemory(
  userId: string,
  bankId: string,
  limit = 50
): Promise<{ status: HindsightStatus; memories: MemoryItem[] }> {
  const status = getHindsightStatus();
  const cachedItems = stagingStore.memories.get(bankKey(userId, bankId)) || [];

  if (status.connected) {
    try {
      const remoteId = toRemoteBankId(userId, bankId);
      const remote = await hindsightFetch<{
        items?: Array<Record<string, unknown>>;
        memories?: Array<Record<string, unknown>>;
        results?: Array<Record<string, unknown>>;
      }>(
        `/v1/default/banks/${encodeURIComponent(remoteId)}/memories/list?limit=${limit}`,
        { method: 'GET' },
        3500
      );
      const list = remote.items || remote.memories || remote.results || [];
      const remoteItems = list
        .map((item) => mapRemoteMemoryItem(item, userId, bankId))
        .filter((item) => item.content.length > 0);

      return {
        status,
        memories: mergeUniqueMemories(remoteItems, cachedItems, limit),
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('404')) {
        return { status, memories: cachedItems.slice(0, limit) };
      }
      console.error('[Hindsight] Failed to retrieve memories:', error);
    }
  }

  return {
    status,
    memories: cachedItems.slice(0, limit),
  };
}

export async function searchMemory(
  userId: string,
  bankId: string,
  query: string,
  limit = 15
): Promise<{ status: HindsightStatus; memories: MemoryItem[] }> {
  const status = getHindsightStatus();
  const cleanQuery = query.trim();
  const cachedItems = stagingStore.memories.get(bankKey(userId, bankId)) || [];

  if (!cleanQuery) {
    return retrieveMemory(userId, bankId, limit);
  }

  if (status.connected) {
    try {
      const remoteId = toRemoteBankId(userId, bankId);
      const remote = await hindsightFetch<{
        results?: Array<Record<string, unknown>>;
        memories?: Array<Record<string, unknown>>;
        items?: Array<Record<string, unknown>>;
      }>(
        `/v1/default/banks/${encodeURIComponent(remoteId)}/memories/recall`,
        {
          method: 'POST',
          body: JSON.stringify({
            query: cleanQuery,
            budget: 'mid',
            max_tokens: 4096,
          }),
        },
        3500
      );
      const list = remote.results || remote.memories || remote.items || [];
      const remoteItems = list
        .map((item) => mapRemoteMemoryItem(item, userId, bankId))
        .filter((item) => item.content.length > 0);

      return {
        status,
        memories: mergeUniqueMemories(remoteItems, cachedItems, limit),
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('404')) {
        return { status, memories: cachedItems.slice(0, limit) };
      }
      console.error('[Hindsight] Failed to search memories:', error);
    }
  }

  // Server-session lexical relevance matching
  const tokens = cleanQuery
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 2);

  if (tokens.length === 0) {
    return { status, memories: cachedItems.slice(0, limit) };
  }

  const scored = cachedItems
    .map((item) => {
      const lower = item.content.toLowerCase();
      let matches = 0;
      for (const token of tokens) {
        if (lower.includes(token)) matches += 1;
      }
      const score = matches / tokens.length;
      return {
        ...item,
        relevanceScore: Number(score.toFixed(2)),
      };
    })
    .filter((item) => (item.relevanceScore || 0) > 0)
    .sort((a, b) => (b.relevanceScore || 0) - (a.relevanceScore || 0));

  return {
    status,
    memories: mergeUniqueMemories(scored, cachedItems, limit),
  };
}

export async function deleteMemory(
  userId: string,
  bankId: string,
  memoryId: string
): Promise<{ status: HindsightStatus; deleted: boolean }> {
  const status = getHindsightStatus();
  const key = bankKey(userId, bankId);
  const existing = stagingStore.memories.get(key) || [];
  const target = existing.find((m) => m.id === memoryId);
  const next = existing.filter((m) => m.id !== memoryId);

  if (status.connected) {
    const remoteId = toRemoteBankId(userId, bankId);
    try {
      await hindsightFetch(
        `/v1/default/banks/${encodeURIComponent(remoteId)}/memories/${encodeURIComponent(memoryId)}`,
        { method: 'DELETE' }
      );
      stagingStore.memories.set(key, next);
      return { status, deleted: true };
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      // Always remove from local staging cache if present so it won't reappear
      if (target) {
        stagingStore.memories.set(key, next);
      }
      if (msg.includes('404') || msg.includes('405')) {
        if (target) {
          return { status, deleted: true };
        }
        throw new Error(
          'Individual memory unit deletion is not exposed on this Hindsight endpoint; use Clear All to wipe the bank.'
        );
      }
      throw error;
    }
  }

  stagingStore.memories.set(key, next);
  return { status, deleted: next.length !== existing.length };
}

export async function clearBankMemories(
  userId: string,
  bankId: string
): Promise<{ status: HindsightStatus; cleared: boolean; clearedRemote: boolean }> {
  const status = getHindsightStatus();
  const key = bankKey(userId, bankId);
  stagingStore.memories.delete(key);

  if (status.connected) {
    const remoteId = toRemoteBankId(userId, bankId);
    try {
      await hindsightFetch(
        `/v1/default/banks/${encodeURIComponent(remoteId)}/memories`,
        { method: 'DELETE' },
        10000
      );
      return { status, cleared: true, clearedRemote: true };
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('404')) {
        return { status, cleared: true, clearedRemote: true };
      }
      console.error('[Hindsight] Failed to clear bank memories:', error);
      throw new Error(`Failed to clear memories in Hindsight bank "${bankId}": ${msg}`);
    }
  }

  return { status, cleared: true, clearedRemote: false };
}

export function formatMemoriesForPrompt(memories: MemoryItem[]): string {
  if (!memories.length) return '';

  const lines = memories.map(
    (mem, idx) => `${idx + 1}. [${mem.category}] ${mem.content}`
  );

  return [
    'Relevant user context retrieved from memory bank:',
    ...lines,
    'Use these memories naturally when relevant without fabricating details not present in the conversation or memory records.',
  ].join('\n');
}
