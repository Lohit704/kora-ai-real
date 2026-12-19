import { useEffect, useLayoutEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, Compass, X } from 'lucide-react';

export interface TourStep {
  id: string;
  target: string;
  title: string;
  description: string;
  actionHint: string;
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'landing-launch',
    target: 'landing-launch',
    title: 'Step 1 · Enter the AI Workspace',
    description:
      'Start on the platform overview, then launch the interactive workspace to collaborate with Kora on strategy, briefings, and analysis.',
    actionHint: 'Click "Open Workspace" above or press Next to continue.',
  },
  {
    id: 'sidebar-new-chat',
    target: 'sidebar-new-chat',
    title: 'Step 2 · Start New Conversations',
    description:
      'After saving customer data in one chat, click "New Conversation" here to query and match customers across your entire Hindsight memory bank.',
    actionHint: 'Click "New Conversation" anytime or press Next.',
  },
  {
    id: 'chat-composer',
    target: 'chat-composer',
    title: 'Step 3 · Paste Sheets or Ask to Match',
    description:
      'Paste or upload structured CSV/JSON sheets or unstructured notes for 1 or many customers to save them into Hindsight—or ask which customer fits a timing, period, product, and amount.',
    actionHint: 'Paste/upload customer data or send a match query, then press Next.',
  },
  {
    id: 'memory-save-card',
    target: 'memory-save-card',
    title: 'Step 4 · Inspect & Manage Memory Bank',
    description:
      'View all customer records extracted from chat or add preferences, client facts, and briefing notes directly inside dedicated memory banks.',
    actionHint: 'Inspect your stored records or press Next to review Settings.',
  },
  {
    id: 'settings-panel',
    target: 'settings-panel',
    title: 'Step 5 · Tailor Model & Persona',
    description:
      'Select your preferred Gemini intelligence tier, adjust reasoning depth, customize Kora’s business tone, or switch themes.',
    actionHint: 'Click Finish Tour when you are ready to explore freely.',
  },
];

