import { GoogleGenAI } from '@google/genai';
import type {
  ChatMessage,
  ExtractedCustomerRecord,
  GeminiModelId,
  MemoryItem,
  ThinkingDepth,
} from '../../src/types/app.ts';
import { formatMemoriesForPrompt } from './hindsightService.ts';

/**
 * Dedicated Google Gemini AI Service
 *
 * Strictly isolated from memory persistence logic. Receives optional retrieved
 * memory context prepared by the backend orchestrator and injects it into
 * Gemini's `system_instruction` via the Interactions API (`ai.interactions.create`).
 */

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiServiceError(
      'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in Settings > Secrets or your server .env file.',
      503,
      'API_KEY_MISSING'
    );
  }

  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedApiKey = apiKey;
  }

  return cachedClient;
}

export class GeminiServiceError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 500, code = 'GEMINI_ERROR') {
    super(message);
    this.name = 'GeminiServiceError';
    this.status = status;
    this.code = code;
  }
}

function mapApiError(err: unknown): GeminiServiceError {
  if (err instanceof GeminiServiceError) return err;

  const rawMsg = err instanceof Error ? err.message : String(err);
  const statusMatch = rawMsg.match(/\b(400|401|403|404|429|500|503)\b/);
  const status = statusMatch ? Number(statusMatch[1]) : 500;

  if (rawMsg.includes('API_KEY_INVALID') || status === 401) {
    return new GeminiServiceError(
      'The configured GEMINI_API_KEY was rejected. Please verify your key in Settings > Secrets.',
      400,
      'API_KEY_INVALID'
    );
  }
  if (rawMsg.includes('PERMISSION_DENIED') || status === 403) {
    return new GeminiServiceError(
      'Permission denied by Gemini API. Check your API key permissions in Settings > Secrets.',
      403,
      'PERMISSION_DENIED'
    );
  }
  if (rawMsg.includes('RESOURCE_EXHAUSTED') || status === 429) {
    return new GeminiServiceError(
      'Gemini API rate limit or quota reached. Please wait a moment and try again.',
      429,
      'RESOURCE_EXHAUSTED'
    );
  }

  return new GeminiServiceError(
    rawMsg || 'Unable to reach Google Gemini right now.',
    status >= 400 && status < 600 ? status : 502,
    'UPSTREAM_ERROR'
  );
}

function buildSystemInstruction(
  baseInstruction: string,
  recalledMemories: MemoryItem[]
): string {
  const parts = [
    baseInstruction.trim() ||
      'You are Kora, a thoughtful, clear, and accurate business intelligence assistant. Provide well-structured, concise, and helpful answers.',
  ];

  const memoryBlock = formatMemoriesForPrompt(recalledMemories);
  if (memoryBlock) {
    parts.push(memoryBlock);
    parts.push(
      [
        'Customer Analysis Guidelines:',
        '- When the user asks which customer is suitable for a specific timing, period/duration, product, or budget/amount, evaluate every relevant customer record from memory against those exact criteria.',
        '- Give a clear-cut recommendation first (Top Match / Best Fit, Partial Fit, or No Exact Match), followed by a crisp Markdown comparison table showing Customer, Product, Timing/Period, Budget/Amount, and Verdict.',
        '- Only state facts present in the memory records or current conversation—never invent customer figures or dates.',
      ].join('\n')
    );
  }

  return parts.join('\n\n');
}

function buildReplayInput(history: ChatMessage[], latestPrompt: string) {
  const turns = history.slice(-16).map((msg) => ({
    type: (msg.role === 'user' ? 'user_input' : 'model_output') as 'user_input' | 'model_output',
    content: [{ type: 'text' as const, text: msg.content }],
  }));

  turns.push({
    type: 'user_input',
    content: [{ type: 'text' as const, text: latestPrompt }],
  });

  return turns;
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const mapped = mapApiError(err);
      const retryable = mapped.status >= 500 || mapped.status === 429;
      if (!retryable || attempt === retries) {
        throw mapped;
      }
      await new Promise((resolve) => setTimeout(resolve, 400 * Math.pow(2, attempt)));
    }
  }
  throw mapApiError(lastErr);
}

export interface StreamChatParams {
  model: GeminiModelId;
  thinkingDepth: ThinkingDepth;
  systemInstruction: string;
  history: ChatMessage[];
  prompt: string;
  previousInteractionId?: string;
  recalledMemories: MemoryItem[];
  onDelta: (chunk: string) => void;
}

