import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../core/theme/tokens.dart';
import '../core/theme/weather_palette.dart';
import '../core/units/units.dart';
import '../data/models/weather.dart';
import 'glass_card.dart';
import 'primitives/pill.dart';

/// HeroWeather — the giant headline card on the dashboard.
///
/// Layered visual depth:
///   1. Glass card shell with subtle inner gradient
///   2. Pulsing weather-glow halo behind the icon
///   3. Soft accent halo top-right
///   4. Big tabular temperature with staggered unit reveal
///   5. Condition pill with a live dot and a localised phrase
class HeroWeather extends StatelessWidget {
  const HeroWeather({
    super.key,
    required this.current,
    required this.placeName,
    required this.conditionLabel,
    required this.feelsLikeLabel,
    this.units = UnitPrefs.metric,
    this.subtitle,
    this.highC,
    this.lowC,
  });

  final CurrentWeather current;

  /// Display-unit preferences. Defaults to metric so existing call sites stay
  /// valid; the dashboard threads the user's choice through.
  final UnitPrefs units;

  final String placeName;
  final String conditionLabel;
  final String feelsLikeLabel;
  final String? subtitle;

  /// Today's forecast high / low (°C). When both are supplied the hero shows a
  /// compact "↑high ↓low · Feels like X" summary line under the temperature —
  /// the Apple-Weather-style read. Optional + additive: omit for just feels.
  final double? highC;
  final double? lowC;

  @override
  Widget build(BuildContext context) {
    final palette = WeatherPalette.pair(current.condition);
    // Hero numbers honour the chosen temperature unit; the backend is always
    // °C, so convert at the display edge.
    final temp = tempValue(current.temperature, units);
    final feels = tempValue(current.feelsLike, units);
    final reduced = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    final feelsText = feelsLikeLabel.replaceFirst('{value}', '$feels°');

    final card = GlassCard(
      padding: const EdgeInsets.fromLTRB(20, 20, 20, 24),
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          // Top-right accent halo
          Positioned(
            right: -36,
            top: -36,
            child: Container(
              width: 180,
              height: 180,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: palette.glow.withValues(alpha: 0.35),
                boxShadow: [
                  BoxShadow(
                    color: palette.glow.withValues(alpha: 0.5),
                    blurRadius: 80,
                    spreadRadius: 20,
                  ),
                ],
              ),
            ).animate(onPlay: (c) => c.repeat()).fade(
                  begin: 0.35,
                  end: 0.55,
                  duration: 2400.ms,
                  curve: Curves.easeInOut,
                ),
          ),
          // Inner weather-reactive glow — a soft pool of condition light low on
          // the leading edge, behind the temperature, so the big number feels
          // lit from within rather than floating on flat glass. Distinct from
          // the top-right halo above; deliberately faint so it reads in both
          // themes. Static (no ticker) to keep the hero calm.
          Positioned(
            left: -48,
            bottom: -32,
            child: IgnorePointer(
              child: Container(
                width: 240,
                height: 240,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: RadialGradient(
                    colors: [
                      palette.glow.withValues(alpha: 0.22),
                      palette.glow.withValues(alpha: 0.0),
                    ],
                  ),
                ),
              ),
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Place chip
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.06),
                  borderRadius: BorderRadius.circular(WxTokens.radiusPill),
                  border: Border.all(
                    color: Colors.white.withValues(alpha: 0.10),
                    width: 0.6,
                  ),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      Icons.location_on_outlined,
                      size: 14,
                      color: Colors.white.withValues(alpha: 0.8),
                    ),
                    const SizedBox(width: 6),
                    Flexible(
                      child: Text(
                        placeName,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 12.5,
                          color: Colors.white.withValues(alpha: 0.85),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              if (subtitle != null) ...[
                const SizedBox(height: 6),
                Text(
                  subtitle!,
                  style: TextStyle(
                    fontSize: 12,
                    color: Colors.white.withValues(alpha: 0.55),
                  ),
                ),
              ],
              const SizedBox(height: 16),

              // Temperature + icon row. The number is the loudest thing on the
              // screen, so it's set large and confident — but wrapped in a
              // left-aligned scale-down FittedBox so a 3-digit reading on a
              // 320 dp phone shrinks to fit rather than overflowing the row.
              Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Expanded(
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      alignment: Alignment.centerLeft,
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            '$temp',
                            style: const TextStyle(
                              fontFamily: 'Manrope',
                              fontSize: 104,
                              fontWeight: FontWeight.w200,
                              height: 0.92,
                              letterSpacing: -4.5,
                              fontFeatures: [FontFeature.tabularFigures()],
                            ),
                          ).animate().fadeIn(duration: 420.ms).slideY(
                                begin: 0.08, end: 0,
                                duration: 420.ms,
                                curve: WxTokens.curveStandard,
                              ),
                          const SizedBox(width: 4),
                          Padding(
                            padding: const EdgeInsets.only(top: 20),
                            child: Text(
                              '°',
                              style: TextStyle(
                                fontFamily: 'Manrope',
                                fontSize: 44,
                                fontWeight: FontWeight.w300,
                                color: Colors.white.withValues(alpha: 0.55),
                              ),
                            ).animate(delay: 80.ms).fadeIn(duration: 380.ms).slideY(
                                  begin: 0.12,
                                  end: 0,
                                  duration: 380.ms,
                                ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  // Weather icon with halo
                  Stack(
                    alignment: Alignment.center,
                    children: [
                      Container(
                        width: 110, height: 110,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: palette.accent.withValues(alpha: 0.18),
                        ),
                      ).animate(onPlay: (c) => c.repeat())
                          .scaleXY(begin: 1.0, end: 1.06, duration: 3000.ms, curve: Curves.easeInOut)
                          .then()
                          .scaleXY(begin: 1.06, end: 1.0, duration: 3000.ms, curve: Curves.easeInOut),
                      Icon(
                        _iconFor(current.condition),
                        size: 72,
                        color: palette.accent,
                        shadows: [
                          Shadow(
                            color: palette.glow.withValues(alpha: 0.6),
                            blurRadius: 24,
                          ),
                        ],
                      ),
                    ],
                  ),
                ],
              ),
              const SizedBox(height: 10),
              // Compact summary line — today's high/low (when known) and the
              // apparent temperature, the Apple-Weather one-glance read. The
              // ↑/↓ glyphs stand in for High/Low without needing a localised
              // string (none ships), and the whole line scales down on narrow
              // phones so it never wraps awkwardly.
              FittedBox(
                fit: BoxFit.scaleDown,
                alignment: Alignment.centerLeft,
                child: _SummaryLine(
                  highC: highC,
                  lowC: lowC,
                  units: units,
                  feelsText: feelsText,
                ),
              ).animate(delay: 140.ms).fadeIn(duration: 380.ms).moveX(begin: -6, end: 0),
              const SizedBox(height: 14),
              // Condition pill
              Pill(
                tone: PillTone.weather,
                weatherAccent: palette.accent,
                icon: Container(
                  width: 6, height: 6,
                  decoration: BoxDecoration(
                    color: palette.accent,
                    shape: BoxShape.circle,
                  ),
                ),
                child: Text(conditionLabel),
              ).animate(delay: 200.ms).fadeIn(duration: 380.ms).moveX(begin: -6, end: 0),
            ],
          ),
        ],
      ),
    );

    if (reduced) return card;

    // Whole-card entrance: a soft fade with a gentle scale-settle (springy)
    // so the hero "lands" rather than snapping in. Pairs with the dashboard's
    // scroll parallax for a layered feel.
    return card.animate().fadeIn(duration: 480.ms).scaleXY(
          begin: 0.97,
          end: 1,
          duration: 560.ms,
          curve: WxTokens.curveSpring,
          alignment: Alignment.topCenter,
        );
  }

  IconData _iconFor(String c) {
    switch (c) {
      case 'clear-day':            return Icons.wb_sunny_outlined;
      case 'clear-night':          return Icons.nightlight_outlined;
      case 'partly-cloudy-day':    return Icons.wb_cloudy_outlined;
      case 'partly-cloudy-night':  return Icons.cloud_outlined;
      case 'cloudy':
      case 'overcast':             return Icons.cloud_outlined;
      case 'fog':
      case 'haze':                 return Icons.foggy;
      case 'drizzle':
      case 'rain':                 return Icons.water_drop_outlined;
      case 'heavy-rain':           return Icons.thunderstorm_outlined;
      case 'snow':
      case 'heavy-snow':
      case 'sleet':                return Icons.ac_unit;
      case 'thunderstorm':
      case 'thunderstorm-rain':    return Icons.bolt_outlined;
      case 'wind':                 return Icons.air;
      default:                     return Icons.help_outline;
    }
  }
}