interface TourGuideProps {
  active: boolean;
  stepIndex: number;
  onNext: () => void;
  onPrev: () => void;
  onClose: () => void;
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function TourGuide({
  active,
  stepIndex,
  onNext,
  onPrev,
  onClose,
}: TourGuideProps) {
  const [rect, setRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState({ w: 1280, h: 800 });

  const currentStep = TOUR_STEPS[stepIndex];

  const measureTarget = () => {
    if (!active || !currentStep) {
      setRect(null);
      return;
    }

    setViewport({ w: window.innerWidth, h: window.innerHeight });

    const el = document.querySelector(`[data-tour="${currentStep.target}"]`);
    if (!el) {
      setRect(null);
      return;
    }

    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) {
      setRect(null);
      return;
    }

    setRect({
      top: r.top,
      left: r.left,
      width: r.width,
      height: r.height,
    });
  };

  useLayoutEffect(() => {
    if (!active) return;
    measureTarget();
    const t1 = setTimeout(measureTarget, 120);
    const t2 = setTimeout(measureTarget, 320);

    window.addEventListener('resize', measureTarget);
    window.addEventListener('scroll', measureTarget, true);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
    };
  }, [active, stepIndex]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, onClose]);

  if (!active || !currentStep) return null;

  const isLast = stepIndex === TOUR_STEPS.length - 1;
  const pad = 8;

  // Compute safe popover coordinates inside viewport
  const cardWidth = Math.min(360, viewport.w - 32);
  let cardTop = Math.max(20, viewport.h / 2 - 120);
  let cardLeft = Math.max(16, (viewport.w - cardWidth) / 2);

  if (rect) {
    const spaceBelow = viewport.h - (rect.top + rect.height + pad);
    const spaceAbove = rect.top - pad;
    const spaceRight = viewport.w - (rect.left + rect.width + pad);

    if (spaceRight >= cardWidth + 24 && rect.width < viewport.w * 0.45) {
      cardLeft = Math.min(viewport.w - cardWidth - 16, rect.left + rect.width + 18);
      cardTop = Math.min(Math.max(16, rect.top), viewport.h - 270);
    } else if (spaceBelow >= 240) {
      cardTop = rect.top + rect.height + 16;
      cardLeft = Math.min(Math.max(16, rect.left), viewport.w - cardWidth - 16);
    } else if (spaceAbove >= 240) {
      cardTop = Math.max(16, rect.top - 236);
      cardLeft = Math.min(Math.max(16, rect.left), viewport.w - cardWidth - 16);
    } else {
      cardTop = Math.max(16, viewport.h - 260);
      cardLeft = Math.min(Math.max(16, rect.left), viewport.w - cardWidth - 16);
    }
  }

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[70] pointer-events-none">
        {/* Soft spotlight backdrop panels around the target so target remains clickable */}
        {rect ? (
          <>
            <div
              className="fixed inset-0 bg-slate-950/55 backdrop-blur-[1px] pointer-events-auto transition-opacity duration-200"
              style={{
                clipPath: `polygon(
                  0% 0%, 0% 100%, 100% 100%, 100% 0%, 0% 0%,
                  ${rect.left - pad}px ${rect.top - pad}px,
                  ${rect.left + rect.width + pad}px ${rect.top - pad}px,
                  ${rect.left + rect.width + pad}px ${rect.top + rect.height + pad}px,
                  ${rect.left - pad}px ${rect.top + rect.height + pad}px,
                  ${rect.left - pad}px ${rect.top - pad}px
                )`,
              }}
              onClick={onClose}
            />
            {/* Colorful animated spotlight border ring */}
            <motion.div
              key={`ring-${currentStep.id}`}
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.25 }}
              className="fixed rounded-2xl pointer-events-none"
              style={{
                top: rect.top - pad,
                left: rect.left - pad,
                width: rect.width + pad * 2,
                height: rect.height + pad * 2,
                boxShadow:
                  '0 0 0 2px rgba(99, 102, 241, 0.9), 0 0 28px 4px rgba(59, 130, 246, 0.4), 0 0 42px 6px rgba(249, 115, 22, 0.2)',
              }}
            />
          </>
        ) : (
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px] pointer-events-auto"
            onClick={onClose}
          />
        )}

        {/* Pop-up Tour Card */}
        <motion.div
          key={currentStep.id}
          initial={{ opacity: 0, y: 10, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.97 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          style={{
            top: cardTop,
            left: cardLeft,
            width: cardWidth,
          }}
          className="fixed pointer-events-auto rounded-2xl p-[1px] bg-gradient-to-br from-blue-500 via-violet-500 to-orange-500 shadow-2xl shadow-indigo-950/50"
        >
          <div className="rounded-[15px] bg-[#0D1322] text-slate-100 p-5">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-400">
                <Compass className="w-4 h-4 text-orange-400" />
                <span className="font-mono tabular-nums">
                  {stepIndex + 1} / {TOUR_STEPS.length}
                </span>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close guided tour"
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Colorful progress bar */}
            <div className="h-1 w-full rounded-full bg-slate-800 overflow-hidden mb-4">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-500 via-violet-500 to-orange-500 transition-all duration-300"
                style={{ width: `${((stepIndex + 1) / TOUR_STEPS.length) * 100}%` }}
              />
            </div>

            <h3 className="font-display text-base font-bold text-white mb-1.5">
              {currentStep.title}
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-3">
              {currentStep.description}
            </p>
            <p className="text-xs font-medium text-indigo-300 bg-indigo-950/50 border border-indigo-500/25 rounded-lg px-3 py-2 mb-4">
              {currentStep.actionHint}
            </p>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onClose}
                className="text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                Skip tour
              </button>

              <div className="flex items-center gap-2">
                {stepIndex > 0 && (
                  <button
                    type="button"
                    onClick={onPrev}
                    className="px-3 py-1.5 rounded-lg border border-slate-700 hover:border-slate-500 text-xs font-semibold text-slate-200 inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back
                  </button>
                )}

                <button
                  type="button"
                  onClick={isLast ? onClose : onNext}
                  className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-blue-600 via-indigo-600 to-orange-500 animate-gradient-shift text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-md shadow-indigo-600/25 hover:brightness-110 transition-all cursor-pointer"
                >
                  <span>{isLast ? 'Finish Tour' : 'Next Step'}</span>
                  {isLast ? <Check className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
