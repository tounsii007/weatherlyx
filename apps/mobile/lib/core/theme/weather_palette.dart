import 'package:flutter/material.dart';

/// Maps a canonical weather condition code (the same string-enum used by
/// the web in `packages/shared/src/types/weather.ts`) to a paired
/// `accent` + `glow` colour.  Used to retint MetricCards, buttons,
/// HeroWeather halos, and the AnimatedWeatherBackground.
///
/// Matches `packages/ui/src/components/useWeatherTheme.ts` so dark/light
/// transitions look identical across platforms.
class WeatherPalette {
  WeatherPalette._();

  static const _palettes = <String, _P>{
    'clear-day':            _P(accent: Color(0xFFFBBF24), glow: Color(0xFFFCD34D)),
    'clear-night':          _P(accent: Color(0xFF818CF8), glow: Color(0xFF6366F1)),
    'partly-cloudy-day':    _P(accent: Color(0xFF38BDF8), glow: Color(0xFF0EA5E9)),
    'partly-cloudy-night':  _P(accent: Color(0xFF6366F1), glow: Color(0xFF818CF8)),
    'cloudy':               _P(accent: Color(0xFF94A3B8), glow: Color(0xFFCBD5E1)),
    'overcast':             _P(accent: Color(0xFF64748B), glow: Color(0xFF94A3B8)),
    'fog':                  _P(accent: Color(0xFFB8C2CC), glow: Color(0xFFCBD5E1)),
    'drizzle':              _P(accent: Color(0xFF38BDF8), glow: Color(0xFF7DD3FC)),
    'rain':                 _P(accent: Color(0xFF3B82F6), glow: Color(0xFF60A5FA)),
    'heavy-rain':           _P(accent: Color(0xFF2563EB), glow: Color(0xFF3B82F6)),
    'showers':              _P(accent: Color(0xFF22D3EE), glow: Color(0xFF67E8F9)),
    'sleet':                _P(accent: Color(0xFFC5D5E0), glow: Color(0xFFE2E8F0)),
    'snow':                 _P(accent: Color(0xFFE0F2FE), glow: Color(0xFFBAE6FD)),
    'heavy-snow':           _P(accent: Color(0xFFBAE6FD), glow: Color(0xFFE0F2FE)),
    'thunderstorm':         _P(accent: Color(0xFFA78BFA), glow: Color(0xFF8B5CF6)),
    'thunderstorm-rain':    _P(accent: Color(0xFF8B5CF6), glow: Color(0xFFA78BFA)),
    'hail':                 _P(accent: Color(0xFFC5D5E0), glow: Color(0xFFE2E8F0)),
    'tornado':              _P(accent: Color(0xFF9333EA), glow: Color(0xFFA855F7)),
    'hurricane':            _P(accent: Color(0xFF9333EA), glow: Color(0xFFA855F7)),
    'wind':                 _P(accent: Color(0xFF5EEAD4), glow: Color(0xFF99F6E4)),
    'dust':                 _P(accent: Color(0xFFC9B89B), glow: Color(0xFFD6C3A8)),
    'haze':                 _P(accent: Color(0xFFB8C2CC), glow: Color(0xFFCBD5E1)),
    'unknown':              _P(accent: Color(0xFF94A3B8), glow: Color(0xFFCBD5E1)),
  };

  /// Returns the accent for a condition, falling back to `cloudy` for
  /// unknown codes so callers never receive null.
  static Color accent(String code) =>
      (_palettes[code] ?? _palettes['cloudy']!).accent;

  /// Returns the glow colour — used for halos and drop shadows.  Always
  /// lighter than `accent` so blur'd shapes read on a dark surface.
  static Color glow(String code) =>
      (_palettes[code] ?? _palettes['cloudy']!).glow;

  /// `(accent, glow)` pair for callers that need both, avoiding a double
  /// map lookup.  Falls back to `cloudy`.
  static ({Color accent, Color glow}) pair(String code) {
    final p = _palettes[code] ?? _palettes['cloudy']!;
    return (accent: p.accent, glow: p.glow);
  }
}

class _P {
  const _P({required this.accent, required this.glow});
  final Color accent;
  final Color glow;
}
