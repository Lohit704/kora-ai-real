import crypto from 'crypto';
import type {
  AssistantSettings,
  ChatMessage,
  Conversation,
  ConversationSummary,
  UserProfileOption,
} from '../../src/types/app.ts';

/**
 * Server-side Session Store for Conversations & User Settings.
 * Keeps conversation context isolated per userId without touching browser localStorage.
 */

export const USER_PROFILES: UserProfileOption[] = [
  {
    id: 'alex-chen',
    label: 'Alex Chen',
    role: 'Product Engineer',
    defaultBankId: 'personal-workspace',
  },
  {
    id: 'maya-patel',
    label: 'Maya Patel',
    role: 'Research Lead',
    defaultBankId: 'research-vault',
  },
];

const conversationsByUser = new Map<string, Conversation[]>();
const settingsByUser = new Map<string, AssistantSettings>();

const DEFAULT_SYSTEM_INSTRUCTION =
  'You are Kora, an executive-grade business intelligence assistant. Deliver clear, actionable, structured insights for strategy, operations, client communications, and analysis, weaving in saved team memory context naturally when provided.';

export function getUserSettings(userId: string): AssistantSettings {
  const existing = settingsByUser.get(userId);
  if (existing) return existing;

  const profile = USER_PROFILES.find((p) => p.id === userId);
  const envDefaultBank = (process.env.HINDSIGHT_DEFAULT_BANK_ID || '').trim();
  const initial: AssistantSettings = {
    userId,
    model: 'gemini-3.5-flash-lite',
    thinkingDepth: 'low',
    systemInstruction: DEFAULT_SYSTEM_INSTRUCTION,
    activeBankId: envDefaultBank || profile?.defaultBankId || 'personal-workspace',
    autoRecallMemory: true,
    theme: 'dark',
  };
  settingsByUser.set(userId, initial);
  return initial;
}

export function updateUserSettings(
  userId: string,
  patch: Partial<Omit<AssistantSettings, 'userId'>>
): AssistantSettings {
  const current = getUserSettings(userId);
  const updated: AssistantSettings = {
    ...current,
    ...patch,
    userId,
  };
  settingsByUser.set(userId, updated);
  return updated;
}

function getUserConversations(userId: string): Conversation[] {
  let list = conversationsByUser.get(userId);
  if (!list) {
    list = [];
    conversationsByUser.set(userId, list);
  }
  return list;
}

export function listConversations(userId: string): ConversationSummary[] {
  const list = getUserConversations(userId);
  return [...list]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .map((conv) => {
      const lastMsg = conv.messages[conv.messages.length - 1];
      return {
        id: conv.id,
        userId: conv.userId,
        title: conv.title,
        bankId: conv.bankId,
        createdAt: conv.createdAt,
        updatedAt: conv.updatedAt,
        messageCount: conv.messages.length,
        preview: lastMsg
          ? lastMsg.content.replace(/\s+/g, ' ').slice(0, 88)
          : 'New conversation',
      };
    });
}

export function createConversation(
  userId: string,
  bankId?: string,
  title = 'New conversation'
): Conversation {
  const settings = getUserSettings(userId);
  const now = new Date().toISOString();
  const conv: Conversation = {
    id: crypto.randomUUID(),
    userId,
    title,
    bankId: bankId || settings.activeBankId,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
  const list = getUserConversations(userId);
  list.unshift(conv);
  return conv;
}

export function getConversation(userId: string, conversationId: string): Conversation | null {
  const list = getUserConversations(userId);
  return list.find((c) => c.id === conversationId) || null;
}

export function deleteConversation(userId: string, conversationId: string): boolean {
  const list = getUserConversations(userId);
  const idx = list.findIndex((c) => c.id === conversationId);
  if (idx === -1) return false;
  list.splice(idx, 1);
  return true;
}

export function clearUserConversations(userId: string): void {
  conversationsByUser.set(userId, []);
}

export function appendMessagesToConversation(
  userId: string,
  conversationId: string,
  userMessage: ChatMessage,
  assistantMessage: ChatMessage,
  lastInteractionId?: string
): Conversation | null {
  const conv = getConversation(userId, conversationId);
  if (!conv) return null;

  if (conv.messages.length === 0 && conv.title === 'New conversation') {
    const cleanTitle = userMessage.content.replace(/\s+/g, ' ').trim();
    conv.title = cleanTitle.length > 48 ? `${cleanTitle.slice(0, 48)}…` : cleanTitle || 'New conversation';
  }

  conv.messages.push(userMessage, assistantMessage);
  conv.updatedAt = new Date().toISOString();
  if (lastInteractionId) {
    conv.lastInteractionId = lastInteractionId;
  }
  return conv;
}
