'use client';

import {
  Button, MotionDiv, MotionSpan, Stepper, Surface, useToast,
} from '@weatherlyx/ui';
import { AnimatePresence, useReducedMotion } from 'framer-motion';
import { Bell, ChevronRight, MapPin, Ruler, SkipForward } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import { enablePush, readPushState } from '@/lib/push';
import { useUi } from '@/lib/store';

interface Props { apiBaseUrl: string; locale: string }
type StepKey = 'geo' | 'units' | 'notifications';
const STEPS: StepKey[] = ['geo', 'units', 'notifications'];

/** Aurora Deep motion language — the soft settle shared with Stepper/MetricCard. */
const springSoft = { type: 'spring', stiffness: 320, damping: 26, mass: 0.7 } as const;
/** Tighter pop for the step icon halo (mirrors EmptyState's haloSpring). */
const haloSpring = { type: 'spring', stiffness: 360, damping: 18, mass: 0.6 } as const;

/**
 * OnboardingClient — 3-step first-run wizard.
 *
 *   1. Geolocation permission (or skip)
 *   2. Unit preset (metric / imperial)
 *   3. Severe-weather push opt-in
 *
 * Each step is a Surface card with a weather-tinted icon ring, motion
 * stagger between steps via Framer Motion `AnimatePresence`, and a
 * unified `Stepper` indicator that fills as the user progresses.
 * Skip is always available — the welcome experience never hard-gates
 * the app behind permissions.
 */
