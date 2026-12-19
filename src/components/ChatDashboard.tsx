import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertCircle,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  FileSpreadsheet,
  Layers,
  Menu,
  MessageSquarePlus,
  RefreshCw,
  Square,
  Upload,
  X,
} from 'lucide-react';
import type {
  AssistantSettings,
  ChatMessage,
  Conversation,
  HindsightStatus,
  MemoryItem,
} from '../types/app';
import { ResilientImage } from './ResilientImage';

type ChatMode = 'auto' | 'ingest' | 'chat';

interface ChatDashboardProps {
  conversation: Conversation | null;
  settings: AssistantSettings;
  hindsightStatus: HindsightStatus | null;
  geminiConfigured: boolean;
  isStreaming: boolean;
  streamingText: string;
  streamingRecalledMemories: MemoryItem[];
  errorMessage: string | null;
  initialDraft?: string;
  onConsumeInitialDraft?: () => void;
  onOpenSidebar: () => void;
  onOpenMemories: () => void;
  onOpenSettings: () => void;
  onNewConversation: () => void;
  onSendMessage: (prompt: string, useMemory: boolean, mode?: ChatMode) => Promise<void>;
  onStopStreaming: () => void;
  onRetryLast: () => void;
}

interface QuickStarter {
  label: string;
  description: string;
  mode: ChatMode;
  prompt: string;
}

