import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Database,
  FolderPlus,
  Info,
  Menu,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { HindsightStatus, MemoryBank, MemoryItem } from '../types/app';
import {
  clearBankMemories,
  createBank,
  deleteMemoryRecord,
  fetchMemoryBanks,
  retrieveMemories,
  saveMemoryRecord,
  searchMemories,
} from '../lib/api';

interface MemoryManagerProps {
  userId: string;
  userEmail?: string;
  activeBankId: string;
  onChangeBank: (bankId: string) => void;
  onOpenSidebar: () => void;
  onStatusUpdate: (status: HindsightStatus) => void;
  onMemorySaved?: () => void;
}

const CATEGORIES: Array<{
  id: MemoryItem['category'];
  label: string;
  placeholder: string;
}> = [
  {
    id: 'preference',
    label: 'Preference',
    placeholder: 'e.g. Always keep weekly client updates concise with 3 bullet points and clear owners.',
  },
  {
    id: 'fact',
    label: 'Client Fact',
    placeholder: 'e.g. Customer: Acme Logistics uses quarterly billing and has 14 regional warehouses.',
  },
  {
    id: 'project',
    label: 'Project',
    placeholder: 'e.g. Q2 Enterprise Portal Launch: targeting 24-hour onboarding SLA by June.',
  },
  {
    id: 'note',
    label: 'Briefing Note',
    placeholder: 'e.g. Follow up with Sarah on Thursday regarding the annual pricing proposal.',
  },
];

