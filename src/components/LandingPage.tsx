import { motion } from 'motion/react';
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  Compass,
  Database,
  Layers,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import type { HindsightStatus } from '../types/app';
import { ResilientImage } from './ResilientImage';

interface LandingPageProps {
  geminiConfigured: boolean;
  hindsightStatus: HindsightStatus | null;
  isAuthenticated: boolean;
  userName?: string | null;
  onOpenAuth: (mode?: 'signin' | 'signup') => void;
  onOpenWorkspace: (initialPrompt?: string) => void;
  onOpenMemories: () => void;
  onOpenSettings: () => void;
  onStartTour: () => void;
}

const BUSINESS_STARTERS = [
  {
    category: 'Executive Strategy',
    prompt: 'Draft a Q1 market expansion roadmap with clear revenue milestones and team owners',
  },
  {
    category: 'Client Operations',
    prompt: 'Create a structured client onboarding checklist for an enterprise software rollout',
  },
  {
    category: 'Financial Review',
    prompt: 'Summarize key unit economics metrics to monitor before scaling an operations team',
  },
  {
    category: 'Team Briefing',
    prompt: 'Write a crisp executive memo announcing a new product reliability initiative',
  },
];

export function LandingPage({
  geminiConfigured,
  hindsightStatus,
  isAuthenticated,
  userName,
  onOpenAuth,
  onOpenWorkspace,
  onOpenMemories,
  onOpenSettings,
  onStartTour,
}: LandingPageProps) {
  return (
    <div className="min-h-screen bg-[#F8F9FC] dark:bg-[#070A12] text-slate-900 dark:text-slate-100 relative overflow-x-hidden">
      {/* Vibrant dark-mode ambient gradient mesh */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[720px] overflow-hidden"
      >
        <div className="animate-float-slow absolute -top-32 left-1/5 w-[560px] h-[560px] rounded-full bg-gradient-to-tr from-blue-600/20 via-violet-500/15 to-cyan-400/10 blur-3xl dark:from-blue-600/22 dark:via-violet-600/18 dark:to-orange-500/12" />
        <div className="animate-float-slow absolute top-24 right-1/6 w-[460px] h-[460px] rounded-full bg-gradient-to-bl from-orange-500/16 via-rose-500/12 to-indigo-500/15 blur-3xl dark:from-orange-500/18 dark:via-fuchsia-600/12 dark:to-blue-600/16" />
      </div>

      {/* Top Navigation Bar — Strictly 3 Zones */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-white/10 bg-[#F8F9FC]/80 dark:bg-[#070A12]/80 backdrop-blur-xl">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Wordmark */}
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-slate-950 dark:text-white whitespace-nowrap shrink-0 flex items-center gap-2.5"
          >
            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 via-violet-500 to-orange-500 animate-gradient-shift flex items-center justify-center text-white text-sm font-bold shadow-md shadow-indigo-500/25">
              K
            </span>
            Kora
          </a>

          {/* Zone 2: 4 Clean Single-Line Nav Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            <a
              href="#capabilities"
              className="hover:text-slate-950 dark:hover:text-white transition-colors duration-150 whitespace-nowrap shrink-0 relative py-1 after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-gradient-to-r after:from-blue-500 after:to-orange-500 after:scale-x-0 hover:after:scale-x-100 after:transition-transform after:origin-left"
            >
              Capabilities
            </a>
            <button
              type="button"
              onClick={onOpenMemories}
              className="hover:text-slate-950 dark:hover:text-white transition-colors duration-150 whitespace-nowrap shrink-0 relative py-1 after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-gradient-to-r after:from-blue-500 after:to-orange-500 after:scale-x-0 hover:after:scale-x-100 after:transition-transform after:origin-left cursor-pointer"
            >
              Memory Bank
            </button>
            <button
              type="button"
              onClick={onStartTour}
              className="hover:text-slate-950 dark:hover:text-white transition-colors duration-150 whitespace-nowrap shrink-0 relative py-1 after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-gradient-to-r after:from-blue-500 after:to-orange-500 after:scale-x-0 hover:after:scale-x-100 after:transition-transform after:origin-left cursor-pointer"
            >
              Guided Tour
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="hover:text-slate-950 dark:hover:text-white transition-colors duration-150 whitespace-nowrap shrink-0 relative py-1 after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-gradient-to-r after:from-blue-500 after:to-orange-500 after:scale-x-0 hover:after:scale-x-100 after:transition-transform after:origin-left cursor-pointer"
            >
              Preferences
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            {isAuthenticated ? (
              <button
                type="button"
                data-tour="landing-launch"
                onClick={() => onOpenWorkspace()}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-orange-500 animate-gradient-shift text-white text-sm font-semibold hover:brightness-110 transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 shadow-lg shadow-indigo-600/25 cursor-pointer inline-flex items-center gap-2"
              >
                {userName ? `Open (${userName.split(' ')[0]})` : 'Open Workspace'}
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                data-tour="landing-launch"
                onClick={() => onOpenAuth('signin')}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-orange-500 animate-gradient-shift text-white text-sm font-semibold hover:brightness-110 transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 shadow-lg shadow-indigo-600/25 cursor-pointer inline-flex items-center gap-2"
              >
                Sign In
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="relative z-10">
        {/* Hero Section */}
        <section className="max-w-[1200px] mx-auto px-6 pt-14 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 flex flex-col justify-center"
            >
              <p className="text-sm font-semibold bg-gradient-to-r from-blue-500 via-violet-400 to-orange-400 bg-clip-text text-transparent mb-4">
                Enterprise Conversational Intelligence & Team Memory
              </p>

              <h1
                className="font-display font-bold tracking-tight text-slate-950 dark:text-white leading-[1.06] mb-6"
                style={{ fontSize: 'clamp(2.35rem, 4.2vw, 3.85rem)', textWrap: 'balance' }}
              >
                Smarter decisions powered by{' '}
                <span className="bg-gradient-to-r from-blue-400 via-indigo-300 to-orange-400 bg-clip-text text-transparent">
                  living business memory.
                </span>
              </h1>

              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-[54ch] mb-8">
                Kora equips executives, analysts, and client teams with real-time Gemini reasoning
                and organized memory banks—keeping project context, client preferences, and
                strategic history ready in every conversation.
              </p>

              <div className="flex flex-wrap items-center gap-4 mb-10">
                <button
                  type="button"
                  onClick={() => (isAuthenticated ? onOpenWorkspace() : onOpenAuth('signup'))}
                  className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-orange-500 animate-gradient-shift hover:brightness-110 text-white font-semibold text-sm shadow-xl shadow-indigo-600/25 transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 inline-flex items-center gap-2 cursor-pointer"
                >
                  {isAuthenticated ? 'Start a Conversation' : 'Get Started Free'}
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onStartTour}
                  className="px-5 py-3.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-800 dark:text-slate-100 font-semibold text-sm transition-all duration-150 whitespace-nowrap shrink-0 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Compass className="w-4 h-4 text-orange-400" />
                  Take Interactive Tour
                </button>
              </div>

              {/* Clean unboxed business readiness summary */}
              <div className="pt-6 border-t border-slate-200/80 dark:border-white/10 grid grid-cols-3 gap-6">
                <div>
                  <div className="font-display text-lg font-bold text-slate-950 dark:text-white tabular-nums">
                    {geminiConfigured ? 'Live AI' : 'Standby'}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Gemini Reasoning Engine
                  </div>
                </div>
                <div>
                  <div className="font-display text-lg font-bold text-slate-950 dark:text-white tabular-nums">
                    {hindsightStatus?.connected ? 'Connected' : 'Ready'}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    External Memory Layer
                  </div>
                </div>
                <div>
                  <div className="font-display text-lg font-bold text-slate-950 dark:text-white tabular-nums">
                    Isolated
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Per-Team Memory Banks
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Right Visual Anchor with colorful ambient border */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 flex"
            >
              <div className="relative w-full rounded-2xl p-[1px] bg-gradient-to-br from-blue-500/40 via-violet-500/25 to-orange-500/40 shadow-2xl shadow-indigo-950/30">
                <div className="relative w-full h-full rounded-[15px] overflow-hidden bg-slate-950">
                  <ResilientImage
                    src="/src/assets/images/hero_kora_prism_1797601311633.jpg"
                    alt="Layered dichroic glass refracting cobalt blue and warm amber light"
                    fallbackTitle="Kora Intelligence Prism"
                    className="w-full h-full min-h-[340px] lg:min-h-[450px] object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#070A12]/95 via-[#070A12]/60 to-transparent p-6 sm:p-7">
                    <div className="text-xs font-semibold text-orange-300 mb-1.5">
                      Executive Workspace · Real-Time Context Recall
                    </div>
                    <p className="text-sm sm:text-base text-white/95 font-medium max-w-[44ch]">
                      Stream high-clarity answers, retain institutional knowledge across departments,
                      and keep client context organized in seconds.
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>

          {/* Interactive Business Prompt Launch Strip */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="mt-10 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white/90 dark:bg-[#0D1322]/90 backdrop-blur-xl p-5 sm:p-6 shadow-xl shadow-slate-950/5 dark:shadow-black/30"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Launch a Business Workflow
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Click any briefing template to open it in the chat workspace
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {BUSINESS_STARTERS.map((item) => (
                <button
                  key={item.category}
                  type="button"
                  onClick={() => onOpenWorkspace(item.prompt)}
                  className="group text-left p-4 rounded-xl border border-slate-200/80 dark:border-white/10 bg-[#F8F9FC] dark:bg-white/[0.03] hover:border-indigo-500/60 hover:bg-indigo-50/40 dark:hover:bg-indigo-500/10 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer flex flex-col justify-between gap-3"
                >
                  <span className="text-xs font-semibold text-blue-600 dark:text-orange-300">
                    {item.category}
                  </span>
                  <span className="text-sm text-slate-700 dark:text-slate-200 leading-snug group-hover:text-slate-950 dark:group-hover:text-white">
                    {item.prompt}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-blue-400">
                    Open brief
                    <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-1" />
                  </span>
                </button>
              ))}
            </div>
          </motion.div>
        </section>

        {/* Capabilities Bento Grid */}
        <section
          id="capabilities"
          className="max-w-[1200px] mx-auto px-6 py-16 lg:py-24 border-t border-slate-200/70 dark:border-white/10"
        >
          <div className="max-w-2xl mb-12">
            <p className="text-sm font-semibold text-orange-500 dark:text-orange-400 mb-2">
              Platform Capabilities
            </p>
            <h2
              className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white mb-4"
              style={{ textWrap: 'balance' }}
            >
              Built for fast-moving teams and clear client outcomes.
            </h2>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Combine instant conversational synthesis with organized, department-level memory
              banks so nothing important slips between meetings.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Wide Marquee Capability */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.4 }}
              className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-7 sm:p-8 flex flex-col justify-between gap-8 hover:border-blue-500/40 transition-colors"
            >
              <div>
                <div className="flex items-center justify-between gap-4 mb-5">
                  <span className="text-sm font-semibold text-blue-600 dark:text-blue-400">
                    01. Real-Time Executive Reasoning
                  </span>
                  <Zap className="w-5 h-5 text-blue-500" />
                </div>
                <h3 className="font-display text-2xl font-bold text-slate-950 dark:text-white mb-3">
                  Streaming intelligence that retains full meeting & session flow
                </h3>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed max-w-[60ch]">
                  Draft proposals, analyze operational bottlenecks, and iterate on strategy in real
                  time. Kora preserves multi-turn context across your conversation and surfaces the
                  exact background notes shaping each recommendation.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 border-t border-slate-100 dark:border-white/10">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Instant Synthesis
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Live streaming responses with zero friction.
                  </div>
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Transparent Recall
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Inspect which client facts informed each answer.
                  </div>
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Model Flexibility
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Switch between deep reasoning and rapid speed anytime.
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Visual Sculpture Card */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.4, delay: 0.08 }}
              className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden flex flex-col hover:border-orange-500/40 transition-colors"
            >
              <div className="h-52 overflow-hidden">
                <ResilientImage
                  src="/src/assets/images/memory_layers_sculpture_1797601311743.jpg"
                  alt="Translucent geometric acrylic and brushed aluminum memory blocks"
                  fallbackTitle="Institutional Memory Layers"
                  className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                />
              </div>
              <div className="p-7 flex-1 flex flex-col justify-between">
                <div>
                  <span className="text-sm font-semibold text-orange-500 dark:text-orange-400 block mb-2">
                    02. Institutional Memory Banks
                  </span>
                  <h3 className="font-display text-xl font-bold text-slate-950 dark:text-white mb-2">
                    Capture preferences, goals & client context
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Organize key facts and project decisions into searchable memory banks ready for
                    seamless Hindsight AI persistence.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenMemories}
                  className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 dark:text-blue-400 hover:text-orange-400 transition-colors cursor-pointer"
                >
                  Explore Memory Bank
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>

            {/* Bottom Business Cards */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.4, delay: 0.1 }}
              className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-7 hover:border-indigo-500/40 transition-colors"
            >
              <Briefcase className="w-5 h-5 text-indigo-400 mb-4" />
              <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white mb-2">
                03. Department & Role Isolation
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Separate product launches, research vaults, and client workspaces cleanly across
                team profiles so every division works with focused context.
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.4, delay: 0.14 }}
              className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-7 hover:border-emerald-500/40 transition-colors"
            >
              <ShieldCheck className="w-5 h-5 text-emerald-400 mb-4" />
              <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white mb-2">
                04. Enterprise Privacy Boundary
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Every AI request and memory operation routes through protected server endpoints,
                safeguarding sensitive credentials and business data.
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.4, delay: 0.18 }}
              className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-7 hover:border-orange-500/40 transition-colors"
            >
              <BarChart3 className="w-5 h-5 text-orange-400 mb-4" />
              <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white mb-2">
                05. Guided Workspace Experience
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Switch effortlessly between conversation threads, memory banks, and assistant
                preferences—or launch the interactive tour anytime.
              </p>
            </motion.div>
          </div>
        </section>

        {/* Clean Business CTA Band */}
        <section className="max-w-[1200px] mx-auto px-6 pb-20">
          <div className="rounded-3xl p-[1px] bg-gradient-to-r from-blue-500/40 via-violet-500/35 to-orange-500/40">
            <div className="rounded-[23px] bg-white dark:bg-[#0C111E] px-8 py-12 sm:px-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
              <div className="max-w-xl">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-500 dark:text-orange-300 mb-2">
                  <Layers className="w-4 h-4" />
                  <span>Ready When Your Team Is</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white mb-2">
                  Experience Kora in action right now.
                </h2>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
                  Open the workspace to start a briefing, or follow the step-by-step guided tour to
                  explore every tool.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={onStartTour}
                  className="px-5 py-3 rounded-xl border border-slate-200 dark:border-white/15 hover:bg-slate-50 dark:hover:bg-white/10 text-sm font-semibold text-slate-800 dark:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  Start Guided Tour
                </button>
                <button
                  type="button"
                  onClick={() => onOpenWorkspace()}
                  className="px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-orange-500 animate-gradient-shift text-white text-sm font-semibold shadow-lg shadow-indigo-600/25 hover:brightness-110 transition-all cursor-pointer inline-flex items-center gap-2 whitespace-nowrap"
                >
                  Open Workspace
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Business Footer */}
      <footer className="border-t border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-[#070A12]">
        <div className="max-w-[1200px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
            <span className="font-display font-bold">Kora</span>
            <span aria-hidden="true">·</span>
            <span>Business AI & Memory Workspace</span>
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onOpenWorkspace()}
              className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              Workspace
            </button>
            <button
              type="button"
              onClick={onOpenMemories}
              className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              Memory Bank
            </button>
            <button
              type="button"
              onClick={onStartTour}
              className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer inline-flex items-center gap-1"
            >
              <Database className="w-3.5 h-3.5" />
              Tour
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              Preferences
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
