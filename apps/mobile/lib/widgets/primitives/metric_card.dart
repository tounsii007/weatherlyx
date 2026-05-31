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
///   - optional inline [trailing] glyph beside the value (e.g. a wind arrow)
///   - optional progress bar pinned to the bottom (e.g. UV 0..11)
///   - optional [hint] line for primary context
///   - optional [secondary] line for a second, fainter detail (progressive
///     disclosure — sits under the hint, one notch smaller + dimmer)
///   - optional live-pulse dot for streaming values (wind gust)
///
/// Reveals with a staggered fade+rise — pass `delay` to choreograph the
/// bento grid (delay = index * 60ms tends to feel right).
///
/// Set [featured] for a hero tile in an asymmetric bento: it reads bigger
/// (larger value, airier padding, a bigger icon ring) and — when a
/// [weatherAccent] is supplied — picks up a subtle weather-reactive edge-light
/// from its [Surface]. Fully backward-compatible; the default is the original
/// compact tile.
class MetricCard extends StatelessWidget {
  const MetricCard({
    super.key,
    required this.label,
    required this.value,
    this.hint,
    this.secondary,
    this.icon,
    this.trailing,
    this.progress,
    this.tone = MetricTone.neutral,
    this.weatherAccent,
    this.live = false,
    this.delay = Duration.zero,
    this.featured = false,
  });

  final String label;
  final String value;
  final String? hint;

  /// A second, fainter context line rendered below [hint]. Use for tertiary
  /// detail (peak hour, delta, day length) that should read as supporting
  /// metadata rather than compete with the headline value.
  final String? secondary;
  final IconData? icon;

  /// Optional glyph shown inline immediately after [value] — e.g. a wind
  /// direction arrow. Kept compact so it rides the baseline of the number.
  final Widget? trailing;
  final double? progress; // 0..1
  final MetricTone tone;
  final Color? weatherAccent;
  final bool live;
  final Duration delay;

  /// Renders the tile in its larger "featured" form for asymmetric bentos:
  /// bigger value type, a larger icon ring, airier padding, and a
  /// weather-reactive edge-light when [weatherAccent] is set. Additive — the
  /// default compact tile is unchanged.
  final bool featured;

  @override
  Widget build(BuildContext context) {
    final tint = _toneColor(context);
    // Muted slate derived from the theme so secondary text reads correctly on
    // both the dark glass and the light card (onSurfaceVariant == --muted-fg).
    final muted = Theme.of(context).colorScheme.onSurfaceVariant;

    // Featured tiles read bigger and breathe more; the compact form keeps the
    // original metrics exactly so existing call sites are pixel-stable. The
    // featured value is sized + padded to sit comfortably inside the bento's
    // 150 dp featured band (worst case: wind = value + hint + secondary) on a
    // 320 dp phone, so it can't overflow vertically.
    final padH = featured ? WxTokens.space5 : WxTokens.space4;
    final padV = featured ? WxTokens.space4 : WxTokens.space4;
    final labelSize = featured ? 11.0 : 10.5;
    final valueSize = featured ? 28.0 : 22.0;
    final iconBox = featured ? 36.0 : 32.0;
    final iconSize = featured ? 19.0 : 16.0;
    final hintSize = featured ? 12.5 : 11.0;
    final secondarySize = featured ? 11.5 : 10.5;

    // Only featured tiles carry the weather edge-light, and only when an
    // accent is available — keeps neutral/compact tiles flat as before.
    final surfaceGlow = featured ? weatherAccent : null;

    final card = Surface(
      tier: SurfaceTier.t2,
      radius: WxTokens.radiusXl,
      padding: EdgeInsets.symmetric(horizontal: padH, vertical: padV),
      glow: surfaceGlow,
      featured: featured,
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
                      style: TextStyle(
                        fontSize: labelSize,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 1.6,
                        color: muted,
                      ),
                    ),
                  ),
                  if (icon != null)
                    Container(
                      width: iconBox,
                      height: iconBox,
                      decoration: BoxDecoration(
                        color: tint.withValues(alpha: 0.15),
                        shape: BoxShape.circle,
                      ),
                      child: Icon(icon, size: iconSize, color: tint),
                    ),
                ],
              ),
              const SizedBox(height: WxTokens.space2),
              Row(
                crossAxisAlignment: CrossAxisAlignment.baseline,
                textBaseline: TextBaseline.alphabetic,
                children: [
                  Flexible(
                    child: Text(
                      value,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontFamily: 'Manrope',
                        fontSize: valueSize,
                        fontWeight: FontWeight.w500,
                        letterSpacing: -0.4,
                        height: 1.1,
                        fontFeatures: const [FontFeature.tabularFigures()],
                      ),
                    ),
                  ),
                  if (trailing != null) ...[
                    const SizedBox(width: 6),
                    trailing!,
                  ],
                ],
              ),
              if (hint != null) ...[
                const SizedBox(height: 2),
                Text(
                  hint!,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: hintSize, color: muted),
                ),
              ],
              if (secondary != null) ...[
                const SizedBox(height: 1),
                Text(
                  secondary!,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: secondarySize,
                    color: muted.withValues(alpha: 0.72),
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

    // Reduced-motion: render the resting card with no entrance choreography.
    final reduced = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    if (reduced) return card;

    // Staggered reveal — springier rise via curveSpring so the bento grid
    // settles with a tasteful overshoot rather than a flat decelerate.
    return card.animate(delay: delay).fadeIn(duration: 420.ms).moveY(
          begin: 14,
          end: 0,
          duration: 520.ms,
          curve: WxTokens.curveSpring,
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

/// A small compass arrow that points in the direction the wind is blowing
/// *towards*, given the meteorological "from" bearing in degrees. Tinted to
/// match its host tile. Rotation is animated on first paint (gated on
/// reduced-motion) so the needle swings to true rather than snapping.
class WindArrow extends StatelessWidget {
  const WindArrow({super.key, required this.fromDegrees, required this.color});

  /// Meteorological bearing the wind blows *from* (0 = N, 90 = E).
  final double fromDegrees;
  final Color color;

  @override
  Widget build(BuildContext context) {
    // Arrow glyph points up (north / "to") by default; +180° flips the "from"
    // bearing into the "towards" heading the air is actually travelling.
    final radians = (fromDegrees + 180) * 3.1415926535 / 180.0;
    final reduced = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    final arrow = Icon(Icons.navigation, size: 13, color: color);
    final rotated = Transform.rotate(angle: radians, child: arrow);
    if (reduced) return rotated;
    return rotated
        .animate()
        .fadeIn(duration: 300.ms)
        .rotate(begin: -0.12, end: 0, duration: 520.ms, curve: WxTokens.curveSpring);
  }
}
