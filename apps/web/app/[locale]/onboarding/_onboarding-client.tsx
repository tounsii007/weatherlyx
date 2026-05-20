'use client';

import {
  Button, MotionDiv, Stepper, Surface, useToast,
} from '@weatherlyx/ui';
import { AnimatePresence } from 'framer-motion';
import { Bell, ChevronRight, MapPin, Ruler, SkipForward } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import { enablePush, readPushState } from '@/lib/push';
import { useUi } from '@/lib/store';

interface Props { apiBaseUrl: string; locale: string }
type StepKey = 'geo' | 'units' | 'notifications';
const STEPS: StepKey[] = ['geo', 'units', 'notifications'];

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
  const [busy, setBusy] = useState(false);
  const stepIndex = STEPS.indexOf(step);

  const finish = () => router.replace(`/${locale}`);

  return (
    <div className="space-y-8">
      <Stepper count={STEPS.length} current={stepIndex} ariaLabel="Onboarding steps" />

      <AnimatePresence mode="wait">
        {step === 'geo' && (
          <MotionDiv
            key="geo"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          >
            <StepCard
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
                    setStep('units');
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
                      setStep('units');
                    },
                    () => { setBusy(false); setStep('units'); },
                    { enableHighAccuracy: false, timeout: 8000, maximumAge: 5 * 60_000 },
                  );
                }}
              >
                {t.has('onboarding.geo.allow') ? t('onboarding.geo.allow') : 'Allow location'}
              </Button>
              <SkipBtn onSkip={() => setStep('units')} />
            </StepCard>
          </MotionDiv>
        )}

        {step === 'units' && (
          <MotionDiv
            key="units"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          >
            <StepCard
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
                    setStep('notifications');
                  }}
                />
                <PresetBtn
                  label={t.has('onboarding.units.imperial') ? t('onboarding.units.imperial') : 'Imperial (°F, mph)'}
                  onClick={() => {
                    setUnits({ temperature: 'f', wind: 'mph', precipitation: 'in', pressure: 'inhg', distance: 'mi' });
                    setStep('notifications');
                  }}
                />
              </div>
              <SkipBtn onSkip={() => setStep('notifications')} />
            </StepCard>
          </MotionDiv>
        )}

        {step === 'notifications' && (
          <MotionDiv
            key="notifications"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          >
            <StepCard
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
          </MotionDiv>
        )}
      </AnimatePresence>
    </div>
  );
}

function StepCard({
  icon, title, body, children,
}: { icon: ReactNode; title: string; body: string; children: ReactNode }) {
  return (
    <Surface tier="2" radius="2xl" className="relative overflow-hidden p-6">
      {/* Weather-glow halo to differentiate this from the dashboard cards */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-weather/25 blur-3xl"
      />
      <div className="relative space-y-5">
        <div className="flex items-start gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-weather/15">
            {icon}
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-fluid-xl font-semibold tracking-tight-x">
              {title}
            </h2>
            <p className="mt-1 text-fluid-sm text-muted-fg">{body}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 justify-end">
          {children}
        </div>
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