/// The hero's one-glance summary line: today's high/low (when supplied) plus
/// the apparent temperature. High/low lead with ↑/↓ glyphs (no localised
/// "High"/"Low" string ships, and the arrows read universally); the feels-like
/// clause is dimmed so the H/L stays primary. Falls back to just the feels-like
/// text when no daily high/low is available.
class _SummaryLine extends StatelessWidget {
  const _SummaryLine({
    required this.highC,
    required this.lowC,
    required this.units,
    required this.feelsText,
  });

  final double? highC;
  final double? lowC;
  final UnitPrefs units;
  final String feelsText;

  @override
  Widget build(BuildContext context) {
    final strong = Colors.white.withValues(alpha: 0.85);
    final dim = Colors.white.withValues(alpha: 0.6);
    final faint = Colors.white.withValues(alpha: 0.35);
    final hasRange = highC != null && lowC != null;

    return Text.rich(
      TextSpan(
        style: const TextStyle(
          fontSize: 13.5,
          height: 1.0,
          fontFeatures: [FontFeature.tabularFigures()],
        ),
        children: [
          if (hasRange) ...[
            TextSpan(
              text: '↑${tempValue(highC!, units)}°',
              style: TextStyle(color: strong, fontWeight: FontWeight.w600),
            ),
            TextSpan(text: '  ', style: TextStyle(color: faint)),
            TextSpan(
              text: '↓${tempValue(lowC!, units)}°',
              style: TextStyle(color: dim, fontWeight: FontWeight.w600),
            ),
            TextSpan(text: '   ·   ', style: TextStyle(color: faint)),
          ],
          TextSpan(text: feelsText, style: TextStyle(color: dim)),
        ],
      ),
      maxLines: 1,
    );
  }
}
