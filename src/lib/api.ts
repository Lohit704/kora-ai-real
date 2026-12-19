import type {
  AssistantSettings,
  ChatMessage,
  Conversation,
  ConversationSummary,
  HindsightStatus,
  MemoryBank,
  MemoryItem,
  UserProfileOption,
} from '../types/app';

export interface HealthResponse {
  ok: boolean;
  geminiConfigured: boolean;
  hindsight: HindsightStatus;
  profiles: UserProfileOption[];
}

type TokenGetter = () => Promise<string | null>;

let getAuthToken: TokenGetter = async () => null;

export function setAuthTokenGetter(getter: TokenGetter) {
  getAuthToken = getter;
}

async function buildAuthHeaders(extra?: HeadersInit): Promise<HeadersInit> {
  const token = await getAuthToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(extra || {}),
  };
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = await buildAuthHeaders(init?.headers);
  const response = await fetch(url, {
    ...init,
    headers,
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || `Request failed with status ${response.status}`);
  }

  return (await response.json()) as T;
}

export function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>('/api/health');
}

export function fetchSettings(userId: string): Promise<{
  settings: AssistantSettings;
  profiles: UserProfileOption[];
}> {
  return requestJson(`/api/settings?userId=${encodeURIComponent(userId)}`);
}

export function saveSettings(
  userId: string,
  patch: Partial<Omit<AssistantSettings, 'userId'>>
): Promise<{ settings: AssistantSettings }> {
  return requestJson('/api/settings', {
    method: 'PUT',
    body: JSON.stringify({ userId, ...patch }),
  });
}

export function fetchConversations(userId: string): Promise<{
  conversations: ConversationSummary[];
}> {
  return requestJson(`/api/conversations?userId=${encodeURIComponent(userId)}`);
}

export function createConversation(
  userId: string,
  bankId?: string
): Promise<{ conversation: Conversation }> {
  return requestJson('/api/conversations', {
    method: 'POST',
    body: JSON.stringify({ userId, bankId }),
  });
}

export function fetchConversation(
  userId: string,
  conversationId: string
): Promise<{ conversation: Conversation }> {
  return requestJson(
    `/api/conversations/${encodeURIComponent(conversationId)}?userId=${encodeURIComponent(userId)}`
  );
}

export function removeConversation(
  userId: string,
  conversationId: string
): Promise<{ deleted: boolean }> {
  return requestJson(
    `/api/conversations/${encodeURIComponent(conversationId)}?userId=${encodeURIComponent(userId)}`,
    { method: 'DELETE' }
  );
}

export function fetchMemoryBanks(userId: string): Promise<{
  status: HindsightStatus;
  banks: MemoryBank[];
}> {
  return requestJson(`/api/banks?userId=${encodeURIComponent(userId)}`);
}

export function createBank(
  userId: string,
  name: string,
  description: string
): Promise<{ status: HindsightStatus; bank: MemoryBank }> {
  return requestJson('/api/banks', {
    method: 'POST',
    body: JSON.stringify({ userId, name, description }),
  });
}

export function retrieveMemories(
  userId: string,
  bankId: string
): Promise<{ status: HindsightStatus; memories: MemoryItem[] }> {
  return requestJson(
    `/api/memories?userId=${encodeURIComponent(userId)}&bankId=${encodeURIComponent(bankId)}`
  );
}

export function searchMemories(
  userId: string,
  bankId: string,
  query: string
): Promise<{ status: HindsightStatus; memories: MemoryItem[] }> {
  return requestJson('/api/memories/search', {
    method: 'POST',
    body: JSON.stringify({ userId, bankId, query }),
  });
}

export function saveMemoryRecord(
  userId: string,
  bankId: string,
  content: string,
  category: MemoryItem['category']
): Promise<{ status: HindsightStatus; memory: MemoryItem }> {
  return requestJson('/api/memories', {
    method: 'POST',
    body: JSON.stringify({ userId, bankId, content, category }),
  });
}

export function deleteMemoryRecord(
  userId: string,
  bankId: string,
  memoryId: string
): Promise<{ status: HindsightStatus; deleted: boolean }> {
  return requestJson(
    `/api/memories/${encodeURIComponent(memoryId)}?userId=${encodeURIComponent(userId)}&bankId=${encodeURIComponent(bankId)}`,
    { method: 'DELETE' }
  );
}

export function clearBankMemories(
  userId: string,
  bankId: string
): Promise<{ status: HindsightStatus; cleared: boolean; clearedRemote: boolean }> {
  return requestJson(
    `/api/memories?userId=${encodeURIComponent(userId)}&bankId=${encodeURIComponent(bankId)}`,
    { method: 'DELETE' }
  );
}

export function clearAllConversations(userId: string): Promise<{ cleared: boolean }> {
  return requestJson(`/api/conversations?userId=${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });
}

export interface StreamChatCallbacks {
  onMeta?: (meta: {
    conversationId: string;
    recalledMemories: MemoryItem[];
    model: string;
  }) => void;
  onDelta: (text: string) => void;
  onDone: (payload: {
    conversation: Conversation;
    userMessage: ChatMessage;
    assistantMessage: ChatMessage;
  }) => void;
  onError: (message: string) => void;
}

export async function sendStreamingChat(
  params: {
    userId: string;
    conversationId?: string;
    bankId?: string;
    prompt: string;
    useMemory: boolean;
    mode?: 'auto' | 'ingest' | 'chat';
  },
  callbacks: StreamChatCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const headers = await buildAuthHeaders();
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
    signal,
  });

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    throw new Error(errBody.error || `Chat request failed (${response.status})`);
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('Streaming response body unavailable.');
  }

  const decoder = new TextDecoder();
  let buffer = '';

  const processBlock = (block: string) => {
    const lines = block.split('\n');
    let eventName = 'message';
    const dataLines: string[] = [];

    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    }

    if (!dataLines.length) return;
    const rawJson = dataLines.join('\n');
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      return;
    }

    if (eventName === 'meta') {
      callbacks.onMeta?.(
        parsed as {
          conversationId: string;
          recalledMemories: MemoryItem[];
          model: string;
        }
      );
    } else if (eventName === 'delta' && typeof parsed.text === 'string') {
      callbacks.onDelta(parsed.text);
    } else if (eventName === 'done') {
      callbacks.onDone(
        parsed as {
          conversation: Conversation;
          userMessage: ChatMessage;
          assistantMessage: ChatMessage;
        }
      );
    } else if (eventName === 'error') {
      callbacks.onError(
        typeof parsed.message === 'string'
          ? parsed.message
          : 'An unexpected error occurred while generating a response.'
      );
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() || '';
    for (const part of parts) {
      if (part.trim()) processBlock(part);
    }
  }

  if (buffer.trim()) {
    processBlock(buffer);
  }
}
