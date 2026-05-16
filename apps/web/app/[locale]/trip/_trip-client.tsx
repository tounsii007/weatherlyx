'use client';

import { Plus, Trash2, AlertTriangle, CloudRain, Wind, Snowflake } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

interface Leg {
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

const RISK_COLORS: Record<TripRiskScore['riskBand'], string> = {
  low:      'bg-success/20 text-success border-success/40',
  moderate: 'bg-warning/20 text-warning border-warning/40',
  high:     'bg-danger/20  text-danger  border-danger/40',
  extreme:  'bg-danger/40  text-white   border-danger',
};

function emptyLeg(): Leg {
  return {
    name: '',
    departAt: new Date(Date.now() + 60 * 60_000).toISOString().slice(0, 16),
    fromLat: '',
    fromLon: '',
    toLat: '',
    toLon: '',
    durationMinutes: '180',
  };
}

export function TripPlannerClient({ apiBaseUrl }: { apiBaseUrl: string }) {
  const t = useTranslations();
  const [legs, setLegs] = useState<Leg[]>([emptyLeg()]);
  const [scores, setScores] = useState<TripRiskScore[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const update = (i: number, patch: Partial<Leg>) =>
    setLegs((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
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
      if (res.status === 401) {
        setError(t.has('trip.errorAuth') ? t('trip.errorAuth') : 'Sign in to use the trip planner.');
        return;
      }
      if (res.status === 402) {
        setError(t.has('trip.errorPremium') ? t('trip.errorPremium') : 'Upgrade to premium to plan trips.');
        return;
      }
      if (!res.ok) {
        setError(`${res.status} ${res.statusText}`);
        return;
      }
      const data = (await res.json()) as { legs: TripRiskScore[] };
      setScores(data.legs);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={onSubmit} className="space-y-4">
        <ol className="space-y-3">
          {legs.map((l, i) => (
            <li key={i} className="rounded-2xl border border-white/10 bg-card/40 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs uppercase tracking-wide opacity-60">
                  {t.has('trip.legN') ? t('trip.legN', { n: i + 1 }) : `Leg ${i + 1}`}
                </span>
                {legs.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => setLegs((prev) => prev.filter((_, idx) => idx !== i))}
                    aria-label={t.has('trip.removeLeg') ? t('trip.removeLeg') : 'Remove leg'}
                    className="rounded-full p-1 opacity-60 hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                ) : null}
              </div>
              <Field label={t.has('trip.legName') ? t('trip.legName') : 'Name'}>
                <input
                  value={l.name}
                  onChange={(e) => update(i, { name: e.target.value })}
                  placeholder="Berlin → Munich"
                  className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t.has('trip.fromLat') ? t('trip.fromLat') : 'From lat'}>
                  <NumberInput value={l.fromLat} onChange={(v) => update(i, { fromLat: v })} step="any" />
                </Field>
                <Field label={t.has('trip.fromLon') ? t('trip.fromLon') : 'From lon'}>
                  <NumberInput value={l.fromLon} onChange={(v) => update(i, { fromLon: v })} step="any" />
                </Field>
                <Field label={t.has('trip.toLat') ? t('trip.toLat') : 'To lat'}>
                  <NumberInput value={l.toLat} onChange={(v) => update(i, { toLat: v })} step="any" />
                </Field>
                <Field label={t.has('trip.toLon') ? t('trip.toLon') : 'To lon'}>
                  <NumberInput value={l.toLon} onChange={(v) => update(i, { toLon: v })} step="any" />
                </Field>
                <Field label={t.has('trip.departAt') ? t('trip.departAt') : 'Depart at'}>
                  <input
                    type="datetime-local"
                    value={l.departAt}
                    onChange={(e) => update(i, { departAt: e.target.value })}
                    className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  />
                </Field>
                <Field label={t.has('trip.duration') ? t('trip.duration') : 'Duration (min)'}>
                  <NumberInput value={l.durationMinutes} onChange={(v) => update(i, { durationMinutes: v })} />
                </Field>
              </div>
            </li>
          ))}
        </ol>

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setLegs((prev) => [...prev, emptyLeg()])}
            className="inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-sm hover:bg-white/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Plus className="h-4 w-4" aria-hidden /> {t.has('trip.addLeg') ? t('trip.addLeg') : 'Add leg'}
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-fg hover:opacity-90 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          >
            {busy
              ? t.has('trip.scoring') ? t('trip.scoring') : 'Scoring…'
              : t.has('trip.score') ? t('trip.score') : 'Score risk'}
          </button>
        </div>
      </form>

      {error ? (
        <div role="alert" className="rounded-2xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      {scores ? (
        <section className="space-y-3" aria-label={t.has('trip.results') ? t('trip.results') : 'Results'}>
          {scores.map((s, i) => (
            <article key={i} className={`rounded-2xl border p-4 ${RISK_COLORS[s.riskBand]}`}>
              <header className="flex items-center justify-between mb-2">
                <h2 className="font-medium">{s.name}</h2>
                <span className="text-xs uppercase tracking-wide opacity-80">
                  {t.has(`trip.band.${s.riskBand}`) ? t(`trip.band.${s.riskBand}`) : s.riskBand} · {s.riskScore}/100
                </span>
              </header>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                <span className="opacity-70">{t.has('trip.midpoint') ? t('trip.midpoint') : 'Midpoint'}</span>
                <span>{Math.round(s.midpointWeather.temperature)}°  ·  {s.midpointWeather.condition}</span>
                <span className="opacity-70">{t.has('trip.departAt') ? t('trip.departAt') : 'Depart'}</span>
                <span>{new Date(s.departAt).toLocaleString()}</span>
                <span className="opacity-70">{t.has('trip.arriveAt') ? t('trip.arriveAt') : 'Arrive'}</span>
                <span>{new Date(s.arriveAt).toLocaleString()}</span>
              </div>
              {s.reasons.length > 0 ? (
                <ul className="mt-3 flex flex-wrap gap-2 text-xs">
                  {s.reasons.map((r) => (
                    <li key={r} className="inline-flex items-center gap-1 rounded-full border border-current/20 bg-current/5 px-2 py-0.5">
                      <ReasonIcon reason={r} /> {r}
                    </li>
                  ))}
                </ul>
              ) : null}
            </article>
          ))}
        </section>
      ) : null}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs space-y-1">
      <span className="opacity-70">{label}</span>
      {children}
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
      className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
