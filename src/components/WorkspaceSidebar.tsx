import { useState } from 'react';
import {
  Compass,
  Database,
  Home,
  MessageSquare,
  Plus,
  Search,
  Settings,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type { ConversationSummary, UserProfileOption } from '../types/app';

export type WorkspaceTab = 'chat' | 'memories' | 'settings';

interface WorkspaceSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onBackToLanding: () => void;
  onStartTour: () => void;
  userId: string;
  profiles: UserProfileOption[];
  onSwitchUser: (userId: string) => void;
  conversations: ConversationSummary[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  onDeleteConversation: (id: string) => void;
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function WorkspaceSidebar({
  isOpen,
  onClose,
  activeTab,
  onSelectTab,
  onBackToLanding,
  onStartTour,
  userId,
  profiles,
  onSwitchUser,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
}: WorkspaceSidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [customUserInput, setCustomUserInput] = useState('');
  const [showCustomUser, setShowCustomUser] = useState(false);

  const filteredConversations = conversations.filter((conv) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      conv.title.toLowerCase().includes(q) || conv.preview.toLowerCase().includes(q)
    );
  });

  const handleApplyCustomUser = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customUserInput.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (cleaned) {
      onSwitchUser(cleaned);
      setCustomUserInput('');
      setShowCustomUser(false);
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#0B101D] border-r border-slate-200/90 dark:border-white/10">
      {/* Brand & Mobile Close */}
      <div className="px-4 h-16 flex items-center justify-between border-b border-slate-200/80 dark:border-white/10 shrink-0">
        <button
          type="button"
          onClick={onBackToLanding}
          className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-950 dark:text-white hover:opacity-80 transition-opacity cursor-pointer whitespace-nowrap"
        >
          <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 via-violet-500 to-orange-500 animate-gradient-shift flex items-center justify-center text-white text-sm font-bold shadow-sm">
            K
          </span>
          Kora
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close sidebar"
          className="lg:hidden p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary New Conversation Action */}
      <div className="p-4 shrink-0 space-y-3" data-tour="sidebar-new-chat">
        <button
          type="button"
          onClick={() => {
            onNewConversation();
            onSelectTab('chat');
            onClose();
          }}
          className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-orange-500 animate-gradient-shift hover:brightness-110 text-white text-sm font-semibold shadow-md shadow-indigo-600/20 transition-all duration-150 active:scale-[0.98] flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Conversation
        </button>

        {/* Search Conversations */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter conversations..."
            aria-label="Filter conversations"
            className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-[#F8F9FC] dark:bg-white/[0.04] text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
        </div>
      </div>

      {/* Conversation History List */}
      <div className="flex-1 overflow-y-auto px-3 pb-3 custom-scrollbar">
        <div className="px-2 pb-2 text-xs font-semibold text-slate-400 dark:text-slate-500">
          Conversations
        </div>

        {filteredConversations.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            {searchQuery.trim()
              ? 'No matching conversations found.'
              : 'No conversations yet. Start a thread above.'}
          </div>
        ) : (
          <ul className="space-y-1">
            {filteredConversations.map((conv) => {
              const isActive = conv.id === activeConversationId && activeTab === 'chat';
              return (
                <li key={conv.id} className="group relative">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectConversation(conv.id);
                      onSelectTab('chat');
                      onClose();
                    }}
                    className={`w-full text-left px-3 py-2.5 pr-9 rounded-xl transition-all duration-150 cursor-pointer ${
                      isActive
                        ? 'bg-gradient-to-r from-blue-600/15 via-indigo-600/15 to-orange-500/10 text-slate-950 dark:text-white border border-indigo-500/30'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-white/[0.05] border border-transparent'
                    }`}
                  >
                    <div className="text-sm font-medium truncate">{conv.title}</div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 tabular-nums">
                      <span>{conv.messageCount} msgs</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeTime(conv.updatedAt)}</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteConversation(conv.id);
                    }}
                    aria-label={`Delete ${conv.title}`}
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10 transition-all cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Team Profile Switcher */}
      <div className="px-3 py-3 border-t border-slate-200/80 dark:border-white/10 shrink-0">
        <div className="flex items-center justify-between px-1 mb-2">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-indigo-400" />
            Team Profile
          </span>
          <button
            type="button"
            onClick={() => setShowCustomUser((v) => !v)}
            className="text-[11px] font-medium text-blue-600 dark:text-orange-300 hover:underline cursor-pointer"
          >
            {showCustomUser ? 'Cancel' : 'Custom ID'}
          </button>
        </div>

        {showCustomUser ? (
          <form onSubmit={handleApplyCustomUser} className="flex gap-1.5">
            <input
              type="text"
              value={customUserInput}
              onChange={(e) => setCustomUserInput(e.target.value)}
              placeholder="e.g. sales-team"
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-[#F8F9FC] dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
            >
              Use
            </button>
          </form>
        ) : (
          <select
            aria-label="Active team profile"
            value={userId}
            onChange={(e) => onSwitchUser(e.target.value)}
            className="w-full px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/10 bg-[#F8F9FC] dark:bg-white/[0.04] text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id} className="dark:bg-[#0B101D]">
                {p.label} ({p.role})
              </option>
            ))}
            {!profiles.some((p) => p.id === userId) && (
              <option value={userId} className="dark:bg-[#0B101D]">
                Custom: {userId}
              </option>
            )}
          </select>
        )}
      </div>

      {/* Workspace Navigation Footer */}
      <nav
        aria-label="Workspace sections"
        className="p-3 border-t border-slate-200/80 dark:border-white/10 space-y-1 shrink-0"
      >
        <button
          type="button"
          onClick={() => {
            onSelectTab('chat');
            onClose();
          }}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'chat'
              ? 'bg-indigo-500/15 text-indigo-700 dark:text-white'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <MessageSquare className="w-4 h-4 text-blue-400" />
          Executive Chat
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectTab('memories');
            onClose();
          }}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'memories'
              ? 'bg-indigo-500/15 text-indigo-700 dark:text-white'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Database className="w-4 h-4 text-orange-400" />
          Memory Bank
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectTab('settings');
            onClose();
          }}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'settings'
              ? 'bg-indigo-500/15 text-indigo-700 dark:text-white'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Settings className="w-4 h-4 text-violet-400" />
          Preferences
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            onStartTour();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-indigo-600 dark:text-indigo-300 hover:bg-indigo-500/10 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Compass className="w-4 h-4 text-orange-400" />
          Guided Tour
        </button>

        <button
          type="button"
          onClick={onBackToLanding}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          <Home className="w-4 h-4" />
          Overview
        </button>
      </nav>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[276px] shrink-0 h-full">
        {sidebarContent}
      </aside>

      {isOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[280px] max-w-[85vw] h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
