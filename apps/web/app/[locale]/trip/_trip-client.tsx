'use client';

import {
  Button, EmptyState, MotionDiv, MotionLi, MotionSpan, SectionHeader, Surface, useToast,
} from '@weatherlyx/ui';
import { AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  Plus, Trash2, AlertTriangle, CloudRain, Wind, Snowflake, MapPin,
  Compass,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Paywall } from '@/components/Paywall';

interface Leg {
  /** Stable client-only id — keys the AnimatePresence list so add/remove
   *  animates the correct card. Never sent to the API (payload is mapped). */
  id: string;
  name: string;
  departAt: string;
  fromLat: string;
  fromLon: string;
  toLat: string;
  toLon: string;
  durationMinutes: string;
}

interface TripRiskScore {
  name: string;
  departAt: string;
  arriveAt: string;
  midpointWeather: {
    temperature: number;
    precipitationMm: number | null;
    windSpeed: number | null;
    condition: string;
  };
  riskScore: number;
  riskBand: 'low' | 'moderate' | 'high' | 'extreme';
  reasons: string[];
}

/**
 * Map each risk band to a Surface-friendly tone + halo colour.  The halo
 * pulls from --weather-glow so even risk results adopt the live theme.
 */
const BAND_STYLES: Record<TripRiskScore['riskBand'], {
  pill: string;     // pill class for the score chip
  halo: string;     // tw class for the soft glow halo overlay
  ring: string;     // tw class for the leading icon ring
}> = {
  low:      { pill: 'bg-success/15 text-success border-success/30', halo: 'bg-success/30', ring: 'bg-success/15 text-success' },
  moderate: { pill: 'bg-warning/15 text-warning border-warning/30', halo: 'bg-warning/30', ring: 'bg-warning/15 text-warning' },
  high:     { pill: 'bg-danger/15 text-danger border-danger/30',    halo: 'bg-danger/30',  ring: 'bg-danger/15 text-danger' },
  extreme:  { pill: 'bg-danger/30 text-white border-danger/60',     halo: 'bg-danger/40',  ring: 'bg-danger/30 text-white' },
};

let legSeq = 0;
function nextLegId(): string {
  legSeq += 1;
  return `leg-${legSeq}`;
}

function emptyLeg(): Leg {
  return {
    id: nextLegId(),
    name: '',
    departAt: new Date(Date.now() + 60 * 60_000).toISOString().slice(0, 16),
    fromLat: '',
    fromLon: '',
    toLat: '',
    toLon: '',
    durationMinutes: '180',
  };
}

/** Aurora Deep settle — shared spring across the app's reveals. */
const springSoft = { type: 'spring', stiffness: 320, damping: 26, mass: 0.7 } as const;
/** Tight pop for the score chip / band halo landing. */
const popSpring = { type: 'spring', stiffness: 420, damping: 22, mass: 0.6 } as const;

/**
 * TripPlannerClient — premium feature: score the weather risk of a multi-leg
 * journey.  The user adds 1..N legs, hits "Score", and the backend returns a
 * risk score per leg with reason chips (thunder, sleet, gust > 50 km/h, etc.).
 *
 * UI principles:
 *   - Each leg is a Surface tier-2 card with a Compass icon in a primary halo
 *   - Inputs use the new pill-style focus ring via the global input theme
 *     plus Surface tier-1 wrappers for label clarity
 *   - Submit + Add Leg use the Button primitive
 *   - Score results render as Surface cards with band-tinted glow halos
 *   - Auth/Premium gating shown via EmptyState
 *   - Toasts surface request success / failure
 */
