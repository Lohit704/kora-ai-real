import { useEffect, useState } from 'react';
import { Check, Compass, LogOut, Menu, Moon, ShieldCheck, Sun, User } from 'lucide-react';
import type {
  AssistantSettings,
  GeminiModelId,
  HindsightStatus,
  ThemeMode,
  ThinkingDepth,
} from '../types/app';

interface SettingsViewProps {
  settings: AssistantSettings;
  hindsightStatus: HindsightStatus | null;
  geminiConfigured: boolean;
  userDisplayName: string;
  userEmail: string;
  emailVerified: boolean;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<void>;
  onSignOut: () => void;
  onOpenSidebar: () => void;
  onStartTour: () => void;
  onSaveSettings: (patch: Partial<Omit<AssistantSettings, 'userId'>>) => Promise<void>;
}

export function SettingsView({
  settings,
  hindsightStatus,
  geminiConfigured,
  userDisplayName,
  userEmail,
  emailVerified,
  onResendVerification,
  onRefreshVerification,
  onSignOut,
  onOpenSidebar,
  onStartTour,
  onSaveSettings,
}: SettingsViewProps) {
  const [model, setModel] = useState<GeminiModelId>(settings.model);
  const [thinkingDepth, setThinkingDepth] = useState<ThinkingDepth>(settings.thinkingDepth);
  const [systemInstruction, setSystemInstruction] = useState(settings.systemInstruction);
  const [autoRecallMemory, setAutoRecallMemory] = useState(settings.autoRecallMemory);
  const [theme, setTheme] = useState<ThemeMode>(settings.theme);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);

  useEffect(() => {
    setModel(settings.model);
    setThinkingDepth(settings.thinkingDepth);
    setSystemInstruction(settings.systemInstruction);
    setAutoRecallMemory(settings.autoRecallMemory);
    setTheme(settings.theme);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings({
        model,
        thinkingDepth,
        systemInstruction,
        autoRecallMemory,
        theme,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2200);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#F8F9FC] dark:bg-[#070A12]">
      <header className="h-16 px-4 sm:px-6 border-b border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#0B101D]/85 backdrop-blur-xl flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenSidebar}
            aria-label="Open navigation sidebar"
            className="lg:hidden p-2 -ml-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div>
            <h1 className="font-display text-base font-bold text-slate-950 dark:text-white">
              Workspace Preferences
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Account: <span className="font-medium text-indigo-400">{userEmail || userDisplayName}</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onStartTour}
          className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.05] hover:border-indigo-500/50 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Compass className="w-3.5 h-3.5 text-orange-400" />
          Replay Guided Tour
        </button>
      </header>

      <div className="flex-1 overflow-y-auto custom-scrollbar px-4 sm:px-6 py-6">
        <div className="max-w-[920px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Assistant Preferences Form */}
          <form
            onSubmit={handleSave}
            data-tour="settings-panel"
            className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-6"
          >
            <div>
              <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                Intelligence & Tone Controls
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Customize how Kora reasons, recalls team memory, and displays your workspace.
              </p>
            </div>

            {/* Gemini Model Choice */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Intelligence Tier
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setModel('gemini-4-hydrogen')}
                  className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    model === 'gemini-4-hydrogen'
                      ? 'border-indigo-500 bg-gradient-to-br from-blue-600/15 to-violet-600/10'
                      : 'border-slate-200 dark:border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="text-sm font-bold text-slate-950 dark:text-white">
                    Gemini 4 Hydrogen
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Balanced depth for executive strategy
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setModel('gemini-3.5-flash-lite')}
                  className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    model === 'gemini-3.5-flash-lite'
                      ? 'border-indigo-500 bg-gradient-to-br from-blue-600/15 to-orange-500/10'
                      : 'border-slate-200 dark:border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="text-sm font-bold text-slate-950 dark:text-white">
                    Gemini 3.5 Flash Lite
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    High-speed drafting & quick lookups
                  </div>
                </button>
              </div>
            </div>

            {/* Thinking Depth */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Analytical Depth
              </label>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-white/[0.04] rounded-xl">
                {(['low', 'medium', 'high'] as ThinkingDepth[]).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setThinkingDepth(level)}
                    className={`flex-1 py-2 text-xs font-semibold rounded-lg capitalize transition-colors cursor-pointer ${
                      thinkingDepth === level
                        ? 'bg-white dark:bg-indigo-600 text-slate-950 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>

            {/* System Instruction */}
            <div>
              <label
                htmlFor="system-instruction"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2"
              >
                Executive Persona & Style
              </label>
              <textarea
                id="system-instruction"
                rows={4}
                value={systemInstruction}
                onChange={(e) => setSystemInstruction(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#F8F9FC] dark:bg-white/[0.03] p-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              />
            </div>

            {/* Memory Recall & Theme */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-white/10">
              <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoRecallMemory}
                  onChange={(e) => setAutoRecallMemory(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Auto-apply team memory in chats</span>
              </label>

              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-white/[0.04] rounded-xl self-start">
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    theme === 'light'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  Light
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    theme === 'dark'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  Dark
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <div className="text-xs text-emerald-400 font-medium h-5 flex items-center gap-1.5">
                {savedNotice && (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Preferences saved</span>
                  </>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-orange-500 animate-gradient-shift hover:brightness-110 text-white text-xs font-semibold transition-all active:scale-[0.98] cursor-pointer shadow-md shadow-indigo-600/20"
              >
                {saving ? 'Saving…' : 'Save Preferences'}
              </button>
            </div>
          </form>

          {/* Account & Service Overview */}
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <User className="w-4 h-4 text-indigo-400" />
                  <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                    Account
                  </h3>
                </div>
                <span className="text-[11px] font-medium text-emerald-500 dark:text-emerald-400">
                  {emailVerified ? 'Verified' : 'Unverified email'}
                </span>
              </div>

              <div className="text-xs space-y-1">
                <div className="font-semibold text-slate-900 dark:text-white">{userDisplayName}</div>
                <div className="text-slate-500 dark:text-slate-400 truncate">{userEmail}</div>
              </div>

              {!emailVerified && (
                <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-300/60 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 space-y-2">
                  <p className="leading-relaxed">
                    Verify your email address to enable cloud preference sync across devices.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await onResendVerification();
                          setVerifyMsg('Verification email sent.');
                        } catch {
                          setVerifyMsg('Please wait before requesting another link.');
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-semibold cursor-pointer"
                    >
                      Resend email
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await onRefreshVerification();
                        setVerifyMsg('Status refreshed.');
                      }}
                      className="px-2.5 py-1 rounded-lg border border-amber-400/50 font-semibold cursor-pointer"
                    >
                      I verified
                    </button>
                  </div>
                  {verifyMsg && <p className="text-[11px] opacity-80">{verifyMsg}</p>}
                </div>
              )}

              <button
                type="button"
                onClick={onSignOut}
                className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-white/15 hover:border-red-500/40 hover:text-red-400 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                  Workspace Readiness
                </h3>
              </div>

              <div className="space-y-3 text-xs">
                <div className="p-3.5 rounded-xl bg-[#F8F9FC] dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10">
                  <div className="font-semibold text-slate-900 dark:text-white mb-1">
                    AI Reasoning Engine: {geminiConfigured ? 'Ready' : 'Pending Key'}
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                    All conversations are processed securely through private server channels without
                    exposing workspace credentials.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-[#F8F9FC] dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10">
                  <div className="font-semibold text-slate-900 dark:text-white mb-1">
                    Long-Term Memory:{' '}
                    {hindsightStatus?.connected ? 'Connected to Hindsight' : 'Session Mode'}
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                    {hindsightStatus?.connected
                      ? 'External long-term memory synchronization is active for your organization.'
                      : 'Memory banks are isolated per team profile in your active workspace session and ready for Hindsight sync.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
