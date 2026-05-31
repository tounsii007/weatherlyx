import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../core/theme/tokens.dart';
import '../core/theme/weather_palette.dart';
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
    this.subtitle,
  });

  final CurrentWeather current;
  final String placeName;
  final String conditionLabel;
  final String feelsLikeLabel;
  final String? subtitle;

  @override
  Widget build(BuildContext context) {
    final palette = WeatherPalette.pair(current.condition);
    final temp = current.temperature.round();
    final feels = current.feelsLike.round();
    final reduced = MediaQuery.maybeOf(context)?.disableAnimations ?? false;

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
              const SizedBox(height: 18),

              // Temperature + icon row
              Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Expanded(
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '$temp',
                          style: const TextStyle(
                            fontFamily: 'Manrope',
                            fontSize: 96,
                            fontWeight: FontWeight.w200,
                            height: 0.95,
                            letterSpacing: -4,
                            fontFeatures: [FontFeature.tabularFigures()],
                          ),
                        ).animate().fadeIn(duration: 420.ms).slideY(
                              begin: 0.08, end: 0,
                              duration: 420.ms,
                              curve: WxTokens.curveStandard,
                            ),
                        const SizedBox(width: 4),
                        Padding(
                          padding: const EdgeInsets.only(top: 18),
                          child: Text(
                            '°',
                            style: TextStyle(
                              fontFamily: 'Manrope',
                              fontSize: 40,
                              fontWeight: FontWeight.w300,
                              color: Colors.white.withValues(alpha: 0.6),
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
              const SizedBox(height: 8),
              Text(
                feelsLikeLabel.replaceFirst('{value}', '$feels°'),
                style: TextStyle(
                  fontSize: 13,
                  color: Colors.white.withValues(alpha: 0.65),
                  fontFeatures: const [FontFeature.tabularFigures()],
                ),
              ),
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
