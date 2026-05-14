import type { Units } from '../types/units.js';

const round = (n: number, digits = 1) => {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
};

// --- temperature ---
export const cToF = (c: number) => c * 1.8 + 32;
export const fToC = (f: number) => (f - 32) / 1.8;

// --- wind ---
const KMH_PER_MS = 3.6;
const KMH_PER_MPH = 1.609344;
const KMH_PER_KN = 1.852;
export const msToKmh = (ms: number) => ms * KMH_PER_MS;
export const kmhToMph = (kmh: number) => kmh / KMH_PER_MPH;
export const kmhToKn = (kmh: number) => kmh / KMH_PER_KN;
export const kmhToBft = (kmh: number): number => {
  const v = kmh / 3.6; // m/s
  if (v < 0.3) return 0;
  if (v < 1.6) return 1;
  if (v < 3.4) return 2;
  if (v < 5.5) return 3;
  if (v < 8.0) return 4;
  if (v < 10.8) return 5;
  if (v < 13.9) return 6;
  if (v < 17.2) return 7;
  if (v < 20.8) return 8;
  if (v < 24.5) return 9;
  if (v < 28.5) return 10;
  if (v < 32.7) return 11;
  return 12;
};

// --- precipitation ---
export const mmToIn = (mm: number) => mm / 25.4;

// --- pressure ---
export const hpaToInhg = (hpa: number) => hpa * 0.02953;
export const hpaToMmhg = (hpa: number) => hpa * 0.7500616827;

// --- distance ---
export const kmToMi = (km: number) => km / 1.609344;

// Public formatters — input is always SI/metric (°C, km/h, mm, hPa, km)
export function fmtTemp(c: number, units: Units, locale = 'en') {
  const v = units.temperature === 'f' ? cToF(c) : c;
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(round(v, 0)) +
    (units.temperature === 'f' ? '°F' : '°C');
}

export function fmtWind(kmh: number, units: Units, locale = 'en') {
  let v = kmh;
  let suffix = ' km/h';
  switch (units.wind) {
    case 'ms':  v = kmh / KMH_PER_MS; suffix = ' m/s'; break;
    case 'mph': v = kmhToMph(kmh);    suffix = ' mph'; break;
    case 'kn':  v = kmhToKn(kmh);     suffix = ' kn';  break;
    case 'bft': return `${kmhToBft(kmh)} Bft`;
    case 'kmh':
    default:    suffix = ' km/h';
  }
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(round(v, 0)) + suffix;
}

export function fmtPrecip(mm: number, units: Units, locale = 'en') {
  if (units.precipitation === 'in') {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(mmToIn(mm)) + ' in';
  }
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(mm) + ' mm';
}

export function fmtPressure(hpa: number, units: Units, locale = 'en') {
  switch (units.pressure) {
    case 'inhg': return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(hpaToInhg(hpa)) + ' inHg';
    case 'mmhg': return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(hpaToMmhg(hpa)) + ' mmHg';
    case 'hpa':
    default:     return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(hpa) + ' hPa';
  }
}

export function fmtDistance(km: number, units: Units, locale = 'en') {
  if (units.distance === 'mi') {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(kmToMi(km)) + ' mi';
  }
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(km) + ' km';
}

export function degreesToCardinal(deg: number): string {
  const dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
  return dirs[Math.round(((deg % 360) / 22.5)) % 16] ?? 'N';
}