const BUSINESS_QUICK_STARTERS: QuickStarter[] = [
  {
    label: 'Save 5-Customer Data Sheet',
    description: 'Import a multi-customer CSV table with product, timing, period, and amount.',
    mode: 'ingest',
    prompt: [
      'Customer,Product,Timing,Period,Amount',
      'Apex Logistics,Cloud Analytics Suite,Q2 2026 (April),12 months,$48,000',
      'Northstar Retail,Omnichannel CRM,Q3 2026 (July),6 months,$22,500',
      'Meridian Health,Compliance Vault,Q2 2026 (May),24 months,$85,000',
      'Veloce Mobility,Cloud Analytics Suite,Q2 2026 (April),12 months,$42,000',
      'Harbor FinTech,AI Ops Copilot,Q4 2026 (October),12 months,$60,000',
    ].join('\n'),
  },
  {
    label: 'Save Single Customer Note',
    description: 'Add an unstructured customer lead note directly into Hindsight memory.',
    mode: 'ingest',
    prompt:
      'Customer: Orion Manufacturing — looking for Cloud Analytics Suite starting in Q2 2026 (April) for a 12-month term with a budget of $45,000.',
  },
  {
    label: 'Match Customer by Criteria',
    description: 'Open a new chat anytime and ask which saved customer fits your exact specs.',
    mode: 'chat',
    prompt:
      'Which saved customer is most suitable for Cloud Analytics Suite starting in April (Q2 2026) for a 12-month period with an amount around $45,000? Give a clear-cut recommendation and comparison table.',
  },
  {
    label: 'Compare All Saved Customers',
    description: 'Review every customer record stored in your active Hindsight memory bank.',
    mode: 'chat',
    prompt:
      'List and compare all saved customers from memory across product, timing, period, and budget in a clean table.',
  },
];

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function ChatDashboard({
  conversation,
  settings,
  hindsightStatus,
  geminiConfigured,
  isStreaming,
  streamingText,
  streamingRecalledMemories,
  errorMessage,
  initialDraft,
  onConsumeInitialDraft,
  onOpenSidebar,
  onOpenMemories,
  onOpenSettings,
  onNewConversation,
  onSendMessage,
  onStopStreaming,
  onRetryLast,
}: ChatDashboardProps) {
  const [input, setInput] = useState('');
  const [composerMode, setComposerMode] = useState<ChatMode>('auto');
  const [streamingMode, setStreamingMode] = useState<ChatMode>('auto');
  const [useMemory, setUseMemory] = useState(settings.autoRecallMemory);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedMemoryMsgId, setExpandedMemoryMsgId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setUseMemory(settings.autoRecallMemory);
  }, [settings.autoRecallMemory]);

  useEffect(() => {
    if (initialDraft) {
      setInput(initialDraft);
      onConsumeInitialDraft?.();
      textareaRef.current?.focus();
    }
  }, [initialDraft, onConsumeInitialDraft]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [conversation?.messages.length, streamingText, isStreaming]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  const triggerSend = async (prompt: string, mode: ChatMode) => {
    setStreamingMode(mode);
    await onSendMessage(prompt, useMemory, mode);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;
    const activeMode = composerMode;
    setInput('');
    setUploadedFileName(null);
    setFileError(null);
    await triggerSend(trimmed, activeMode);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = (await file.text()).trim();
      if (!text) {
        setFileError('That file appears to be empty.');
        return;
      }
      if (text.length > 15800) {
        setFileError(
          `File "${file.name}" is ${text.length.toLocaleString()} characters. Please upload sheets under 15,800 characters.`
        );
        return;
      }
      setInput(text);
      setUploadedFileName(file.name);
      setComposerMode('ingest');
      textareaRef.current?.focus();
    } catch {
      setFileError('Unable to read the selected file.');
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard denial
    }
  };

  const messages = conversation?.messages || [];
  const modelLabel =
    settings.model === 'gemini-4-hydrogen' ? 'Gemini 4 Hydrogen' : 'Gemini 3.5 Flash Lite';

  const placeholderText =
    composerMode === 'ingest'
      ? 'Paste any info, note, or customer sheet (CSV, table, JSON, or free text) to save…'
      : composerMode === 'chat'
        ? 'Ask anything—I will analyze all previously saved Hindsight memories…'
        : 'Share any info to save in memory, paste a data sheet, or ask a question…';

  return (
    <div className="flex flex-col h-full bg-[#F8F9FC] dark:bg-[#070A12] relative">
      {/* Subtle dark ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-1/4 w-96 h-64 rounded-full bg-gradient-to-br from-blue-600/10 via-violet-500/8 to-orange-500/10 blur-3xl"
      />

      {/* Contextual Top Header */}
      <header className="relative z-10 h-16 px-4 sm:px-6 border-b border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#0B101D]/85 backdrop-blur-xl flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenSidebar}
            aria-label="Open navigation sidebar"
            className="lg:hidden p-2 -ml-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="min-w-0">
            <h1 className="font-display text-sm sm:text-base font-bold text-slate-950 dark:text-white truncate">
              {conversation?.title || 'New conversation'}
            </h1>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
              <span>{modelLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-indigo-500 dark:text-indigo-300">
                {settings.activeBankId}
              </span>
            </div>
          </div>
        </div>

        {/* Memory & Preferences Quick Links */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenMemories}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-[#F8F9FC] dark:bg-white/[0.04] hover:border-orange-500/40 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Database className="w-3.5 h-3.5 text-orange-400" />
            <span>
              {hindsightStatus?.connected ? 'Memory Sync: Live' : 'Memory: Session Mode'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] hover:border-indigo-500/40 text-xs font-semibold text-slate-700 dark:text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
          >
            Preferences
          </button>
        </div>
      </header>

      {/* Scrollable Conversation Area */}
      <div className="relative z-10 flex-1 overflow-y-auto custom-scrollbar px-4 sm:px-6 py-6">
        <div className="max-w-[820px] mx-auto">
          {!geminiConfigured && (
            <div className="mb-6 rounded-xl border border-amber-300/80 dark:border-amber-500/35 bg-amber-50/90 dark:bg-amber-950/30 p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-sm text-amber-950 dark:text-amber-100">
                <p className="font-semibold mb-0.5">AI Service Key Required</p>
                <p className="text-amber-800 dark:text-amber-200/90 text-xs leading-relaxed">
                  Add your Gemini API key in workspace secrets so Kora can generate live responses.
                </p>
              </div>
            </div>
          )}

          {messages.length === 0 && !isStreaming ? (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="py-8 sm:py-12 flex flex-col items-center text-center"
            >
              <div className="p-[1px] rounded-2xl bg-gradient-to-br from-blue-500/50 via-violet-500/40 to-orange-500/50 shadow-xl shadow-indigo-950/30 mb-6">
                <div className="w-20 h-20 rounded-[15px] overflow-hidden bg-slate-950">
                  <ResilientImage
                    src="/src/assets/images/kora_emblem_mark_1797601309715.jpg"
                    alt="Kora glass and ceramic emblem"
                    fallbackTitle="Kora"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>

              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white mb-2">
                Customer Data Sheet & Match Intelligence
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-[60ch] mb-6 leading-relaxed">
                Share any information, notes, or customer sheets right here—everything is stored in{' '}
                <span className="font-mono text-indigo-500 dark:text-indigo-300">
                  {settings.activeBankId}
                </span>
                . Open a <strong className="text-slate-800 dark:text-slate-200">New Conversation</strong> anytime and ask a question—Kora will analyze all previous memories and reply clearly.
              </p>

              <div className="mb-8 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 rounded-xl border border-indigo-500/35 bg-indigo-500/10 hover:bg-indigo-500/20 text-xs font-semibold text-indigo-700 dark:text-indigo-200 inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-orange-400" />
                  Upload Customer Sheet (.csv, .tsv, .json, .txt)
                </button>
                <button
                  type="button"
                  onClick={onOpenMemories}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] hover:border-indigo-500/40 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Database className="w-3.5 h-3.5 text-blue-400" />
                  Inspect Memory Bank
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full text-left">
                {BUSINESS_QUICK_STARTERS.map((starter) => (
                  <button
                    key={starter.label}
                    type="button"
                    onClick={() => triggerSend(starter.prompt, starter.mode)}
                    className="p-4 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1322] hover:border-indigo-500/50 hover:bg-indigo-50/40 dark:hover:bg-indigo-500/10 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
                  >
                    <div className="text-xs font-mono uppercase tracking-wider text-indigo-600 dark:text-orange-300 mb-1">
                      {starter.mode === 'ingest' ? 'Step 1 · Save Data' : 'Step 2 · Analyze'}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
                      {starter.label}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {starter.description}
                    </div>
                  </button>
                ))}
              </div>
            </motion.div>
          ) : (
            <div className="space-y-6">
              {messages.map((msg) => (
                <MessageItemView
                  key={msg.id}
                  message={msg}
                  copied={copiedId === msg.id}
                  onCopy={() => handleCopy(msg.id, msg.content)}
                  onNewConversation={onNewConversation}
                  memoryExpanded={expandedMemoryMsgId === msg.id}
                  onToggleMemory={() =>
                    setExpandedMemoryMsgId((prev) => (prev === msg.id ? null : msg.id))
                  }
                />
              ))}

              {/* Active Streaming Assistant Bubble */}
              {isStreaming && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex items-start gap-3.5"
                >
                  <div className="w-8 h-8 rounded-xl overflow-hidden border border-indigo-500/40 shrink-0 mt-0.5">
                    <ResilientImage
                      src="/src/assets/images/kora_emblem_mark_1797601309715.jpg"
                      alt="Kora assistant"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0 rounded-2xl border border-indigo-500/30 bg-white dark:bg-[#0D1322] p-4 sm:p-5 shadow-lg shadow-indigo-950/20">
                    {streamingRecalledMemories.length > 0 && (
                      <div className="mb-3 pb-2.5 border-b border-slate-100 dark:border-white/10 text-xs text-blue-600 dark:text-orange-300 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5" />
                        <span>
                          Recalled {streamingRecalledMemories.length} memory{' '}
                          {streamingRecalledMemories.length === 1 ? 'record' : 'records'} as context
                        </span>
                      </div>
                    )}

                    {streamingText ? (
                      <div className="markdown-body text-slate-800 dark:text-slate-100">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{streamingText}</ReactMarkdown>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 py-1 text-slate-500 dark:text-slate-300 text-sm">
                        <span>
                          {streamingMode === 'ingest'
                            ? 'Extracting customer records into Hindsight'
                            : 'Analyzing saved customer records'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 typing-dot-1" />
                          <span className="w-1.5 h-1.5 rounded-full bg-violet-500 typing-dot-2" />
                          <span className="w-1.5 h-1.5 rounded-full bg-orange-500 typing-dot-3" />
                        </span>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </div>
          )}

          {/* Graceful Error Banner */}
          {errorMessage && (
            <div className="mt-6 rounded-xl border border-red-300 dark:border-red-500/30 bg-red-50/90 dark:bg-red-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-sm text-red-900 dark:text-red-200">
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={onRetryLast}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry
              </button>
            </div>
          )}

          <div ref={bottomRef} className="h-4" />
        </div>
      </div>

      {/* Bottom Composer */}
      <div className="relative z-10 px-4 sm:px-6 pb-4 pt-2 bg-gradient-to-t from-[#F8F9FC] via-[#F8F9FC] to-transparent dark:from-[#070A12] dark:via-[#070A12] shrink-0">
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.tsv,.txt,.json,.md"
          onChange={handleFileUpload}
          className="hidden"
        />

        <form
          onSubmit={handleSubmit}
          data-tour="chat-composer"
          className="max-w-[820px] mx-auto rounded-2xl p-[1px] bg-gradient-to-r from-slate-200 via-slate-200 to-slate-200 dark:from-blue-500/35 dark:via-violet-500/30 dark:to-orange-500/35 focus-within:from-blue-500 focus-within:via-violet-500 focus-within:to-orange-500 transition-all shadow-xl shadow-slate-900/10 dark:shadow-black/40"
        >
          <div className="rounded-[15px] bg-white dark:bg-[#0D1322] p-3">
            {uploadedFileName && (
              <div className="mb-2 px-2.5 py-1.5 rounded-lg border border-indigo-500/25 bg-indigo-50/70 dark:bg-indigo-950/35 flex items-center justify-between gap-2 text-xs text-indigo-800 dark:text-indigo-200">
                <div className="flex items-center gap-2 min-w-0">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                  <span className="font-mono truncate">{uploadedFileName}</span>
                  <span className="text-slate-400 dark:text-slate-400 tabular-nums shrink-0">
                    · {input.length.toLocaleString()} chars
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUploadedFileName(null);
                    setInput('');
                    setComposerMode('auto');
                  }}
                  aria-label="Clear uploaded sheet"
                  className="p-0.5 rounded hover:bg-white/10 text-slate-500 dark:text-slate-300 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {fileError && (
              <div className="mb-2 px-2.5 py-1.5 rounded-lg border border-red-500/30 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
                <span>{fileError}</span>
                <button
                  type="button"
                  onClick={() => setFileError(null)}
                  className="text-red-500 hover:opacity-75 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={placeholderText}
              aria-label="Message prompt"
              className="w-full resize-none bg-transparent px-2 py-1.5 text-sm sm:text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none max-h-[180px]"
            />

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 mt-1 border-t border-slate-100 dark:border-white/10">
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-[#F8F9FC] dark:bg-white/[0.04] hover:border-indigo-500/40 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-orange-400" />
                  <span>Upload Sheet</span>
                </button>

                <div
                  role="group"
                  aria-label="Message mode"
                  className="inline-flex items-center rounded-lg border border-slate-200 dark:border-white/10 bg-[#F8F9FC] dark:bg-white/[0.03] p-0.5 text-[11px] font-medium"
                >
                  {(
                    [
                      { id: 'auto', label: 'Auto' },
                      { id: 'ingest', label: 'Save Data' },
                      { id: 'chat', label: 'Ask / Match' },
                    ] as const
                  ).map((opt) => {
                    const active = composerMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setComposerMode(opt.id)}
                        className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                          active
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {composerMode !== 'ingest' && (
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={useMemory}
                      onChange={(e) => setUseMemory(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Use Hindsight</span>
                  </label>
                )}
              </div>

              <div className="flex items-center gap-2 ml-auto">
                {isStreaming ? (
                  <button
                    type="button"
                    onClick={onStopStreaming}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white/15 text-white text-xs font-semibold hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    Stop
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    aria-label="Send message"
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-orange-500 animate-gradient-shift hover:brightness-110 disabled:opacity-40 disabled:pointer-events-none text-white text-xs font-semibold transition-all active:scale-[0.97] inline-flex items-center gap-1.5 cursor-pointer shadow-md shadow-indigo-600/20"
                  >
                    <span>{composerMode === 'ingest' ? 'Save to Hindsight' : 'Send'}</span>
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

function MessageItemView({
  message,
  copied,
  onCopy,
  onNewConversation,
  memoryExpanded,
  onToggleMemory,
}: {
  message: ChatMessage;
  copied: boolean;
  onCopy: () => void;
  onNewConversation: () => void;
  memoryExpanded: boolean;
  onToggleMemory: () => void;
}) {
  const isUser = message.role === 'user';

  if (isUser) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="flex justify-end"
      >
        <div className="max-w-[82%] sm:max-w-[72%] rounded-2xl rounded-tr-sm bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 text-white px-4 py-3 shadow-lg shadow-indigo-950/30">
          <div className="text-sm sm:text-[15px] leading-relaxed whitespace-pre-wrap break-words">
            {message.content}
          </div>
          <div className="text-[11px] text-blue-100/80 mt-1.5 text-right tabular-nums">
            {formatTime(message.createdAt)}
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="flex items-start gap-3.5"
    >
      <div className="w-8 h-8 rounded-xl overflow-hidden border border-slate-200 dark:border-white/15 shrink-0 mt-0.5 bg-slate-950">
        <ResilientImage
          src="/src/assets/images/kora_emblem_mark_1797601309715.jpg"
          alt="Kora assistant"
          className="w-full h-full object-cover"
        />
      </div>

      <div className="flex-1 min-w-0 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1322] p-4 sm:p-5">
        {message.recalledMemories && message.recalledMemories.length > 0 && (
          <div className="mb-3 pb-2.5 border-b border-slate-100 dark:border-white/10">
            <button
              type="button"
              onClick={onToggleMemory}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-orange-300 hover:opacity-80 cursor-pointer"
            >
              {memoryExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
              <span>
                Analyzed {message.recalledMemories.length} Hindsight{' '}
                {message.recalledMemories.length === 1 ? 'record' : 'records'}
              </span>
            </button>

            {memoryExpanded && (
              <ul className="mt-2 space-y-1.5 text-xs text-slate-600 dark:text-slate-300 bg-[#F8F9FC] dark:bg-white/[0.03] rounded-xl p-3 border border-slate-200/60 dark:border-white/5">
                {message.recalledMemories.map((mem) => (
                  <li key={mem.id} className="leading-relaxed">
                    <span className="font-mono text-[11px] text-indigo-500 dark:text-indigo-300 mr-1.5 capitalize">
                      {mem.category}:
                    </span>
                    {mem.content}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="markdown-body text-slate-800 dark:text-slate-100 break-words">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
        </div>

        {message.savedCustomers && message.savedCustomers.length > 0 && (
          <div className="mt-4 rounded-xl border border-slate-200/90 dark:border-white/10 bg-[#F8F9FC] dark:bg-white/[0.03] overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-3.5 h-3.5 text-orange-400" />
                <span>Saved Customer Records</span>
              </div>
              <span className="font-mono text-[11px] text-indigo-600 dark:text-indigo-300 tabular-nums">
                {message.savedCustomers.length}{' '}
                {message.savedCustomers.length === 1 ? 'record' : 'records'}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 dark:border-white/10 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-2 px-3 whitespace-nowrap">Customer</th>
                    <th className="py-2 px-3 whitespace-nowrap">Product</th>
                    <th className="py-2 px-3 whitespace-nowrap">Timing</th>
                    <th className="py-2 px-3 whitespace-nowrap">Period</th>
                    <th className="py-2 px-3 whitespace-nowrap text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-white/5 text-slate-700 dark:text-slate-200">
                  {message.savedCustomers.map((cust, idx) => (
                    <tr
                      key={`${cust.customerName}-${idx}`}
                      className="hover:bg-indigo-50/40 dark:hover:bg-white/[0.03]"
                    >
                      <td className="py-2 px-3 font-semibold text-slate-950 dark:text-white whitespace-nowrap">
                        {cust.customerName}
                      </td>
                      <td className="py-2 px-3">{cust.product || '—'}</td>
                      <td className="py-2 px-3 whitespace-nowrap">{cust.timing || '—'}</td>
                      <td className="py-2 px-3 whitespace-nowrap">{cust.period || '—'}</td>
                      <td className="py-2 px-3 whitespace-nowrap text-right font-mono tabular-nums text-indigo-600 dark:text-orange-300">
                        {cust.amount || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-3.5 py-2.5 border-t border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 bg-white/60 dark:bg-white/[0.02]">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Ready to match these customers in a fresh thread.
              </span>
              <button
                type="button"
                onClick={onNewConversation}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold transition-colors cursor-pointer"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                <span>New Conversation</span>
              </button>
            </div>
          </div>
        )}

        {message.savedMemoryNote && (!message.savedCustomers || message.savedCustomers.length === 0) && (
          <div className="mt-3.5 px-3 py-2 rounded-xl border border-emerald-500/25 bg-emerald-50/70 dark:bg-emerald-950/20 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
              <Database className="w-3.5 h-3.5 shrink-0" />
              <span>Saved to Hindsight memory · Available in future chats</span>
            </div>
            <button
              type="button"
              onClick={onNewConversation}
              className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-300 hover:underline cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>New Conversation</span>
            </button>
          </div>
        )}

        <div className="flex items-center justify-between gap-4 mt-3 pt-2.5 border-t border-slate-100 dark:border-white/10 text-[11px] text-slate-400 dark:text-slate-500">
          <div className="flex items-center gap-1.5 tabular-nums">
            <span>
              {message.model === 'gemini-3.5-flash-lite'
                ? 'Gemini 3.5 Flash Lite'
                : 'Gemini 4 Hydrogen'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatTime(message.createdAt)}</span>
          </div>

          <button
            type="button"
            onClick={onCopy}
            className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>
    </motion.div>
  );
}

