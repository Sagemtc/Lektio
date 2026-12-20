import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { ArrowLeft, ArrowRight, BookOpen, X } from 'lucide-react';
import { interpolate } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { useI18n, useOnboarding } from './AppProviders';

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const TOUR_TARGETS = [
  'new-session',
  'dashboard',
  'ai-account',
  'settings',
] as const;

export function OnboardingTour() {
  const { open, completeOnboarding } = useOnboarding();
  const { t } = useI18n();
  const { pathname } = useLocation();
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState({ w: 1180, h: 800 });

  const isQuizPlayer = /^\/quiz\/[^/]+$/.test(pathname);
  const active = open && !isQuizPlayer;

  const steps = [
    {
      target: TOUR_TARGETS[0],
      title: t.onboarding.step1Title,
      body: t.onboarding.step1Body,
    },
    {
      target: TOUR_TARGETS[1],
      title: t.onboarding.step2Title,
      body: t.onboarding.step2Body,
    },
    {
      target: TOUR_TARGETS[2],
      title: t.onboarding.step3Title,
      body: t.onboarding.step3Body,
    },
    {
      target: TOUR_TARGETS[3],
      title: t.onboarding.step4Title,
      body: t.onboarding.step4Body,
    },
  ];

  const handleClose = useCallback(() => {
    setStep(0);
    completeOnboarding();
  }, [completeOnboarding]);

  const measureTarget = useCallback(() => {
    if (typeof window === 'undefined') return;
    setViewport({ w: window.innerWidth, h: window.innerHeight });
    if (step === 0 || step > steps.length) {
      setRect(null);
      return;
    }
    const targetName = steps[step - 1].target;
    const el = document.querySelector(`[data-tour="${targetName}"]`);
    if (!el) {
      setRect(null);
      return;
    }
    const box = el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) {
      setRect(null);
      return;
    }
    setRect({
      top: box.top,
      left: box.left,
      width: box.width,
      height: box.height,
    });
  }, [step, steps.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!active) return;
    const raf = window.requestAnimationFrame(() => measureTarget());
    const onResize = () => measureTarget();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [active, step, measureTarget, handleClose]);

  if (!active) return null;

  // Step 0: Centered Welcome Modal
  if (step === 0) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-welcome-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--backdrop)] p-4"
      >
        <div className="feedback-reveal w-full max-w-md rounded-[10px] border border-border-subtle bg-surface p-6 shadow-xl sm:p-7">
          <div className="flex items-start justify-between gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-accent-solid text-white">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </span>
            <button
              type="button"
              onClick={handleClose}
              aria-label={t.onboarding.skipTour}
              className="flex h-8 w-8 items-center justify-center rounded-[6px] text-ink-secondary hover:bg-subtle hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <p className="mt-4 font-mono text-xs uppercase tracking-wider text-accent-text">
            {t.onboarding.welcomeEyebrow}
          </p>
          <h2
            id="onboarding-welcome-title"
            className="mt-1 text-2xl font-semibold tracking-tight text-ink"
          >
            {t.onboarding.welcomeTitle}
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary">
            {t.onboarding.welcomeBody}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              className="min-h-10 rounded-[6px] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle"
            >
              {t.onboarding.skipTour}
            </button>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-[6px] bg-accent-solid px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover"
            >
              <span>{t.onboarding.startTour}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentStep = steps[step - 1];
  const isLast = step === steps.length;
  const pad = 5;
  const cardWidth = 310;

  const isLowerHalf = rect ? rect.top + rect.height / 2 > viewport.h / 2 : false;
  const popoverStyle: React.CSSProperties = rect
    ? {
        position: 'fixed',
        ...(isLowerHalf
          ? { bottom: Math.max(16, viewport.h - (rect.top + rect.height)) }
          : { top: Math.max(16, rect.top - 6) }),
        left: Math.min(
          rect.left + rect.width + 18,
          Math.max(16, viewport.w - cardWidth - 16)
        ),
        width: Math.min(cardWidth, viewport.w - 32),
        maxHeight: 'calc(100vh - 32px)',
        overflowY: 'auto',
      }
    : {
        position: 'fixed',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        width: Math.min(cardWidth, viewport.w - 32),
        maxHeight: 'calc(100vh - 32px)',
        overflowY: 'auto',
      };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-step-title"
      className="fixed inset-0 z-50"
    >
      {/* Backdrop: click-blocking full layer when unanchored, or spotlight cutout around sidebar item */}
      {rect ? (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            top: Math.max(0, rect.top - pad),
            left: Math.max(0, rect.left - pad),
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            borderRadius: 8,
            boxShadow: '0 0 0 9999px var(--backdrop)',
            border: '2px solid var(--accent-text)',
            pointerEvents: 'none',
          }}
        />
      ) : (
        <div
          aria-hidden="true"
          className="fixed inset-0 bg-[var(--backdrop)]"
        />
      )}

      {/* Invisible click shield so underlying UI isn't accidentally triggered */}
      <div
        aria-hidden="true"
        className="fixed inset-0"
        onClick={(e) => e.stopPropagation()}
      />

      <div
        style={popoverStyle}
        className="feedback-reveal z-10 rounded-[9px] border border-border-subtle bg-surface p-5 shadow-xl"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-medium text-accent-text">
            {interpolate(t.onboarding.stepCounter, {
              current: step,
              total: steps.length,
            })}
          </span>
          <button
            type="button"
            onClick={handleClose}
            className="text-xs font-medium text-ink-muted hover:text-ink"
          >
            {t.onboarding.skipTour}
          </button>
        </div>

        <h2
          id="onboarding-step-title"
          className="mt-2 text-base font-semibold text-ink"
        >
          {currentStep.title}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
          {currentStep.body}
        </p>

        <div className="mt-4 flex items-center gap-1.5">
          {steps.map((s, idx) => (
            <span
              key={s.target}
              className={cn(
                'h-1.5 rounded-full transition-all',
                idx + 1 === step
                  ? 'w-5 bg-accent-solid'
                  : 'w-1.5 bg-border-strong'
              )}
            />
          ))}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex min-h-9 items-center gap-1 rounded-[6px] border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-subtle"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.onboarding.back}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (isLast) handleClose();
              else setStep((s) => s + 1);
            }}
            className="inline-flex min-h-9 items-center gap-1 rounded-[6px] bg-accent-solid px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-solid-hover"
          >
            <span>{isLast ? t.onboarding.finish : t.onboarding.next}</span>
            {!isLast && (
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
