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

  // Exact mirror of the web's `useWeatherTheme.ts` PALETTES, resolved through
  // `paletteFromCanonical` for the codes that share a tonal sibling
  // (heavy-rain→rain, tornado→thunderstorm, …).  Each pair is the precise
  // HSL→RGB conversion of the web triplet, so dark/light retints look
  // identical across platforms.  HSL triplets noted inline for spot-checking.
  static const _palettes = <String, _P>{
    // clear-day        38 95% 62% / 40 100% 68% — golden sun
    'clear-day':            _P(accent: Color(0xFFFAB742), glow: Color(0xFFFFC95C)),
    // clear-night     230 60% 70% / 240 80% 65% — indigo moonlight
    'clear-night':          _P(accent: Color(0xFF8594E0), glow: Color(0xFF5E5EED)),
    // partly-cloudy-day  199 89% 65% / 200 100% 70% — sky blue
    'partly-cloudy-day':    _P(accent: Color(0xFF56C3F5), glow: Color(0xFF66CCFF)),
    // partly-cloudy-night 220 50% 65% / 230 60% 60%
    'partly-cloudy-night':  _P(accent: Color(0xFF7997D2), glow: Color(0xFF5C70D6)),
    // cloudy          210 14% 70% / 210 20% 65% — slate
    'cloudy':               _P(accent: Color(0xFFA8B3BD), glow: Color(0xFF94A6B8)),
    // overcast → cloudy
    'overcast':             _P(accent: Color(0xFFA8B3BD), glow: Color(0xFF94A6B8)),
    // fog             210 8% 75% / 210 10% 70%
    'fog':                  _P(accent: Color(0xFFBABFC4), glow: Color(0xFFABB3BA)),
    // drizzle → showers  195 75% 58% / 200 85% 55%
    'drizzle':              _P(accent: Color(0xFF44BCE4), glow: Color(0xFF2BADEE)),
    // rain            210 80% 60% / 215 90% 55% — deep blue
    'rain':                 _P(accent: Color(0xFF4799EB), glow: Color(0xFF257BF4)),
    // heavy-rain → rain
    'heavy-rain':           _P(accent: Color(0xFF4799EB), glow: Color(0xFF257BF4)),
    // showers         195 75% 58% / 200 85% 55%
    'showers':              _P(accent: Color(0xFF44BCE4), glow: Color(0xFF2BADEE)),
    // sleet           200 30% 75% / 205 40% 72%
    'sleet':                _P(accent: Color(0xFFACC6D2), glow: Color(0xFF9BBCD4)),
    // snow            195 25% 88% / 200 40% 90% — ice white
    'snow':                 _P(accent: Color(0xFFD9E4E8), glow: Color(0xFFDBE9F0)),
    // heavy-snow → snow
    'heavy-snow':           _P(accent: Color(0xFFD9E4E8), glow: Color(0xFFDBE9F0)),
    // thunderstorm    265 70% 65% / 270 85% 58% — electric violet
    'thunderstorm':         _P(accent: Color(0xFF9B67E4), glow: Color(0xFF9439EF)),
    // thunderstorm-rain → thunderstorm
    'thunderstorm-rain':    _P(accent: Color(0xFF9B67E4), glow: Color(0xFF9439EF)),
    // hail → sleet
    'hail':                 _P(accent: Color(0xFFACC6D2), glow: Color(0xFF9BBCD4)),
    // tornado → thunderstorm
    'tornado':              _P(accent: Color(0xFF9B67E4), glow: Color(0xFF9439EF)),
    // hurricane → thunderstorm
    'hurricane':            _P(accent: Color(0xFF9B67E4), glow: Color(0xFF9439EF)),
    // wind → windy     180 45% 60% / 180 60% 58%
    'wind':                 _P(accent: Color(0xFF6BC7C7), glow: Color(0xFF54D4D4)),
    // dust → fog
    'dust':                 _P(accent: Color(0xFFBABFC4), glow: Color(0xFFABB3BA)),
    // haze → fog
    'haze':                 _P(accent: Color(0xFFBABFC4), glow: Color(0xFFABB3BA)),
    // unknown → cloudy
    'unknown':              _P(accent: Color(0xFFA8B3BD), glow: Color(0xFF94A6B8)),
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
