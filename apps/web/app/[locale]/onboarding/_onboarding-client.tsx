'use client';

import { Bell, ChevronRight, MapPin, Ruler, SkipForward } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { enablePush, readPushState } from '@/lib/push';
import { useUi } from '@/lib/store';

interface Props { apiBaseUrl: string; locale: string }

type Step = 'geo' | 'units' | 'notifications';

export function OnboardingClient({ apiBaseUrl, locale }: Props) {
  const t = useTranslations();
  const router = useRouter();
  const setGeo = useUi((s) => s.setGeo);
  const setUnits = useUi((s) => s.setUnits);

  const [step, setStep] = useState<Step>('geo');
  const [busy, setBusy] = useState(false);

  const finish = () => router.replace(`/${locale}`);

  return (
    <div className="space-y-6">
      <Stepper step={step} />

      {step === 'geo' ? (
        <Card
          icon={<MapPin aria-hidden className="h-6 w-6 text-primary" />}
          title={t.has('onboarding.geo.title') ? t('onboarding.geo.title') : 'Where are you?'}
          body={
            t.has('onboarding.geo.body')
              ? t('onboarding.geo.body')
              : 'Share your location once for instant forecasts. We never sell location data and you can disable it anytime in Settings.'
          }
        >
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              if (typeof navigator === 'undefined' || !navigator.geolocation) {
                setStep('units');
                return;
              }
              setBusy(true);
              navigator.geolocation.getCurrentPosition(
                (pos) => {
                  setGeo(pos.coords.latitude, pos.coords.longitude);
                  setBusy(false);
                  setStep('units');
                },
                () => { setBusy(false); setStep('units'); },
                { enableHighAccuracy: false, timeout: 8000, maximumAge: 5 * 60_000 },
              );
            }}
            className="rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-fg hover:opacity-90 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          >
            {busy
              ? t.has('onboarding.geo.requesting') ? t('onboarding.geo.requesting') : 'Requesting…'
              : t.has('onboarding.geo.allow') ? t('onboarding.geo.allow') : 'Allow location'}
          </button>
          <SkipBtn onSkip={() => setStep('units')} />
        </Card>
      ) : null}

      {step === 'units' ? (
        <Card
          icon={<Ruler aria-hidden className="h-6 w-6 text-primary" />}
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
        </Card>
      ) : null}

      {step === 'notifications' ? (
        <Card
          icon={<Bell aria-hidden className="h-6 w-6 text-primary" />}
          title={t.has('onboarding.notifications.title') ? t('onboarding.notifications.title') : 'Stay ahead of severe weather'}
          body={
            t.has('onboarding.notifications.body')
              ? t('onboarding.notifications.body')
              : 'Get a notification when thunder, snow or wind warnings affect your saved places. You can turn this off later.'
          }
        >
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const state = await readPushState();
              if (state === 'default' || state === 'granted-no-sub') {
                await enablePush({ apiBaseUrl, placeId: 0 });
              }
              setBusy(false);
              finish();
            }}
            className="rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-fg hover:opacity-90 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          >
            {busy
              ? t.has('onboarding.notifications.subscribing') ? t('onboarding.notifications.subscribing') : 'Setting up…'
              : t.has('onboarding.notifications.enable') ? t('onboarding.notifications.enable') : 'Enable alerts'}
          </button>
          <SkipBtn onSkip={finish} />
        </Card>
      ) : null}
    </div>
  );
}

function Stepper({ step }: { step: Step }) {
  const order: Step[] = ['geo', 'units', 'notifications'];
  return (
    <ol className="flex items-center justify-center gap-2" aria-label="Onboarding steps">
      {order.map((s) => (
        <li
          key={s}
          className={`h-1.5 w-10 rounded-full ${order.indexOf(s) <= order.indexOf(step) ? 'bg-primary' : 'bg-white/15'}`}
          aria-current={s === step ? 'step' : undefined}
        />
      ))}
    </ol>
  );
}

function Card({
  icon, title, body, children,
}: { icon: React.ReactNode; title: string; body: string; children: React.ReactNode }) {
  return (
    <article className="rounded-3xl border border-white/10 bg-card/60 p-6 space-y-4">
      <div className="flex items-start gap-3">
        {icon}
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-sm opacity-80 mt-1">{body}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 justify-end">{children}</div>
    </article>
  );
}

function PresetBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      {label} <ChevronRight aria-hidden className="h-3 w-3 opacity-60" />
    </button>
  );
}

function SkipBtn({ onSkip }: { onSkip: () => void }) {
  return (
    <button
      type="button"
      onClick={onSkip}
      className="inline-flex items-center gap-1 rounded-full px-4 py-2 text-xs opacity-60 hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <SkipForward aria-hidden className="h-3 w-3" /> Skip
    </button>
  );
}