export function MemoryManager({
  userId,
  userEmail,
  activeBankId,
  onChangeBank,
  onOpenSidebar,
  onStatusUpdate,
  onMemorySaved,
}: MemoryManagerProps) {
  const [status, setStatus] = useState<HindsightStatus | null>(null);
  const [banks, setBanks] = useState<MemoryBank[]>([]);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [draftsByCategory, setDraftsByCategory] = useState<Record<MemoryItem['category'], string>>({
    preference: '',
    fact: '',
    project: '',
    note: '',
  });
  const [category, setCategory] = useState<MemoryItem['category']>('preference');
  const [listFilter, setListFilter] = useState<'all' | MemoryItem['category']>('all');
  const [saving, setSaving] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [activeSearchLabel, setActiveSearchLabel] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const content = draftsByCategory[category];
  const activeCategoryMeta = CATEGORIES.find((c) => c.id === category) || CATEGORIES[0];

  const [showNewBank, setShowNewBank] = useState(false);
  const [newBankName, setNewBankName] = useState('');
  const [newBankDesc, setNewBankDesc] = useState('');

  const loadData = async (targetBank = activeBankId) => {
    setLoading(true);
    setError(null);
    try {
      const [bankRes, memRes] = await Promise.all([
        fetchMemoryBanks(userId),
        retrieveMemories(userId, targetBank),
      ]);
      setStatus(bankRes.status);
      onStatusUpdate(bankRes.status);
      setBanks(bankRes.banks);
      setMemories(memRes.memories);
      setActiveSearchLabel(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load memory bank.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setMemories([]);
    setBanks([]);
    setActiveSearchLabel(null);
    setConfirmClear(false);
    setError(null);
    let cancelled = false;
    setLoading(true);

    Promise.all([
      fetchMemoryBanks(userId),
      retrieveMemories(userId, activeBankId),
    ])
      .then(([bankRes, memRes]) => {
        if (cancelled) return;
        setStatus(bankRes.status);
        onStatusUpdate(bankRes.status);
        setBanks(bankRes.banks);
        setMemories(memRes.memories);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to load memory bank.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId, activeBankId]);

  const handleSaveMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftsByCategory[category].trim();
    if (!trimmed || saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await saveMemoryRecord(userId, activeBankId, trimmed, category);
      setStatus(res.status);
      onStatusUpdate(res.status);
      setDraftsByCategory((prev) => ({ ...prev, [category]: '' }));
      await loadData(activeBankId);
      onMemorySaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save memory.');
    } finally {
      setSaving(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearching(true);
    setError(null);
    try {
      const res = await searchMemories(userId, activeBankId, searchQuery);
      setMemories(res.memories);
      setActiveSearchLabel(searchQuery.trim() ? searchQuery.trim() : null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleClearSearch = async () => {
    setSearchQuery('');
    setActiveSearchLabel(null);
    await loadData(activeBankId);
  };

  const handleDeleteMemory = async (memoryId: string) => {
    try {
      await deleteMemoryRecord(userId, activeBankId, memoryId);
      setMemories((prev) => prev.filter((m) => m.id !== memoryId));
      const bankRes = await fetchMemoryBanks(userId);
      setBanks(bankRes.banks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete memory.');
    }
  };

  const handleClearAllMemories = async () => {
    if (clearing) return;
    setClearing(true);
    setError(null);
    try {
      const res = await clearBankMemories(userId, activeBankId);
      setStatus(res.status);
      onStatusUpdate(res.status);
      setMemories([]);
      setConfirmClear(false);
      setSearchQuery('');
      setActiveSearchLabel(null);
      const bankRes = await fetchMemoryBanks(userId);
      setBanks(bankRes.banks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear memory bank.');
    } finally {
      setClearing(false);
    }
  };

  const handleCreateBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBankName.trim()) return;
    try {
      const res = await createBank(userId, newBankName.trim(), newBankDesc.trim());
      setNewBankName('');
      setNewBankDesc('');
      setShowNewBank(false);
      onChangeBank(res.bank.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create memory bank.');
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#F8F9FC] dark:bg-[#070A12]">
      <header className="h-16 px-4 sm:px-6 border-b border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#0B101D]/85 backdrop-blur-xl flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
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
              Institutional Memory Bank
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {userEmail ? (
                <>
                  Account: <span className="font-medium text-indigo-400">{userEmail}</span> · Bank:{' '}
                </>
              ) : (
                <>Private Bank: </>
              )}
              <span className="font-mono text-orange-300">{activeBankId}</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowNewBank((v) => !v)}
          className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.05] hover:border-indigo-500/50 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <FolderPlus className="w-3.5 h-3.5 text-orange-400" />
          New Bank
        </button>
      </header>

      <div className="flex-1 overflow-y-auto custom-scrollbar px-4 sm:px-6 py-6">
        <div className="max-w-[980px] mx-auto space-y-6">
          {/* Honest External Memory Connection Banner */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              status?.connected
                ? 'border-emerald-500/35 bg-emerald-50/70 dark:bg-emerald-950/25'
                : 'border-indigo-500/30 bg-indigo-50/70 dark:bg-[#0D1322]'
            }`}
          >
            <div className="flex items-start gap-3.5">
              {status?.connected ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Info className="w-5 h-5 text-blue-500 dark:text-orange-400 shrink-0 mt-0.5" />
              )}
              <div>
                <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white mb-1">
                  {status?.connected
                    ? 'Hindsight Long-Term Memory Active'
                    : 'Session Memory Mode (External Hindsight Sync Not Connected)'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-[68ch]">
                  {status?.connected
                    ? 'All saved notes and client preferences synchronize directly with your Hindsight AI workspace.'
                    : 'Notes captured here enrich your active conversations right away. External Hindsight AI cloud sync activates once credentials are connected.'}
                </p>
              </div>
            </div>
          </motion.div>

          {/* Create Bank Form */}
          {showNewBank && (
            <form
              onSubmit={handleCreateBank}
              className="rounded-2xl border border-indigo-500/40 bg-white dark:bg-[#0D1322] p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                  Create Memory Bank
                </h3>
                <button
                  type="button"
                  onClick={() => setShowNewBank(false)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={newBankName}
                  onChange={(e) => setNewBankName(e.target.value)}
                  placeholder="Bank name (e.g. Enterprise Clients)"
                  className="px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-[#F8F9FC] dark:bg-white/[0.04] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                />
                <input
                  type="text"
                  value={newBankDesc}
                  onChange={(e) => setNewBankDesc(e.target.value)}
                  placeholder="Purpose or department description"
                  className="px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-[#F8F9FC] dark:bg-white/[0.04] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Create Bank
                </button>
              </div>
            </form>
          )}

          {/* Memory Bank Selector Strip */}
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
              Active Memory Banks
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {banks.map((bank) => {
                const selected = bank.id === activeBankId;
                return (
                  <button
                    key={bank.id}
                    type="button"
                    onClick={() => onChangeBank(bank.id)}
                    className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                      selected
                        ? 'border-indigo-500/70 bg-gradient-to-br from-blue-600/15 via-indigo-600/10 to-orange-500/10'
                        : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-display text-sm font-bold text-slate-950 dark:text-white truncate">
                        {bank.name}
                      </span>
                      <span className="font-mono text-xs text-orange-400 tabular-nums shrink-0">
                        {bank.memoryCount}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {bank.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Save & Search Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Save Memory Card */}
            <form
              onSubmit={handleSaveMemory}
              data-tour="memory-save-card"
              className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-4 h-fit"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                    Enter Customer & Business Data
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Save client facts, preferences, or project goals first—Kora automatically uses them in Chat.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (saving) return;
                    setSaving(true);
                    setError(null);
                    try {
                      await saveMemoryRecord(
                        userId,
                        activeBankId,
                        'Customer: Acme Logistics prefers concise weekly status briefs and uses quarterly billing.',
                        'fact'
                      );
                      await saveMemoryRecord(
                        userId,
                        activeBankId,
                        'Project Goal: Launch enterprise onboarding portal by Q2 with 24-hour SLA.',
                        'project'
                      );
                      await loadData(activeBankId);
                      onMemorySaved?.();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Failed to load sample customer data.');
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="text-[11px] font-semibold text-indigo-600 dark:text-orange-300 hover:underline shrink-0 cursor-pointer"
                >
                  Load sample
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 dark:bg-white/[0.04] rounded-xl">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      category === cat.id
                        ? 'bg-white dark:bg-indigo-600 text-slate-950 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <textarea
                rows={4}
                value={content}
                onChange={(e) =>
                  setDraftsByCategory((prev) => ({ ...prev, [category]: e.target.value }))
                }
                placeholder={activeCategoryMeta.placeholder}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#F8F9FC] dark:bg-white/[0.03] p-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              />

              <button
                type="submit"
                disabled={!content.trim() || saving}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-orange-500 animate-gradient-shift hover:brightness-110 disabled:opacity-40 text-white text-xs font-semibold transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-indigo-600/20"
              >
                <Plus className="w-4 h-4" />
                {saving ? 'Saving…' : `Save ${activeCategoryMeta.label}`}
              </button>
            </form>

            {/* Search & Retrieved Memories List */}
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 flex flex-col">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                    Saved Context Records
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeSearchLabel
                      ? `Filtered by "${activeSearchLabel}"`
                      : 'Available for automatic recall in chat'}
                  </p>
                </div>

                <form onSubmit={handleSearch} className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search records…"
                      className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-[#F8F9FC] dark:bg-white/[0.04] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={searching}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Search
                  </button>
                  {activeSearchLabel && (
                    <button
                      type="button"
                      onClick={handleClearSearch}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </form>
              </div>

              {error && (
                <div className="mb-4 text-xs text-red-400 bg-red-950/30 border border-red-500/30 rounded-lg p-3">
                  {error}
                </div>
              )}

              {/* Category Filter Tabs + Clear All */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100 dark:border-white/10">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setListFilter('all')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      listFilter === 'all'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    All ({memories.length})
                  </button>
                  {CATEGORIES.map((cat) => {
                    const count = memories.filter((m) => m.category === cat.id).length;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setListFilter(cat.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          listFilter === cat.id
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {cat.label} ({count})
                      </button>
                    );
                  })}
                </div>

                {memories.length > 0 && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {confirmClear ? (
                      <>
                        <button
                          type="button"
                          disabled={clearing}
                          onClick={handleClearAllMemories}
                          className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          {clearing ? 'Clearing…' : 'Confirm Clear'}
                        </button>
                        <button
                          type="button"
                          disabled={clearing}
                          onClick={() => setConfirmClear(false)}
                          className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/15 text-xs text-slate-600 dark:text-slate-300 hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmClear(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-red-500 dark:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Clear All
                      </button>
                    )}
                  </div>
                )}
              </div>

              {loading ? (
                <div className="space-y-3 py-4">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="h-16 rounded-xl bg-slate-100 dark:bg-white/5 animate-pulse"
                    />
                  ))}
                </div>
              ) : (() => {
                const visibleMemories =
                  listFilter === 'all'
                    ? memories
                    : memories.filter((m) => m.category === listFilter);

                if (visibleMemories.length === 0) {
                  return (
                    <div className="py-12 text-center flex flex-col items-center">
                      <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-white/5 text-indigo-400 flex items-center justify-center mb-3">
                        <Database className="w-5 h-5" />
                      </div>
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                        {activeSearchLabel
                          ? 'No matching records found'
                          : listFilter !== 'all'
                            ? `No ${CATEGORIES.find((c) => c.id === listFilter)?.label.toLowerCase()} records yet`
                            : 'No records saved in this bank yet'}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-[38ch]">
                        Capture a preference, client detail, or project brief on the left to personalize
                        future conversations.
                      </p>
                    </div>
                  );
                }

                return (
                  <ul className="divide-y divide-slate-100 dark:divide-white/10">
                    {visibleMemories.map((mem) => (
                      <li
                        key={mem.id}
                        className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                            {mem.content}
                          </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
                          <span className="capitalize font-medium text-indigo-500 dark:text-orange-300">
                            {mem.category}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {mem.source === 'hindsight_api'
                              ? 'Hindsight Sync'
                              : 'Active Session'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {new Date(mem.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {typeof mem.relevanceScore === 'number' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-blue-400">
                                Match {(mem.relevanceScore * 100).toFixed(0)}%
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteMemory(mem.id)}
                        aria-label="Delete memory record"
                        className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
                );
              })()}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