export interface StreamChatResult {
  text: string;
  interactionId?: string;
  modelUsed: GeminiModelId;
}

export async function streamGeminiChat(params: StreamChatParams): Promise<StreamChatResult> {
  const ai = getGeminiClient();
  const fullSystemInstruction = buildSystemInstruction(
    params.systemInstruction,
    params.recalledMemories
  );

  let emittedAnyDelta = false;

  const runStream = async (
    usePreviousId: boolean,
    targetModel: GeminiModelId
  ): Promise<StreamChatResult> => {
    const useChain = usePreviousId && Boolean(params.previousInteractionId);
    const input = useChain
      ? params.prompt
      : buildReplayInput(params.history, params.prompt);

    const generationConfig =
      targetModel === 'gemini-4-hydrogen'
        ? { thinking_level: params.thinkingDepth }
        : undefined;

    const stream = await ai.interactions.create({
      model: targetModel,
      input,
      ...(useChain ? { previous_interaction_id: params.previousInteractionId } : {}),
      system_instruction: fullSystemInstruction,
      ...(generationConfig ? { generation_config: generationConfig } : {}),
      stream: true,
    });

    let fullText = '';
    let interactionId: string | undefined;

    for await (const event of stream) {
      if (
        (event.event_type === 'interaction.created' ||
          event.event_type === 'interaction.completed') &&
        'interaction' in event &&
        event.interaction?.id
      ) {
        interactionId = event.interaction.id;
      } else if (
        event.event_type === 'step.delta' &&
        'delta' in event &&
        event.delta?.type === 'text' &&
        event.delta.text
      ) {
        emittedAnyDelta = true;
        fullText += event.delta.text;
        params.onDelta(event.delta.text);
      }
    }

    return { text: fullText, interactionId, modelUsed: targetModel };
  };

  try {
    const primaryRetries = params.model === 'gemini-3.5-flash-lite' ? 2 : 0;
    return await withRetry(() => runStream(true, params.model), primaryRetries);
  } catch (err) {
    const mapped = mapApiError(err);

    // Fall back immediately to Gemini 3.5 Flash Lite on quota limit (429) if nothing streamed yet
    if (
      params.model !== 'gemini-3.5-flash-lite' &&
      mapped.status === 429 &&
      !emittedAnyDelta
    ) {
      return await withRetry(() => runStream(false, 'gemini-3.5-flash-lite'), 1);
    }

    // Fall back gracefully to stateless history replay if previous_interaction_id expired (400/404)
    if (params.previousInteractionId && (mapped.status === 400 || mapped.status === 404)) {
      return await withRetry(() => runStream(false, params.model), 1);
    }
    throw mapped;
  }
}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

/**
 * Fast heuristic to detect whether a chat message is a customer data sheet /
 * structured or unstructured customer entry meant to be stored into Hindsight,
 * rather than an analytical question.
 */
export function looksLikeCustomerData(raw: string): boolean {
  const text = raw.trim();
  if (!text || text.length < 18) return false;

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const lower = text.toLowerCase();

  // Explicit analytical question signals without import verb -> treat as chat query
  const startsAsQuestion = /^(which|who|what|when|where|how|why|compare|analyze|recommend|suggest|find|list|show me)\b/i.test(
    text
  );
  const hasExplicitSaveVerb = /^(add|save|store|import|record|insert|log|remember)\b/i.test(
    text
  );

  if (startsAsQuestion && !hasExplicitSaveVerb) {
    return false;
  }

  if (hasExplicitSaveVerb && /(customer|client|lead|data|sheet|budget|amount|product|timing|period)/i.test(lower)) {
    return true;
  }

  // CSV / TSV / Markdown table / JSON array with >= 2 lines
  const hasTablePipes = lines.filter((l) => l.includes('|')).length >= 2;
  const hasCsvRows = lines.length >= 2 && lines.filter((l) => l.split(',').length >= 3).length >= 2;
  const hasTsvRows = lines.length >= 2 && lines.filter((l) => l.split('\t').length >= 3).length >= 2;
  const looksLikeJsonArray = text.startsWith('[') && text.endsWith(']') && text.includes('{');

  if (hasTablePipes || hasCsvRows || hasTsvRows || looksLikeJsonArray) {
    return true;
  }

  // Multiple key-value fields or semicolon-separated customer rows
  const hasMultipleFields =
    (lower.match(/\b(customer|client|name|product|budget|amount|price|timing|period|duration|date)\s*[:=-]/g) || [])
      .length >= 2;
  const hasDollarAmounts = (text.match(/\$[\d,]+|\b\d{3,}\b/g) || []).length >= 2 && lines.length >= 2;

  return hasMultipleFields || hasDollarAmounts;
}

