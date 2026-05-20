import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../../core/theme/tokens.dart';
import 'surface.dart';

enum MetricTone { neutral, weather, success, warning, danger, info }

/// MetricCard — small stat tile for the home + city bento grids.
///
/// Encodes the WeatherlyX visual language for "one number" displays:
///   - tiny uppercase tracked label
///   - large tabular value (Manrope display)
///   - optional tone-tinted icon ring (top-right)
///   - optional progress bar pinned to the bottom (e.g. UV 0..11)
///   - optional hint line for context
///   - optional live-pulse dot for streaming values (wind gust)
///
/// Reveals with a staggered fade+rise — pass `delay` to choreograph the
/// bento grid (delay = index * 60ms tends to feel right).
class MetricCard extends StatelessWidget {
  const MetricCard({
    super.key,
    required this.label,
    required this.value,
    this.hint,
    this.icon,
    this.progress,
    this.tone = MetricTone.neutral,
    this.weatherAccent,
    this.live = false,
    this.delay = Duration.zero,
  });

  final String label;
  final String value;
  final String? hint;
  final IconData? icon;
  final double? progress; // 0..1
  final MetricTone tone;
  final Color? weatherAccent;
  final bool live;
  final Duration delay;

  @override
  Widget build(BuildContext context) {
    final tint = _toneColor(context);
    final card = Surface(
      tier: SurfaceTier.t2,
      radius: WxTokens.radiusXl,
      padding: const EdgeInsets.all(WxTokens.space4),
      child: Stack(
        children: [
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      label.toUpperCase(),
                      style: const TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 1.6,
                        color: Color(0xFF94A3B8),
                      ),
                    ),
                  ),
                  if (icon != null)
                    Container(
                      width: 32,
                      height: 32,
                      decoration: BoxDecoration(
                        color: tint.withValues(alpha: 0.15),
                        shape: BoxShape.circle,
                      ),
                      child: Icon(icon, size: 16, color: tint),
                    ),
                ],
              ),
              const SizedBox(height: WxTokens.space2),
              Text(
                value,
                style: const TextStyle(
                  fontFamily: 'Manrope',
                  fontSize: 22,
                  fontWeight: FontWeight.w500,
                  letterSpacing: -0.4,
                  height: 1.1,
                  fontFeatures: [FontFeature.tabularFigures()],
                ),
              ),
              if (hint != null) ...[
                const SizedBox(height: 2),
                Text(
                  hint!,
                  style: const TextStyle(
                    fontSize: 11,
                    color: Color(0xFF94A3B8),
                  ),
                ),
              ],
              if (progress != null) ...[
                const SizedBox(height: WxTokens.space3),
                Container(
                  height: 4,
                  clipBehavior: Clip.antiAlias,
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.06),
                    borderRadius: BorderRadius.circular(WxTokens.radiusPill),
                  ),
                  child: AnimatedFractionallySizedBox(
                    duration: WxTokens.durationLush,
                    curve: WxTokens.curveDecelerate,
                    alignment: Alignment.centerLeft,
                    widthFactor: progress!.clamp(0.0, 1.0),
                    child: Container(
                      decoration: BoxDecoration(
                        color: tint,
                        borderRadius: BorderRadius.circular(WxTokens.radiusPill),
                      ),
                    ),
                  ),
                ),
              ],
            ],
          ),
          if (live)
            Positioned(
              top: 6,
              right: 6,
              child: Container(
                width: 8,
                height: 8,
                decoration: BoxDecoration(
                  color: const Color(0xFF22C55E),
                  shape: BoxShape.circle,
                  boxShadow: [
                    BoxShadow(
                      color: const Color(0xFF22C55E).withValues(alpha: 0.6),
                      blurRadius: 8,
                    ),
                  ],
                ),
              ).animate(onPlay: (c) => c.repeat()).fade(
                    begin: 1,
                    end: 0.5,
                    duration: 1200.ms,
                    curve: Curves.easeInOut,
                  ),
            ),
        ],
      ),
    );

    return card.animate(delay: delay).fadeIn(duration: 420.ms).moveY(
          begin: 12,
          end: 0,
          duration: 420.ms,
          curve: WxTokens.curveStandard,
        );
  }

  Color _toneColor(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    switch (tone) {
      case MetricTone.weather: return weatherAccent ?? scheme.primary;
      case MetricTone.success: return const Color(0xFF22C55E);
      case MetricTone.warning: return const Color(0xFFF59E0B);
      case MetricTone.danger:  return const Color(0xFFEF4444);
      case MetricTone.info:    return const Color(0xFF38BDF8);
      case MetricTone.neutral: return scheme.onSurface.withValues(alpha: 0.7);
    }
  }
}
