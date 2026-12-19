import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Loader2 } from 'lucide-react';
import type {
  AssistantSettings,
  Conversation,
  ConversationSummary,
  HindsightStatus,
  MemoryItem,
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
import {
  loadUserPreferencesFromFirestore,
  syncUserProfileToFirestore,
} from './lib/firebase';
import { useAuth, type AuthResult } from './components/AuthContext';
import { AuthModal } from './components/AuthModal';
import { LandingPage } from './components/LandingPage';
import { WorkspaceSidebar, type WorkspaceTab } from './components/WorkspaceSidebar';
import { ChatDashboard } from './components/ChatDashboard';
import { MemoryManager } from './components/MemoryManager';
import { SettingsView } from './components/SettingsView';
import { TOUR_STEPS, TourGuide } from './components/TourGuide';

interface PendingAction {
  tab: WorkspaceTab;
  prompt?: string;
}

const TOUR_SEEN_PREFIX = 'kora_tour_seen_v1_';

function hasSeenTour(uid: string): boolean {
  try {
    return localStorage.getItem(`${TOUR_SEEN_PREFIX}${uid}`) === '1';
  } catch {
    return false;
  }
}

function markTourSeen(uid: string): void {
  try {
    localStorage.setItem(`${TOUR_SEEN_PREFIX}${uid}`, '1');
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

const DEFAULT_SETTINGS: AssistantSettings = {
  userId: '',
  model: 'gemini-3.5-flash-lite',
  thinkingDepth: 'low',
  systemInstruction:
    'You are Kora, an executive-grade business intelligence assistant. Deliver clear, actionable, structured insights for strategy, operations, client communications, and analysis, weaving in saved team memory context naturally when provided.',
  activeBankId: 'personal-workspace',
  autoRecallMemory: true,
  theme: 'dark',
};

export default function App() {
  const { user, authReady, resendVerification, refreshUser, logout } = useAuth();
  const userId = user?.uid || '';

  const [viewMode, setViewMode] = useState<'landing' | 'workspace'>('landing');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('chat');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'signup'>('signin');
  const pendingActionRef = useRef<PendingAction | null>(null);

  // Interactive step-by-step guided tour state
  const [tourActive, setTourActive] = useState(false);
  const [tourStep, setTourStep] = useState(0);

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
  const autoTourTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (autoTourTimerRef.current) clearTimeout(autoTourTimerRef.current);
    };
  }, []);

  const userDisplayName = user?.displayName || user?.email?.split('@')[0] || 'Member';
  const userEmail = user?.email || '';
  const userPhotoURL = user?.photoURL || null;
  const emailVerified = Boolean(user?.emailVerified);

  // Sync theme on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings.theme]);

  const openAuthModal = useCallback(
    (mode: 'signin' | 'signup' = 'signin', pending?: PendingAction) => {
      if (pending) {
        pendingActionRef.current = pending;
      }
      setAuthModalMode(mode);
      setAuthModalOpen(true);
    },
    []
  );

  // Synchronize view & tab with current guided tour step
  const syncViewForTourStep = useCallback(
    (stepIdx: number) => {
      if (stepIdx === 0) {
        setViewMode('landing');
        return;
      }
      if (!user) {
        setTourActive(false);
        openAuthModal('signin', { tab: stepIdx === 3 ? 'memories' : stepIdx === 4 ? 'settings' : 'chat' });
        return;
      }
      if (stepIdx === 1) {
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
    },
    [user, openAuthModal]
  );

  const handleCloseTour = useCallback(() => {
    setTourActive(false);
    if (user?.uid) {
      markTourSeen(user.uid);
    }
  }, [user]);

  const handleStartTour = (startStep = 0) => {
    if (autoTourTimerRef.current) {
      clearTimeout(autoTourTimerRef.current);
      autoTourTimerRef.current = null;
    }
    const targetStep = startStep >= 0 && startStep < TOUR_STEPS.length ? startStep : 0;
    setTourStep(targetStep);
    syncViewForTourStep(targetStep);
    setTourActive(true);
  };

  const handleNextTourStep = () => {
    const next = tourStep + 1;
    if (next >= TOUR_STEPS.length) {
      handleCloseTour();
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

  // Public health hydration on mount
  useEffect(() => {
    fetchHealth()
      .then((res) => {
        setGeminiConfigured(res.geminiConfigured);
        setHindsightStatus(res.hindsight);
      })
      .catch(() => {
        // Ignore transient startup checks
      });
  }, []);

  // Hydrate authenticated user's workspace & sync preferences with Firestore
  useEffect(() => {
    if (!authReady) return;

    if (!user) {
      abortRef.current?.abort();
      if (autoTourTimerRef.current) {
        clearTimeout(autoTourTimerRef.current);
        autoTourTimerRef.current = null;
      }
      setTourActive(false);
      setIsStreaming(false);
      setStreamingText('');
      setStreamingMemories([]);
      setConversations([]);
      setActiveConversation(null);
      setSettings(DEFAULT_SETTINGS);
      setChatError(null);
      setViewMode('landing');
      return;
    }

    let cancelled = false;

    const hydrate = async () => {
      try {
        const [settingsRes, convRes] = await Promise.all([
          fetchSettings(user.uid),
          fetchConversations(user.uid),
        ]);
        if (cancelled) return;

        let effectiveSettings = settingsRes.settings;

        if (user.emailVerified) {
          try {
            const cloudPrefs = await loadUserPreferencesFromFirestore(user);
            if (!cancelled && cloudPrefs) {
              const mergedPatch: Partial<Omit<AssistantSettings, 'userId'>> = {};
              if (cloudPrefs.activeBankId) mergedPatch.activeBankId = cloudPrefs.activeBankId;
              if (cloudPrefs.model) mergedPatch.model = cloudPrefs.model;
              if (cloudPrefs.thinkingDepth) mergedPatch.thinkingDepth = cloudPrefs.thinkingDepth;
              if (cloudPrefs.systemInstruction !== undefined) {
                mergedPatch.systemInstruction = cloudPrefs.systemInstruction;
              }
              if (typeof cloudPrefs.autoRecallMemory === 'boolean') {
                mergedPatch.autoRecallMemory = cloudPrefs.autoRecallMemory;
              }
              if (cloudPrefs.theme) mergedPatch.theme = cloudPrefs.theme;

              if (Object.keys(mergedPatch).length > 0) {
                const updated = await saveSettings(user.uid, mergedPatch);
                if (!cancelled) effectiveSettings = updated.settings;
              }
            }
            if (!cancelled) {
              await syncUserProfileToFirestore(user, effectiveSettings);
            }
          } catch {
            // Non-fatal: keep server workspace functional if Firestore sync fails
          }
        }

        if (cancelled) return;
        setSettings(effectiveSettings);
        setConversations(convRes.conversations);

        if (convRes.conversations.length > 0) {
          const firstId = convRes.conversations[0].id;
          const full = await fetchConversation(user.uid, firstId);
          if (!cancelled) setActiveConversation(full.conversation);
        } else {
          setActiveConversation(null);
        }
      } catch (err) {
        if (!cancelled) {
          setChatError(err instanceof Error ? err.message : 'Unable to load workspace state.');
        }
      }
    };

    hydrate();

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const navigateWorkspace = useCallback(
    (tab: WorkspaceTab, prompt?: string) => {
      setViewMode('workspace');
      setActiveTab(tab);
      if (prompt) {
        setActiveConversation(null);
        setInitialDraft(prompt);
      }
      if (tourActive && tourStep === 0 && tab === 'chat') {
        setTourStep(1);
        if (window.innerWidth < 1024) setSidebarOpen(true);
      }
    },
    [tourActive, tourStep]
  );

  const handleOpenWorkspace = (prompt?: string) => {
    if (!user) {
      openAuthModal('signin', { tab: 'chat', prompt });
      return;
    }
    navigateWorkspace('chat', prompt);
  };

  const handleOpenMemoriesFromLanding = () => {
    if (!user) {
      openAuthModal('signin', { tab: 'memories' });
      return;
    }
    navigateWorkspace('memories');
  };

  const handleOpenSettingsFromLanding = () => {
    if (!user) {
      openAuthModal('signin', { tab: 'settings' });
      return;
    }
    navigateWorkspace('settings');
  };

  const handleAuthSuccess = (result: AuthResult) => {
    const pending = pendingActionRef.current;
    pendingActionRef.current = null;
    if (pending) {
      navigateWorkspace(pending.tab, pending.prompt);
    } else {
      navigateWorkspace('chat');
    }

    // Show guided tour automatically ONLY once right after first sign-up
    if (result.isNewUser && result.uid && !hasSeenTour(result.uid)) {
      markTourSeen(result.uid);
      if (autoTourTimerRef.current) clearTimeout(autoTourTimerRef.current);
      autoTourTimerRef.current = setTimeout(() => {
        setTourStep(1);
        setActiveTab('chat');
        if (window.innerWidth < 1024) setSidebarOpen(true);
        setTourActive(true);
      }, 350);
    } else {
      setTourActive(false);
    }
  };

  const handleSignOut = async () => {
    abortRef.current?.abort();
    if (autoTourTimerRef.current) {
      clearTimeout(autoTourTimerRef.current);
      autoTourTimerRef.current = null;
    }
    setTourActive(false);
    pendingActionRef.current = null;
    await logout();
  };

  const handleNewConversation = async () => {
    if (!userId) return;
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
    if (!userId) return;
    setChatError(null);
    try {
      const res = await fetchConversation(userId, id);
      setActiveConversation(res.conversation);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to load conversation.');
    }
  };

  const handleDeleteConversation = async (id: string) => {
    if (!userId) return;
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
    if (!userId) return;
    const res = await saveSettings(userId, patch);
    setSettings(res.settings);
    if (user?.emailVerified) {
      try {
        await syncUserProfileToFirestore(user, res.settings);
      } catch {
        // Non-fatal: server preference saved
      }
    }
  };

  const handleChangeBank = async (bankId: string) => {
    if (!userId) return;
    try {
      const res = await saveSettings(userId, { activeBankId: bankId });
      setSettings(res.settings);
      if (user?.emailVerified) {
        try {
          await syncUserProfileToFirestore(user, res.settings);
        } catch {
          // Non-fatal
        }
      }
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to switch memory bank.');
    }
  };

  const handleSendMessage = async (
    prompt: string,
    useMemory: boolean,
    mode: 'auto' | 'ingest' | 'chat' = 'auto'
  ) => {
    if (!userId) {
      openAuthModal('signin', { tab: 'chat', prompt });
      return;
    }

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

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#070A12] text-slate-200 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 via-violet-500 to-orange-500 flex items-center justify-center text-white font-display text-lg font-bold shadow-lg shadow-indigo-500/25">
            K
          </span>
          <Loader2 className="w-4 h-4 text-indigo-400 animate-spin" />
        </div>
      </div>
    );
  }

  return (
    <>
      <AnimatePresence mode="wait">
        {viewMode === 'landing' || !user ? (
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
              isAuthenticated={Boolean(user)}
              userName={user?.displayName || user?.email || null}
              onOpenAuth={(mode = 'signin') => openAuthModal(mode)}
              onOpenWorkspace={handleOpenWorkspace}
              onOpenMemories={handleOpenMemoriesFromLanding}
              onOpenSettings={handleOpenSettingsFromLanding}
              onStartTour={() => handleStartTour(0)}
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
              onStartTour={() => handleStartTour(1)}
              userDisplayName={userDisplayName}
              userEmail={userEmail}
              userPhotoURL={userPhotoURL}
              emailVerified={emailVerified}
              onSignOut={handleSignOut}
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
                      userEmail={userEmail}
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
                      userDisplayName={userDisplayName}
                      userEmail={userEmail}
                      emailVerified={emailVerified}
                      onResendVerification={resendVerification}
                      onRefreshVerification={refreshUser}
                      onSignOut={handleSignOut}
                      onOpenSidebar={() => setSidebarOpen(true)}
                      onStartTour={() => handleStartTour(1)}
                      onSaveSettings={handleSaveSettings}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </main>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sign In / Create Account / Google Auth Modal */}
      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        onClose={() => {
          setAuthModalOpen(false);
          pendingActionRef.current = null;
        }}
        onSuccess={handleAuthSuccess}
      />

      {/* Step-by-Step Interactive Spotlight Guide */}
      <TourGuide
        active={tourActive}
        stepIndex={tourStep}
        onNext={handleNextTourStep}
        onPrev={handlePrevTourStep}
        onClose={handleCloseTour}
      />
    </>
  );
}