/**
 * Determines whether a natural-language chat message contains factual info,
 * notes, preferences, or context worth saving automatically into Hindsight
 * so future new conversations can analyze and reference it.
 */
export function shouldAutoRememberMessage(raw: string): boolean {
  const text = raw.trim();
  if (text.length < 10) return false;

  // Skip short greetings, farewells, and acknowledgements
  if (/^(hi|hello|hey|good morning|good afternoon|good evening|thanks|thank you|ok|okay|cool|great|nice|bye|got it|sure|yes|no)[!. ]*$/i.test(text)) {
    return false;
  }

  // Always remember explicit save/remember instructions
  if (/^(remember|save|store|note|keep in mind|for your info|fyi|update|add)\b/i.test(text)) {
    return true;
  }

  // Skip pure questions or analytical commands (no facts provided alongside)
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const startsAsQuery =
    /^(which|who|what|when|where|how|why|is|are|can|could|would|should|do|does|did|will|compare|analyze|recommend|suggest|find|list|show|tell me|give me|explain|summarize)\b/i.test(
      text
    );

  if (startsAsQuery && lines.length === 1) {
    return false;
  }

  if (text.endsWith('?') && lines.length === 1 && text.length < 140) {
    return false;
  }

  // Any multi-line text or declarative statement with meaningful content gets saved
  return text.split(/\s+/).length >= 3;
}

export async function extractCustomersFromDataSheet(
  rawInput: string,
  preferredModel: GeminiModelId = 'gemini-4-hydrogen'
): Promise<ExtractedCustomerRecord[]> {
  const ai = getGeminiClient();

  const runExtraction = (targetModel: GeminiModelId) =>
    ai.interactions.create({
      model: targetModel,
      input: `Extract every customer record from the following structured or unstructured data into clean, standardized customer profiles.\n\nData:\n${rawInput}`,
      system_instruction:
        'You extract customer records from spreadsheets, CSV, JSON, tables, or free-form notes. Extract every distinct customer mentioned (whether 1 or many). Populate customerName, product, timing, period, amount, and a single concise plain-text summary containing all known details so it can be stored in long-term memory. Never invent values that are not in the text; use "Not specified" if a field is missing.',
      ...(targetModel === 'gemini-4-hydrogen'
        ? { generation_config: { thinking_level: 'low' as const } }
        : {}),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            customers: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  customerName: { type: 'string' },
                  product: { type: 'string' },
                  timing: { type: 'string' },
                  period: { type: 'string' },
                  amount: { type: 'string' },
                  summary: { type: 'string' },
                },
                required: ['customerName', 'summary'],
              },
            },
          },
          required: ['customers'],
        },
      },
    });

  let interaction;
  try {
    interaction = await withRetry(() => runExtraction(preferredModel), 0);
  } catch (err) {
    const mapped = mapApiError(err);
    if (preferredModel !== 'gemini-3.5-flash-lite' && mapped.status === 429) {
      interaction = await withRetry(() => runExtraction('gemini-3.5-flash-lite'), 1);
    } else {
      throw mapped;
    }
  }

  const jsonText = interaction.output_text?.trim() || '{"customers":[]}';
  let parsed: { customers?: Array<Partial<ExtractedCustomerRecord>> } = {};
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return [];
  }

  const list = Array.isArray(parsed.customers) ? parsed.customers : [];
  return list
    .filter((c) => typeof c.customerName === 'string' && c.customerName.trim().length > 0)
    .map((c) => {
      const customerName = c.customerName!.trim();
      const product = c.product?.trim() || '';
      const timing = c.timing?.trim() || '';
      const period = c.period?.trim() || '';
      const amount = c.amount?.trim() || '';
      const extraSummary = c.summary?.trim() || '';

      const parts = [
        `Customer: ${customerName}`,
        product && product !== 'Not specified' ? `Product: ${product}` : '',
        timing && timing !== 'Not specified' ? `Timing: ${timing}` : '',
        period && period !== 'Not specified' ? `Period: ${period}` : '',
        amount && amount !== 'Not specified' ? `Amount/Budget: ${amount}` : '',
        extraSummary ? `Notes: ${extraSummary}` : '',
      ].filter(Boolean);

      return {
        customerName,
        product: product || undefined,
        timing: timing || undefined,
        period: period || undefined,
        amount: amount || undefined,
        summary: parts.join(' | '),
      };
    });
}
