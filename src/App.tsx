import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  AssistantSettings,
  Conversation,
  ConversationSummary,
  HindsightStatus,
  MemoryItem,
  UserProfileOption,
} from './types/app';
import {
  createConversation,
  fetchConversation,
  fetchConversations,
  fetchHealth,
  fetchSettings,
  removeConversation,
  saveSettings,
  sendStreamingChat,
} from './lib/api';
import { LandingPage } from './components/LandingPage';
import { WorkspaceSidebar, type WorkspaceTab } from './components/WorkspaceSidebar';
import { ChatDashboard } from './components/ChatDashboard';
import { MemoryManager } from './components/MemoryManager';
import { SettingsView } from './components/SettingsView';
import { TOUR_STEPS, TourGuide } from './components/TourGuide';

const DEFAULT_SETTINGS: AssistantSettings = {
  userId: 'alex-chen',
  model: 'gemini-3.5-flash-lite',
  thinkingDepth: 'low',
  systemInstruction:
    'You are Kora, an executive-grade business intelligence assistant. Deliver clear, actionable, structured insights for strategy, operations, client communications, and analysis, weaving in saved team memory context naturally when provided.',
  activeBankId: 'personal-workspace',
  autoRecallMemory: true,
  theme: 'dark',
};

export default function App() {
  const [viewMode, setViewMode] = useState<'landing' | 'workspace'>('landing');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('chat');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Interactive step-by-step guided tour state
  const [tourActive, setTourActive] = useState(true);
  const [tourStep, setTourStep] = useState(0);

  const [userId, setUserId] = useState('alex-chen');
  const [profiles, setProfiles] = useState<UserProfileOption[]>([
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
  ]);

  const [geminiConfigured, setGeminiConfigured] = useState(true);
  const [hindsightStatus, setHindsightStatus] = useState<HindsightStatus | null>(null);
  const [settings, setSettings] = useState<AssistantSettings>(DEFAULT_SETTINGS);

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [streamingMemories, setStreamingMemories] = useState<MemoryItem[]>([]);
  const [chatError, setChatError] = useState<string | null>(null);
  const [lastPromptAttempt, setLastPromptAttempt] = useState<{
    prompt: string;
    useMemory: boolean;
    mode?: 'auto' | 'ingest' | 'chat';
  } | null>(null);
  const [initialDraft, setInitialDraft] = useState<string | undefined>(undefined);

  const abortRef = useRef<AbortController | null>(null);

  // Sync theme on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings.theme]);

  // Synchronize view & tab with current guided tour step
  const syncViewForTourStep = useCallback((stepIdx: number) => {
    if (stepIdx === 0) {
      setViewMode('landing');
    } else if (stepIdx === 1) {
      setViewMode('workspace');
      setActiveTab('chat');
      if (window.innerWidth < 1024) setSidebarOpen(true);
    } else if (stepIdx === 2) {
      setViewMode('workspace');
      setActiveTab('chat');
      setSidebarOpen(false);
    } else if (stepIdx === 3) {
      setViewMode('workspace');
      setActiveTab('memories');
      setSidebarOpen(false);
    } else if (stepIdx === 4) {
      setViewMode('workspace');
      setActiveTab('settings');
      setSidebarOpen(false);
    }
  }, []);

  const handleStartTour = () => {
    setTourStep(0);
    syncViewForTourStep(0);
    setTourActive(true);
  };

  const handleNextTourStep = () => {
    const next = tourStep + 1;
    if (next >= TOUR_STEPS.length) {
      setTourActive(false);
      return;
    }
    setTourStep(next);
    syncViewForTourStep(next);
  };

  const handlePrevTourStep = () => {
    const prev = Math.max(0, tourStep - 1);
    setTourStep(prev);
    syncViewForTourStep(prev);
  };

  // Initial health hydration
  useEffect(() => {
    fetchHealth()
      .then((res) => {
        setGeminiConfigured(res.geminiConfigured);
        setHindsightStatus(res.hindsight);
        if (res.profiles.length > 0) setProfiles(res.profiles);
      })
      .catch(() => {
        // Ignore transient startup checks
      });
  }, []);

  const hydrateUserWorkspace = useCallback(async (targetUserId: string) => {
    try {
      const [settingsRes, convRes] = await Promise.all([
        fetchSettings(targetUserId),
        fetchConversations(targetUserId),
      ]);
      setSettings(settingsRes.settings);
      setConversations(convRes.conversations);

      if (convRes.conversations.length > 0) {
        const firstId = convRes.conversations[0].id;
        const full = await fetchConversation(targetUserId, firstId);
        setActiveConversation(full.conversation);
      } else {
        setActiveConversation(null);
      }
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to load workspace state.');
    }
  }, []);

  useEffect(() => {
    hydrateUserWorkspace(userId);
  }, [userId, hydrateUserWorkspace]);

  const handleOpenWorkspace = (prompt?: string) => {
    setViewMode('workspace');
    setActiveTab('chat');
    if (prompt) {
      setActiveConversation(null);
      setInitialDraft(prompt);
    }
    if (tourActive && tourStep === 0) {
      setTourStep(1);
      if (window.innerWidth < 1024) setSidebarOpen(true);
    }
  };

  const handleNewConversation = async () => {
    setChatError(null);
    try {
      const res = await createConversation(userId, settings.activeBankId);
      setActiveConversation(res.conversation);
      const listRes = await fetchConversations(userId);
      setConversations(listRes.conversations);
      if (tourActive && tourStep === 1) {
        setTourStep(2);
        setSidebarOpen(false);
      }
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to create conversation.');
    }
  };

  const handleSelectConversation = async (id: string) => {
    setChatError(null);
    try {
      const res = await fetchConversation(userId, id);
      setActiveConversation(res.conversation);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to load conversation.');
    }
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      await removeConversation(userId, id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConversation?.id === id) {
        setActiveConversation(null);
      }
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to delete conversation.');
    }
  };

  const handleSaveSettings = async (patch: Partial<Omit<AssistantSettings, 'userId'>>) => {
    const res = await saveSettings(userId, patch);
    setSettings(res.settings);
  };

  const handleChangeBank = async (bankId: string) => {
    try {
      const res = await saveSettings(userId, { activeBankId: bankId });
      setSettings(res.settings);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to switch memory bank.');
    }
  };

  const handleSendMessage = async (
    prompt: string,
    useMemory: boolean,
    mode: 'auto' | 'ingest' | 'chat' = 'auto'
  ) => {
    setChatError(null);
    setLastPromptAttempt({ prompt, useMemory, mode });
    setIsStreaming(true);
    setStreamingText('');
    setStreamingMemories([]);

    let targetConversationId = activeConversation?.id;

    if (!targetConversationId) {
      try {
        const created = await createConversation(userId, settings.activeBankId);
        targetConversationId = created.conversation.id;
        setActiveConversation({
          ...created.conversation,
          messages: [
            {
              id: `temp-user-${Date.now()}`,
              role: 'user',
              content: prompt,
              createdAt: new Date().toISOString(),
            },
          ],
        });
      } catch (err) {
        setIsStreaming(false);
        setChatError(err instanceof Error ? err.message : 'Failed to start conversation.');
        return;
      }
    } else {
      setActiveConversation((prev) =>
        prev
          ? {
              ...prev,
              messages: [
                ...prev.messages,
                {
                  id: `temp-user-${Date.now()}`,
                  role: 'user',
                  content: prompt,
                  createdAt: new Date().toISOString(),
                },
              ],
            }
          : prev
      );
    }

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await sendStreamingChat(
        {
          userId,
          conversationId: targetConversationId,
          bankId: settings.activeBankId,
          prompt,
          useMemory,
          mode,
        },
        {
          onMeta: (meta) => {
            setStreamingMemories(meta.recalledMemories || []);
          },
          onDelta: (chunk) => {
            setStreamingText((prev) => prev + chunk);
          },
          onDone: async (payload) => {
            setActiveConversation(payload.conversation);
            setIsStreaming(false);
            setStreamingText('');
            setStreamingMemories([]);
            const listRes = await fetchConversations(userId);
            setConversations(listRes.conversations);
          },
          onError: (msg) => {
            setChatError(msg);
            setIsStreaming(false);
          },
        },
        controller.signal
      );
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setChatError(err instanceof Error ? err.message : 'Network error during chat.');
      }
      setIsStreaming(false);
    } finally {
      abortRef.current = null;
    }
  };

  const handleStopStreaming = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
  };

  const handleRetryLast = () => {
    if (lastPromptAttempt) {
      handleSendMessage(
        lastPromptAttempt.prompt,
        lastPromptAttempt.useMemory,
        lastPromptAttempt.mode
      );
    }
  };

  return (
    <>
      <AnimatePresence mode="wait">
        {viewMode === 'landing' ? (
          <motion.div
            key="landing"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          >
            <LandingPage
              geminiConfigured={geminiConfigured}
              hindsightStatus={hindsightStatus}
              onOpenWorkspace={handleOpenWorkspace}
              onOpenMemories={() => {
                setViewMode('workspace');
                setActiveTab('memories');
              }}
              onOpenSettings={() => {
                setViewMode('workspace');
                setActiveTab('settings');
              }}
              onStartTour={handleStartTour}
            />
          </motion.div>
        ) : (
          <motion.div
            key="workspace"
            initial={{ opacity: 0, scale: 0.99 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.99 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="h-screen w-screen overflow-hidden flex bg-[#F8F9FC] dark:bg-[#070A12]"
          >
            <WorkspaceSidebar
              isOpen={sidebarOpen}
              onClose={() => setSidebarOpen(false)}
              activeTab={activeTab}
              onSelectTab={setActiveTab}
              onBackToLanding={() => setViewMode('landing')}
              onStartTour={handleStartTour}
              userId={userId}
              profiles={profiles}
              onSwitchUser={(nextUserId) => {
                setUserId(nextUserId);
                setChatError(null);
              }}
              conversations={conversations}
              activeConversationId={activeConversation?.id || null}
              onSelectConversation={handleSelectConversation}
              onNewConversation={handleNewConversation}
              onDeleteConversation={handleDeleteConversation}
            />

            <main className="flex-1 min-w-0 h-full overflow-hidden">
              <AnimatePresence mode="wait">
                {activeTab === 'chat' && (
                  <motion.div
                    key="tab-chat"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.2 }}
                    className="h-full"
                  >
                    <ChatDashboard
                      conversation={activeConversation}
                      settings={settings}
                      hindsightStatus={hindsightStatus}
                      geminiConfigured={geminiConfigured}
                      isStreaming={isStreaming}
                      streamingText={streamingText}
                      streamingRecalledMemories={streamingMemories}
                      errorMessage={chatError}
                      initialDraft={initialDraft}
                      onConsumeInitialDraft={() => setInitialDraft(undefined)}
                      onOpenSidebar={() => setSidebarOpen(true)}
                      onOpenMemories={() => setActiveTab('memories')}
                      onOpenSettings={() => setActiveTab('settings')}
                      onNewConversation={handleNewConversation}
                      onSendMessage={handleSendMessage}
                      onStopStreaming={handleStopStreaming}
                      onRetryLast={handleRetryLast}
                    />
                  </motion.div>
                )}

                {activeTab === 'memories' && (
                  <motion.div
                    key="tab-memories"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.2 }}
                    className="h-full"
                  >
                    <MemoryManager
                      userId={userId}
                      activeBankId={settings.activeBankId}
                      onChangeBank={handleChangeBank}
                      onOpenSidebar={() => setSidebarOpen(true)}
                      onStatusUpdate={setHindsightStatus}
                      onMemorySaved={() => {
                        if (tourActive && tourStep === 3) {
                          setTourStep(4);
                          setActiveTab('settings');
                        }
                      }}
                    />
                  </motion.div>
                )}

                {activeTab === 'settings' && (
                  <motion.div
                    key="tab-settings"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.2 }}
                    className="h-full"
                  >
                    <SettingsView
                      settings={settings}
                      hindsightStatus={hindsightStatus}
                      geminiConfigured={geminiConfigured}
                      onOpenSidebar={() => setSidebarOpen(true)}
                      onStartTour={handleStartTour}
                      onSaveSettings={handleSaveSettings}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </main>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Step-by-Step Interactive Spotlight Guide */}
      <TourGuide
        active={tourActive}
        stepIndex={tourStep}
        onNext={handleNextTourStep}
        onPrev={handlePrevTourStep}
        onClose={() => setTourActive(false)}
      />
    </>
  );
}