export function TripPlannerClient({ apiBaseUrl }: { apiBaseUrl: string }) {
  const t = useTranslations();
  const toast = useToast();
  const reduce = useReducedMotion() ?? false;
  const [legs, setLegs] = useState<Leg[]>(() => [emptyLeg()]);
  const [scores, setScores] = useState<TripRiskScore[] | null>(null);
  const [gateState, setGateState] = useState<'auth' | 'premium' | null>(null);
  const [busy, setBusy] = useState(false);

  const update = (i: number, patch: Partial<Leg>) =>
    setLegs((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setGateState(null);
    setScores(null);
    try {
      const payload = {
        legs: legs.map((l) => ({
          name: l.name || `${l.fromLat},${l.fromLon} → ${l.toLat},${l.toLon}`,
          departAt: new Date(l.departAt).toISOString(),
          from: { lat: Number(l.fromLat), lon: Number(l.fromLon) },
          to:   { lat: Number(l.toLat),   lon: Number(l.toLon) },
          durationMinutes: Math.max(1, Math.min(48 * 60, Number(l.durationMinutes) || 60)),
        })),
      };
      const res = await fetch(`${apiBaseUrl}/v1/premium/trip`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) { setGateState('auth'); return; }
      if (res.status === 402) { setGateState('premium'); return; }
      if (!res.ok) {
        toast.push({ tone: 'danger', title: 'Request failed', description: `${res.status} ${res.statusText}` });
        return;
      }
      const data = (await res.json()) as { legs: TripRiskScore[] };
      setScores(data.legs);
      toast.push({
        tone: 'success',
        title: 'Risk scored',
        description: `${data.legs.length} ${data.legs.length === 1 ? 'leg' : 'legs'} analysed.`,
      });
    } catch (err) {
      toast.push({ tone: 'danger', title: 'Request failed', description: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  // Premium gate (HTTP 402 from the API when PREMIUM_ENFORCED is on) → show the
  // full paywall with an Upgrade CTA rather than a generic error, then let the
  // user step back to their route.
  if (gateState === 'premium') {
    return (
      <div className="space-y-4">
        <Paywall />
        <Button variant="ghost" onClick={() => setGateState(null)}>
          {t.has('common.cancel') ? t('common.cancel') : 'Go back'}
        </Button>
      </div>
    );
  }

  if (gateState === 'auth') {
    return (
      <EmptyState
        icon={<AlertTriangle className="h-7 w-7" strokeWidth={1.5} aria-hidden />}
        tone="warning"
        title={t.has('trip.errorAuth') ? t('trip.errorAuth') : 'Sign in to use the trip planner.'}
        description="Your route stays on this device until you save it."
        action={
          <Button variant="weather" onClick={() => setGateState(null)}>
            Go back
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-8">
      <form onSubmit={onSubmit} className="space-y-4">
        <SectionHeader
          eyebrow={`${legs.length} ${legs.length === 1 ? 'leg' : 'legs'}`}
          title="Plan your route"
        />
        <ol className="space-y-3">
          <AnimatePresence initial={false} mode="popLayout">
          {legs.map((l, i) => (
            <MotionDiv
              key={l.id}
              layout={reduce ? false : 'position'}
              initial={reduce ? false : { opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              // popLayout pulls the removed card out of flow so survivors glide
              // up via `layout`; the exiting card itself just fades + lifts away.
              exit={reduce
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.94, y: -6, transition: { duration: 0.24, ease: [0.3, 0, 0.8, 0.15] } }}
              transition={reduce ? { duration: 0.2 } : springSoft}
              className="will-change-transform"
            >
              <Surface tier="2" radius="2xl" className="relative overflow-hidden p-5">
                <div
                  aria-hidden
                  className="pointer-events-none absolute -right-12 -top-12 h-24 w-24 rounded-full bg-weather/20 blur-3xl"
                />
                <div className="relative">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="grid h-9 w-9 place-items-center rounded-full bg-weather/15 text-weather">
                        <Compass className="h-4 w-4" aria-hidden />
                      </span>
                      <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-fg">
                        {t.has('trip.legN') ? t('trip.legN', { n: i + 1 }) : `Leg ${i + 1}`}
                      </span>
                    </div>
                    {legs.length > 1 && (
                      <Button
                        variant="ghost"
                        size="icon"
                        type="button"
                        onClick={() =>
                          setLegs((prev) => prev.filter((_, idx) => idx !== i))
                        }
                        aria-label={t.has('trip.removeLeg') ? t('trip.removeLeg') : 'Remove leg'}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </Button>
                    )}
                  </div>
                  <Field label={t.has('trip.legName') ? t('trip.legName') : 'Name'}>
                    <input
                      value={l.name}
                      onChange={(e) => update(i, { name: e.target.value })}
                      placeholder="Berlin → Munich"
                    />
                  </Field>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <Field label={t.has('trip.fromLat') ? t('trip.fromLat') : 'From lat'} icon={<MapPin />}>
                      <NumberInput value={l.fromLat} onChange={(v) => update(i, { fromLat: v })} step="any" />
                    </Field>
                    <Field label={t.has('trip.fromLon') ? t('trip.fromLon') : 'From lon'} icon={<MapPin />}>
                      <NumberInput value={l.fromLon} onChange={(v) => update(i, { fromLon: v })} step="any" />
                    </Field>
                    <Field label={t.has('trip.toLat') ? t('trip.toLat') : 'To lat'} icon={<MapPin />}>
                      <NumberInput value={l.toLat} onChange={(v) => update(i, { toLat: v })} step="any" />
                    </Field>
                    <Field label={t.has('trip.toLon') ? t('trip.toLon') : 'To lon'} icon={<MapPin />}>
                      <NumberInput value={l.toLon} onChange={(v) => update(i, { toLon: v })} step="any" />
                    </Field>
                    <Field label={t.has('trip.departAt') ? t('trip.departAt') : 'Depart at'}>
                      <input
                        type="datetime-local"
                        value={l.departAt}
                        onChange={(e) => update(i, { departAt: e.target.value })}
                      />
                    </Field>
                    <Field label={t.has('trip.duration') ? t('trip.duration') : 'Duration (min)'}>
                      <NumberInput value={l.durationMinutes} onChange={(v) => update(i, { durationMinutes: v })} />
                    </Field>
                  </div>
                </div>
              </Surface>
            </MotionDiv>
          ))}
          </AnimatePresence>
        </ol>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            variant="secondary"
            type="button"
            leftIcon={<Plus className="h-4 w-4" aria-hidden />}
            onClick={() => setLegs((prev) => [...prev, emptyLeg()])}
          >
            {t.has('trip.addLeg') ? t('trip.addLeg') : 'Add leg'}
          </Button>
          <Button variant="weather" type="submit" loading={busy}>
            {busy
              ? t.has('trip.scoring') ? t('trip.scoring') : 'Scoring…'
              : t.has('trip.score') ? t('trip.score') : 'Score risk'}
          </Button>
        </div>
      </form>

      {scores && (
        <section className="space-y-3" aria-label={t.has('trip.results') ? t('trip.results') : 'Results'}>
          <SectionHeader
            eyebrow="Results"
            title={`${scores.length} ${scores.length === 1 ? 'leg' : 'legs'} scored`}
          />
          {scores.map((s, i) => {
            const style = BAND_STYLES[s.riskBand];
            // Each card lands in sequence; its inner pill/chips chain off that.
            const base = reduce ? 0 : 0.06 * i;
            return (
              <MotionDiv
                key={i}
                initial={reduce ? false : { opacity: 0, y: 12, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={reduce ? { duration: 0.2 } : { ...springSoft, delay: base }}
                className="will-change-transform"
              >
                <Surface tier="2" radius="2xl" className="relative overflow-hidden p-5">
                  {/* Band-tinted halo reveals with a one-shot pulse — higher
                      bands flash a touch brighter so risk reads at a glance. */}
                  <MotionDiv
                    aria-hidden
                    className={`pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full ${style.halo} blur-3xl`}
                    initial={reduce ? false : { opacity: 0, scale: 0.6 }}
                    animate={reduce
                      ? { opacity: 0.85 }
                      : { opacity: [0, 1, 0.78], scale: [0.6, 1.12, 1] }}
                    transition={reduce ? { duration: 0 } : { duration: 0.9, delay: base + 0.08, ease: [0.22, 1, 0.36, 1] }}
                  />
                  <div className="relative">
                    <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${style.ring}`}>
                          <Compass className="h-4 w-4" aria-hidden />
                        </span>
                        <h3 className="font-display text-fluid-base font-semibold truncate">{s.name}</h3>
                      </div>
                      {/* Score chip pops in just after the card settles. */}
                      <MotionSpan
                        className={`shrink-0 rounded-pill border px-3 py-1 text-fluid-xs font-semibold tabular-nums ${style.pill}`}
                        initial={reduce ? false : { opacity: 0, scale: 0.7 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={reduce ? { duration: 0.2 } : { ...popSpring, delay: base + 0.14 }}
                      >
                        {t.has(`trip.band.${s.riskBand}`) ? t(`trip.band.${s.riskBand}`) : s.riskBand}
                        {' · '}
                        {s.riskScore}/100
                      </MotionSpan>
                    </header>
                    <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-fluid-sm">
                      <span className="text-muted-fg">{t.has('trip.midpoint') ? t('trip.midpoint') : 'Midpoint'}</span>
                      <span className="tabular-nums">
                        {Math.round(s.midpointWeather.temperature)}° · {s.midpointWeather.condition}
                      </span>
                      <span className="text-muted-fg">{t.has('trip.departAt') ? t('trip.departAt') : 'Depart'}</span>
                      <span className="tabular-nums">{new Date(s.departAt).toLocaleString()}</span>
                      <span className="text-muted-fg">{t.has('trip.arriveAt') ? t('trip.arriveAt') : 'Arrive'}</span>
                      <span className="tabular-nums">{new Date(s.arriveAt).toLocaleString()}</span>
                    </div>
                    {s.reasons.length > 0 && (
                      <ul className="mt-4 flex flex-wrap gap-2">
                        {s.reasons.map((r, ri) => (
                          <MotionLi
                            key={r}
                            // Reason chips cascade in after the score lands.
                            initial={reduce ? false : { opacity: 0, y: 6, scale: 0.9 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={reduce ? { duration: 0.2 } : { ...popSpring, delay: base + 0.2 + ri * 0.05 }}
                            className={`inline-flex items-center gap-1 rounded-pill border px-2 py-0.5 text-[11px] font-medium ${style.pill}`}
                          >
                            <ReasonIcon reason={r} /> {r}
                          </MotionLi>
                        ))}
                      </ul>
                    )}
                  </div>
                </Surface>
              </MotionDiv>
            );
          })}
        </section>
      )}
    </div>
  );
}

function Field({ label, icon, children }: { label: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-fg mb-1.5">
        {label}
      </span>
      <div className="relative">
        {icon && (
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-fg">
            <span className="grid h-4 w-4 place-items-center">{icon}</span>
          </span>
        )}
        <div className={`[&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-white/10 [&_input]:bg-surface-1/60 [&_input]:${icon ? 'pl-9' : 'pl-3'} [&_input]:pr-3 [&_input]:py-2 [&_input]:text-fluid-sm [&_input]:outline-none [&_input]:transition-colors [&_input]:duration-swift [&_input]:focus:border-weather/50 [&_input]:focus:shadow-glow-sm`}>
          {children}
        </div>
      </div>
    </label>
  );
}

function NumberInput({ value, onChange, step }: { value: string; onChange: (v: string) => void; step?: string }) {
  return (
    <input
      type="number"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      step={step ?? '1'}
      inputMode="decimal"
    />
  );
}

function ReasonIcon({ reason }: { reason: string }) {
  const r = reason.toLowerCase();
  if (r.includes('thunder')) return <AlertTriangle aria-hidden className="h-3 w-3" />;
  if (r.includes('wind') || r.includes('gust')) return <Wind aria-hidden className="h-3 w-3" />;
  if (r.includes('rain')) return <CloudRain aria-hidden className="h-3 w-3" />;
  if (r.includes('snow') || r.includes('sleet') || r.includes('subzero')) return <Snowflake aria-hidden className="h-3 w-3" />;
  return null;
}