export function OnboardingClient({ apiBaseUrl, locale }: Props) {
  const t = useTranslations();
  const router = useRouter();
  const toast = useToast();
  const setGeo = useUi((s) => s.setGeo);
  const setUnits = useUi((s) => s.setUnits);

  const [step, setStep] = useState<StepKey>('geo');
  const [dir, setDir] = useState<1 | -1>(1);
  const [busy, setBusy] = useState(false);
  const stepIndex = STEPS.indexOf(step);
  const reduce = useReducedMotion() ?? false;

  // Navigate while recording direction so the slide animates the natural way
  // (forward = in from the right, back = in from the left).
  const goTo = (next: StepKey) => {
    setDir(STEPS.indexOf(next) >= stepIndex ? 1 : -1);
    setStep(next);
  };

  const finish = () => router.replace(`/${locale}`);

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Stepper count={STEPS.length} current={stepIndex} ariaLabel="Onboarding steps" />
        {/* Quiet orientation cue under the pills — fades/cross-counts per step. */}
        <AnimatePresence mode="wait" initial={false}>
          <MotionDiv
            key={stepIndex}
            initial={reduce ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={reduce ? { duration: 0.15 } : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="text-center text-[11px] font-medium uppercase tracking-[0.18em] text-muted-fg tabular-nums"
          >
            {t.has('onboarding.stepOf')
              ? t('onboarding.stepOf', { n: stepIndex + 1, total: STEPS.length })
              : `Step ${stepIndex + 1} of ${STEPS.length}`}
          </MotionDiv>
        </AnimatePresence>
      </div>

      <AnimatePresence mode="wait" custom={dir} initial={false}>
        {step === 'geo' && (
          <StepShell key="geo" dir={dir} reduce={reduce}>
            <StepCard
              reduce={reduce}
              icon={<MapPin aria-hidden className="h-6 w-6 text-weather" />}
              title={t.has('onboarding.geo.title') ? t('onboarding.geo.title') : 'Where are you?'}
              body={
                t.has('onboarding.geo.body')
                  ? t('onboarding.geo.body')
                  : 'Share your location once for instant forecasts. We never sell location data and you can disable it anytime in Settings.'
              }
            >
              <Button
                variant="weather"
                size="md"
                loading={busy}
                onClick={() => {
                  if (typeof navigator === 'undefined' || !navigator.geolocation) {
                    goTo('units');
                    return;
                  }
                  setBusy(true);
                  navigator.geolocation.getCurrentPosition(
                    (pos) => {
                      setGeo(pos.coords.latitude, pos.coords.longitude);
                      setBusy(false);
                      toast.push({
                        tone: 'success',
                        title: 'Location set',
                        description: `±${Math.round(pos.coords.accuracy)} m accuracy.`,
                      });
                      goTo('units');
                    },
                    () => { setBusy(false); goTo('units'); },
                    { enableHighAccuracy: false, timeout: 8000, maximumAge: 5 * 60_000 },
                  );
                }}
              >
                {t.has('onboarding.geo.allow') ? t('onboarding.geo.allow') : 'Allow location'}
              </Button>
              <SkipBtn onSkip={() => goTo('units')} />
            </StepCard>
          </StepShell>
        )}

        {step === 'units' && (
          <StepShell key="units" dir={dir} reduce={reduce}>
            <StepCard
              reduce={reduce}
              icon={<Ruler aria-hidden className="h-6 w-6 text-weather" />}
              title={t.has('onboarding.units.title') ? t('onboarding.units.title') : 'Pick your units'}
              body={
                t.has('onboarding.units.body')
                  ? t('onboarding.units.body')
                  : 'You can fine-tune individual units later in Settings.'
              }
            >
              <div className="flex flex-wrap gap-2">
                <PresetBtn
                  label={t.has('onboarding.units.metric') ? t('onboarding.units.metric') : 'Metric (°C, km/h)'}
                  onClick={() => {
                    setUnits({ temperature: 'c', wind: 'kmh', precipitation: 'mm', pressure: 'hpa', distance: 'km' });
                    goTo('notifications');
                  }}
                />
                <PresetBtn
                  label={t.has('onboarding.units.imperial') ? t('onboarding.units.imperial') : 'Imperial (°F, mph)'}
                  onClick={() => {
                    setUnits({ temperature: 'f', wind: 'mph', precipitation: 'in', pressure: 'inhg', distance: 'mi' });
                    goTo('notifications');
                  }}
                />
              </div>
              <SkipBtn onSkip={() => goTo('notifications')} />
            </StepCard>
          </StepShell>
        )}

        {step === 'notifications' && (
          <StepShell key="notifications" dir={dir} reduce={reduce}>
            <StepCard
              reduce={reduce}
              icon={<Bell aria-hidden className="h-6 w-6 text-weather" />}
              title={t.has('onboarding.notifications.title') ? t('onboarding.notifications.title') : 'Stay ahead of severe weather'}
              body={
                t.has('onboarding.notifications.body')
                  ? t('onboarding.notifications.body')
                  : 'Get a notification when thunder, snow or wind warnings affect your saved places. You can turn this off later.'
              }
            >
              <Button
                variant="weather"
                size="md"
                loading={busy}
                onClick={async () => {
                  setBusy(true);
                  const state = await readPushState();
                  if (state === 'default' || state === 'granted-no-sub') {
                    const out = await enablePush({ apiBaseUrl, placeId: 0 });
                    if (out.ok) {
                      toast.push({
                        tone: 'success',
                        title: 'Alerts enabled',
                      });
                    }
                  }
                  setBusy(false);
                  finish();
                }}
              >
                {t.has('onboarding.notifications.enable')
                  ? t('onboarding.notifications.enable')
                  : 'Enable alerts'}
              </Button>
              <SkipBtn onSkip={finish} />
            </StepCard>
          </StepShell>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * StepShell — the springy directional slide between onboarding steps.
 *
 * `custom={dir}` flows the navigation direction (set by `goTo`) into the
 * variants so forward steps enter from the right and back steps from the left,
 * each settling on the shared `springSoft`.  Reduced motion collapses this to a
 * plain cross-fade.  Splitting this out keeps the three step bodies declarative
 * and the transition config in exactly one place.
 */
function StepShell({
  dir, reduce, children,
}: { dir: 1 | -1; reduce: boolean; children: ReactNode }) {
  if (reduce) {
    return (
      <MotionDiv
        custom={dir}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
      >
        {children}
      </MotionDiv>
    );
  }
  return (
    <MotionDiv
      custom={dir}
      variants={{
        enter: (d: 1 | -1) => ({ opacity: 0, x: d * 40, scale: 0.97 }),
        center: { opacity: 1, x: 0, scale: 1 },
        exit: (d: 1 | -1) => ({ opacity: 0, x: d * -40, scale: 0.97 }),
      }}
      initial="enter"
      animate="center"
      exit="exit"
      transition={{ ...springSoft, opacity: { duration: 0.22 } }}
      className="will-change-transform"
    >
      {children}
    </MotionDiv>
  );
}

function StepCard({
  icon, title, body, reduce, children,
}: { icon: ReactNode; title: string; body: string; reduce: boolean; children: ReactNode }) {
  return (
    <Surface tier="2" radius="2xl" className="relative overflow-hidden p-6">
      {/* Weather-glow halo to differentiate this from the dashboard cards.
          A slow breathe keeps the welcome surface feeling alive (calmed when
          reduced). */}
      <MotionDiv
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-weather/25 blur-3xl"
        initial={reduce ? false : { opacity: 0.55, scale: 0.9 }}
        animate={reduce ? { opacity: 0.7 } : { opacity: [0.55, 0.8, 0.55], scale: [0.92, 1.04, 0.92] }}
        transition={reduce ? { duration: 0 } : { duration: 7, ease: 'easeInOut', repeat: Infinity }}
      />
      <div className="relative space-y-5">
        <div className="flex items-start gap-3">
          {/* Icon ring pops in with a spring so each step lands with a beat. */}
          <MotionSpan
            className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-weather/15 ring-1 ring-inset ring-weather/20"
            initial={reduce ? false : { opacity: 0, scale: 0.5, rotate: -8 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            transition={reduce ? { duration: 0 } : { ...haloSpring, delay: 0.08 }}
          >
            {icon}
          </MotionSpan>
          <MotionDiv
            className="min-w-0"
            initial={reduce ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={reduce ? { duration: 0 } : { duration: 0.34, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          >
            <h2 className="font-display text-fluid-xl font-semibold tracking-tight-x">
              {title}
            </h2>
            <p className="mt-1 text-fluid-sm text-muted-fg">{body}</p>
          </MotionDiv>
        </div>
        <MotionDiv
          className="flex flex-wrap items-center gap-3 justify-end"
          initial={reduce ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={reduce ? { duration: 0 } : { duration: 0.34, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </MotionDiv>
      </div>
    </Surface>
  );
}

function PresetBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button
      variant="secondary"
      size="md"
      onClick={onClick}
      rightIcon={<ChevronRight aria-hidden className="h-3.5 w-3.5 opacity-70" />}
    >
      {label}
    </Button>
  );
}

function SkipBtn({ onSkip }: { onSkip: () => void }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={onSkip}
      leftIcon={<SkipForward aria-hidden className="h-3 w-3" />}
    >
      Skip
    </Button>
  );
}
