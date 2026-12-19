export type GeminiModelId = 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';

export type ThinkingDepth = 'low' | 'medium' | 'high';

export type ThemeMode = 'light' | 'dark';

export interface MemoryItem {
  id: string;
  userId: string;
  bankId: string;
  content: string;
  category: 'preference' | 'fact' | 'project' | 'note';
  createdAt: string;
  source: 'hindsight_api' | 'session_staging';
  relevanceScore?: number;
}

export interface MemoryBank {
  id: string;
  userId: string;
  name: string;
  description: string;
  createdAt: string;
  memoryCount: number;
}

export interface HindsightStatus {
  connected: boolean;
  mode: 'connected' | 'awaiting_credentials';
  endpointConfigured: boolean;
  apiKeyConfigured: boolean;
  defaultBankId: string;
  message: string;
}

export interface ExtractedCustomerRecord {
  customerName: string;
  product?: string;
  timing?: string;
  period?: string;
  amount?: string;
  summary: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  model?: GeminiModelId;
  recalledMemories?: MemoryItem[];
  savedCustomers?: ExtractedCustomerRecord[];
  savedMemoryNote?: boolean;
  error?: boolean;
}

export interface Conversation {
  id: string;
  userId: string;
  title: string;
  bankId: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
  lastInteractionId?: string;
}

export interface ConversationSummary {
  id: string;
  userId: string;
  title: string;
  bankId: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  preview: string;
}

export interface AssistantSettings {
  userId: string;
  model: GeminiModelId;
  thinkingDepth: ThinkingDepth;
  systemInstruction: string;
  activeBankId: string;
  autoRecallMemory: boolean;
  theme: ThemeMode;
}

export interface UserProfileOption {
  id: string;
  label: string;
  role: string;
  defaultBankId: string;
}
