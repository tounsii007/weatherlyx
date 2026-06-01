import 'package:flutter/foundation.dart';
import 'package:intl/intl.dart';

/// Client-side unit preferences + display formatters.
///
/// The backend ALWAYS returns metric (°C, km/h, mm, hPa, km); clients format
/// for display. This is the Dart counterpart of
/// `packages/shared/src/utils/units.ts` — the conversion constants and the
/// formatter output (rounding, suffixes) are kept in lockstep with that file so
/// web and mobile read identically.
///
/// Inputs to every `fmt*` function are SI/metric, exactly as the API delivers.

/// Temperature display unit.
enum TempUnit {
  c('c'),
  f('f');

  const TempUnit(this.id);
  final String id;

  static TempUnit fromId(String? id) =>
      TempUnit.values.firstWhere((u) => u.id == id, orElse: () => TempUnit.c);
}

/// Wind speed display unit. (km/h, m/s, mph — the three the mobile picker
/// exposes; the shared TS type also has kn/bft which we don't surface here.)
enum WindUnit {
  kmh('kmh'),
  mph('mph'),
  ms('ms');

  const WindUnit(this.id);
  final String id;

  static WindUnit fromId(String? id) =>
      WindUnit.values.firstWhere((u) => u.id == id, orElse: () => WindUnit.kmh);
}

/// Precipitation display unit.
enum PrecipUnit {
  mm('mm'),
  inch('in');

  const PrecipUnit(this.id);
  final String id;

  static PrecipUnit fromId(String? id) => PrecipUnit.values
      .firstWhere((u) => u.id == id, orElse: () => PrecipUnit.mm);
}

/// Pressure display unit.
enum PressureUnit {
  hpa('hpa'),
  inhg('inhg');

  const PressureUnit(this.id);
  final String id;

  static PressureUnit fromId(String? id) => PressureUnit.values
      .firstWhere((u) => u.id == id, orElse: () => PressureUnit.hpa);
}

/// Immutable bundle of the four user-facing unit preferences. Defaults to
/// metric, matching the backend's native units.
@immutable
class UnitPrefs {
  const UnitPrefs({
    this.temperature = TempUnit.c,
    this.wind = WindUnit.kmh,
    this.precipitation = PrecipUnit.mm,
    this.pressure = PressureUnit.hpa,
  });

  final TempUnit temperature;
  final WindUnit wind;
  final PrecipUnit precipitation;
  final PressureUnit pressure;

  /// All-metric default (°C, km/h, mm, hPa).
  static const metric = UnitPrefs();

  /// All-imperial preset (°F, mph, in, inHg) — used by the Imperial quick-set.
  static const imperial = UnitPrefs(
    temperature: TempUnit.f,
    wind: WindUnit.mph,
    precipitation: PrecipUnit.inch,
    pressure: PressureUnit.inhg,
  );

  /// True when every field matches the metric default.
  bool get isMetric => this == metric;

  /// True when every field matches the imperial preset.
  bool get isImperial => this == imperial;

  UnitPrefs copyWith({
    TempUnit? temperature,
    WindUnit? wind,
    PrecipUnit? precipitation,
    PressureUnit? pressure,
  }) =>
      UnitPrefs(
        temperature: temperature ?? this.temperature,
        wind: wind ?? this.wind,
        precipitation: precipitation ?? this.precipitation,
        pressure: pressure ?? this.pressure,
      );

  @override
  bool operator ==(Object other) =>
      other is UnitPrefs &&
      other.temperature == temperature &&
      other.wind == wind &&
      other.precipitation == precipitation &&
      other.pressure == pressure;

  @override
  int get hashCode => Object.hash(temperature, wind, precipitation, pressure);
}

// --- conversion constants (mirror units.ts exactly) -----------------------
const double _kmhPerMs = 3.6;
const double _kmhPerMph = 1.609344;
const double _mmPerInch = 25.4;
const double _hpaToInhg = 0.02953;

double cToF(double c) => c * 1.8 + 32;
double fToC(double f) => (f - 32) / 1.8;
double msFromKmh(double kmh) => kmh / _kmhPerMs;
double kmhToMph(double kmh) => kmh / _kmhPerMph;
double mmToIn(double mm) => mm / _mmPerInch;
double hpaToInhg(double hpa) => hpa * _hpaToInhg;

double _round(double n, int digits) {
  final f = _pow10(digits);
  return (n * f).round() / f;
}

double _pow10(int e) {
  var r = 1.0;
  for (var i = 0; i < e; i++) {
    r *= 10;
  }
  return r;
}

/// Formats a metric (°C) temperature for display. Mirrors `fmtTemp` — rounds to
/// a whole degree and appends the localised degree symbol (°C / °F).
String fmtTemp(double c, UnitPrefs units, {String locale = 'en'}) {
  final isF = units.temperature == TempUnit.f;
  final v = isF ? cToF(c) : c;
  final n = NumberFormat.decimalPattern(locale)
    ..maximumFractionDigits = 0;
  return '${n.format(_round(v, 0))}${isF ? '°F' : '°C'}';
}

/// Just the numeric degree (no unit suffix), rounded — for the hero's giant
/// number where the `°` glyph is rendered separately as its own typographic
/// element. Honours the temperature unit so a °F reading shows the °F value.
int tempValue(double c, UnitPrefs units) {
  final isF = units.temperature == TempUnit.f;
  return _round(isF ? cToF(c) : c, 0).round();
}

/// The bare degree symbol for the active temperature unit ('°C' / '°F'). Used
/// where the value and unit are laid out as separate widgets (hero).
String tempUnitSymbol(UnitPrefs units) =>
    units.temperature == TempUnit.f ? '°F' : '°C';

/// Formats a metric (km/h) wind speed. Mirrors `fmtWind` — rounds to a whole
/// number, suffix per unit (km/h, m/s, mph).
String fmtWind(double kmh, UnitPrefs units, {String locale = 'en'}) {
  double v;
  String suffix;
  switch (units.wind) {
    case WindUnit.ms:
      v = msFromKmh(kmh);
      suffix = ' m/s';
    case WindUnit.mph:
      v = kmhToMph(kmh);
      suffix = ' mph';
    case WindUnit.kmh:
      v = kmh;
      suffix = ' km/h';
  }
  final n = NumberFormat.decimalPattern(locale)..maximumFractionDigits = 0;
  return '${n.format(_round(v, 0))}$suffix';
}

/// Formats metric (mm) precipitation. Mirrors `fmtPrecip` — inches show 2
/// decimals, mm shows 1.
String fmtPrecip(double mm, UnitPrefs units, {String locale = 'en'}) {
  if (units.precipitation == PrecipUnit.inch) {
    final n = NumberFormat.decimalPattern(locale)..maximumFractionDigits = 2;
    return '${n.format(mmToIn(mm))} in';
  }
  final n = NumberFormat.decimalPattern(locale)..maximumFractionDigits = 1;
  return '${n.format(mm)} mm';
}

/// Formats metric (hPa) pressure. Mirrors `fmtPressure` — inHg shows 2
/// decimals, hPa shows none.
String fmtPressure(double hpa, UnitPrefs units, {String locale = 'en'}) {
  if (units.pressure == PressureUnit.inhg) {
    final n = NumberFormat.decimalPattern(locale)..maximumFractionDigits = 2;
    return '${n.format(hpaToInhg(hpa))} inHg';
  }
  final n = NumberFormat.decimalPattern(locale)..maximumFractionDigits = 0;
  return '${n.format(hpa)} hPa';
}
