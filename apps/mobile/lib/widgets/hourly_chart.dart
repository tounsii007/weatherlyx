import 'package:flutter/material.dart';

import '../core/intl/date_format_x.dart';
import '../core/theme/tokens.dart';
import '../core/theme/weather_palette.dart';
import '../core/units/units.dart';
import '../data/models/weather.dart';
import '../l10n/gen/app_localizations.dart';
import 'primitives/surface.dart';

/// HourlyChart — horizontal scrolling forecast with a CustomPainter
/// temperature trend underneath the hour cells.  The line is drawn as
/// a smooth cardinal-like curve with a gradient fill below it; the stroke
/// glows in the current weather accent.
class HourlyChart extends StatelessWidget {
  const HourlyChart({
    super.key,
    required this.hours,
    required this.timezone,
    required this.currentCondition,
    this.units = UnitPrefs.metric,
  });

  final List<HourlyPoint> hours;
  final String timezone;
  final String currentCondition;

  /// Display-unit preferences (drives the per-hour temperature labels).
  /// Defaults to metric so existing call sites stay valid.
  final UnitPrefs units;

  @override
  Widget build(BuildContext context) {
    if (hours.isEmpty) return const SizedBox.shrink();
    final l = AppL.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final accent = WeatherPalette.accent(currentCondition);
    final glow = WeatherPalette.glow(currentCondition);
    final clipped = hours.take(24).toList();
    const cellWidth = 56.0;
    final totalWidth = cellWidth * clipped.length;

    final tMin = clipped.map((h) => h.temperature).reduce((a, b) => a < b ? a : b);
    final tMax = clipped.map((h) => h.temperature).reduce((a, b) => a > b ? a : b);

    return Surface(
      tier: SurfaceTier.t2,
      radius: WxTokens.radiusLg,
      padding: EdgeInsets.zero,
      child: ShaderMask(
        // Fade in from both edges so the strip doesn't hard-edge against
        // the card border at scroll start/end.
        shaderCallback: (rect) => const LinearGradient(
          colors: [Colors.transparent, Colors.black, Colors.black, Colors.transparent],
          stops: [0.0, 0.04, 0.96, 1.0],
        ).createShader(rect),
        blendMode: BlendMode.dstIn,
        child: SizedBox(
          height: 140,
          child: SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: SizedBox(
              width: totalWidth,
              child: Stack(
                children: [
                  // Temperature trend line painter, with an animated draw-in.
                  Positioned.fill(
                    top: 64,
                    bottom: 24,
                    child: _AnimatedTrend(
                      hours: clipped,
                      tMin: tMin,
                      tMax: tMax,
                      accent: accent,
                      glow: glow,
                      cellWidth: cellWidth,
                    ),
                  ),
                  // Hour cells
                  Row(
                    children: [
                      for (var i = 0; i < clipped.length; i++)
                        SizedBox(
                          width: cellWidth,
                          child: _HourCell(
                            point: clipped[i],
                            label: i == 0
                                ? l.forecastNow
                                : DateFormatX.hour(clipped[i].time, timezone, locale),
                            isNow: i == 0,
                            accent: accent,
                            units: units,
                          ),
                        ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _HourCell extends StatelessWidget {
  const _HourCell({
    required this.point,
    required this.label,
    required this.isNow,
    required this.accent,
    required this.units,
  });

  final HourlyPoint point;
  final String label;
  final bool isNow;
  final Color accent;
  final UnitPrefs units;

  @override
  Widget build(BuildContext context) {
    final showRain = point.precipitationProbability != null &&
        point.precipitationProbability! > 10;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            label,
            style: TextStyle(
              fontSize: 10.5,
              fontWeight: isNow ? FontWeight.w700 : FontWeight.w500,
              letterSpacing: 1.2,
              color: isNow ? accent : Colors.white.withValues(alpha: 0.55),
            ),
          ),
          Icon(
            _iconFor(point.condition),
            size: 18,
            color: Colors.white.withValues(alpha: 0.85),
          ),
          Text(
            '${tempValue(point.temperature, units)}°',
            style: const TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w600,
              fontFeatures: [FontFeature.tabularFigures()],
            ),
          ),
          if (showRain)
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const Icon(
                  Icons.water_drop_outlined,
                  size: 9,
                  color: Color(0xFF38BDF8),
                ),
                const SizedBox(width: 2),
                Text(
                  '${point.precipitationProbability!.round()}%',
                  style: const TextStyle(
                    fontSize: 9.5,
                    color: Color(0xFF38BDF8),
                    fontFeatures: [FontFeature.tabularFigures()],
                  ),
                ),
              ],
            )
          else
            const SizedBox(height: 12),
        ],
      ),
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
      case 'fog':                  return Icons.foggy;
      case 'drizzle':
      case 'rain':                 return Icons.water_drop_outlined;
      case 'heavy-rain':           return Icons.thunderstorm_outlined;
      case 'snow':
      case 'heavy-snow':
      case 'sleet':                return Icons.ac_unit;
      case 'thunderstorm':
      case 'thunderstorm-rain':    return Icons.bolt_outlined;
      default:                     return Icons.help_outline;
    }
  }
}

/// Drives the one-shot draw-in of the temperature trend line. Owns an
/// [AnimationController] whose value (0..1) the painter uses to reveal the
/// stroke left-to-right via path metrics. Honours reduced-motion by holding
/// the line fully drawn.
class _AnimatedTrend extends StatefulWidget {
  const _AnimatedTrend({
    required this.hours,
    required this.tMin,
    required this.tMax,
    required this.accent,
    required this.glow,
    required this.cellWidth,
  });

  final List<HourlyPoint> hours;
  final double tMin, tMax;
  final Color accent;
  final Color glow;
  final double cellWidth;

  @override
  State<_AnimatedTrend> createState() => _AnimatedTrendState();
}

class _AnimatedTrendState extends State<_AnimatedTrend>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: WxTokens.durationLush,
  );

  @override
  void initState() {
    super.initState();
    final reduced =
        WidgetsBinding.instance.platformDispatcher.accessibilityFeatures.disableAnimations;
    if (reduced) {
      _c.value = 1;
    } else {
      _c.forward();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    // Respect a runtime reduced-motion toggle too — freeze fully drawn.
    if ((MediaQuery.maybeOf(context)?.disableAnimations ?? false) &&
        !_c.isAnimating) {
      _c.value = 1;
    }
    return CustomPaint(
      painter: _TrendPainter(
        hours: widget.hours,
        tMin: widget.tMin,
        tMax: widget.tMax,
        accent: widget.accent,
        glow: widget.glow,
        cellWidth: widget.cellWidth,
        progress: _c,
      ),
    );
  }
}

class _TrendPainter extends CustomPainter {
  _TrendPainter({
    required this.hours,
    required this.tMin,
    required this.tMax,
    required this.accent,
    required this.glow,
    required this.cellWidth,
    required this.progress,
  }) : super(repaint: progress);

  final List<HourlyPoint> hours;
  final double tMin, tMax;
  final Color accent;
  final Color glow;
  final double cellWidth;
  final Animation<double> progress;

  @override
  void paint(Canvas canvas, Size size) {
    if (hours.length < 2) return;
    final t = WxTokens.curveStandard.transform(progress.value.clamp(0.0, 1.0));
    final range = (tMax - tMin).clamp(1, 100).toDouble();
    // Compute screen points (centre of each cell)
    final pts = <Offset>[];
    for (var i = 0; i < hours.length; i++) {
      final x = i * cellWidth + cellWidth / 2;
      final y = size.height - ((hours[i].temperature - tMin) / range) * size.height;
      pts.add(Offset(x, y));
    }

    // Build a smooth Catmull-Rom spline through the points, emitted as cubic
    // béziers. Unlike the old mid-point quadratic this is C1-continuous and
    // passes exactly through every sample, so the trend reads as one fluid
    // ribbon instead of a chain of arcs. Tension < 1 keeps overshoot tame on
    // sharp temperature swings.
    const tension = 0.82;
    final stroke = Path()..moveTo(pts.first.dx, pts.first.dy);
    for (var i = 0; i < pts.length - 1; i++) {
      final p0 = pts[i == 0 ? 0 : i - 1];
      final p1 = pts[i];
      final p2 = pts[i + 1];
      final p3 = pts[i + 2 < pts.length ? i + 2 : pts.length - 1];
      final c1 = Offset(
        p1.dx + (p2.dx - p0.dx) / 6 * tension,
        p1.dy + (p2.dy - p0.dy) / 6 * tension,
      );
      final c2 = Offset(
        p2.dx - (p3.dx - p1.dx) / 6 * tension,
        p2.dy - (p3.dy - p1.dy) / 6 * tension,
      );
      stroke.cubicTo(c1.dx, c1.dy, c2.dx, c2.dy, p2.dx, p2.dy);
    }

    // Fill path closes back along the bottom
    final fill = Path.from(stroke)
      ..lineTo(pts.last.dx, size.height)
      ..lineTo(pts.first.dx, size.height)
      ..close();

    // Fill fades up as the line draws in so the gradient doesn't pop fully
    // formed ahead of the stroke. Three stops (mirroring the web's
    // `#hourly-fill`) give the body real depth: a saturated wash under the
    // curve that melts to nothing at the baseline, plus a faint glow bleed at
    // the very top edge so the area reads as luminous rather than flat.
    final fillPaint = Paint()
      ..shader = LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [
          Color.lerp(accent, glow, 0.35)!.withValues(alpha: 0.42 * t),
          accent.withValues(alpha: 0.14 * t),
          accent.withValues(alpha: 0.0),
        ],
        stops: const [0.0, 0.55, 1.0],
      ).createShader(Offset.zero & size);
    canvas.drawPath(fill, fillPaint);

    // Reveal the stroke + glow left-to-right by extracting a sub-path of the
    // current length. At rest (t == 1) this is the full path.
    final drawn = t >= 1 ? stroke : _partialPath(stroke, t);

    // Two-pass glow: a wide, soft bloom then a tighter, brighter halo. Layering
    // a broad low-alpha blur under a narrow higher-alpha one reads as a genuine
    // light source around the curve instead of a single muddy shadow.
    final wideGlow = Paint()
      ..color = glow.withValues(alpha: 0.28)
      ..strokeWidth = 4
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 11);
    canvas.drawPath(drawn, wideGlow);

    final tightGlow = Paint()
      ..color = glow.withValues(alpha: 0.5)
      ..strokeWidth = 2.5
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 4);
    canvas.drawPath(drawn, tightGlow);

    // Crisp stroke with a horizontal accent→glow→accent shimmer (web's
    // `#hourly-stroke`) so the line shifts tone along its length rather than
    // sitting at one flat colour.
    final strokePaint = Paint()
      ..shader = LinearGradient(
        colors: [accent, glow, accent],
        stops: const [0.0, 0.5, 1.0],
      ).createShader(Offset.zero & size)
      ..strokeWidth = 2.5
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 0.4);
    canvas.drawPath(drawn, strokePaint);

    // A bright leading dot rides the head of the line while it draws, then
    // fades out as it settles.
    if (t > 0 && t < 1) {
      final metrics = stroke.computeMetrics().toList();
      if (metrics.isNotEmpty) {
        final m = metrics.first;
        final tan = m.getTangentForOffset(m.length * t);
        if (tan != null) {
          // Soft halo + bright core so the head of the line reads as a moving
          // spark while it draws, then dissolves as it settles (alpha → 0).
          canvas.drawCircle(
            tan.position,
            5,
            Paint()
              ..color = glow.withValues(alpha: (1 - t) * 0.6)
              ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 5),
          );
          canvas.drawCircle(
            tan.position,
            2.4,
            Paint()..color = accent.withValues(alpha: 1 - t),
          );
        }
      }
    }
  }

  /// Returns the leading `fraction` (0..1) of [source] using path metrics —
  /// the mechanism behind the line's draw-in.
  Path _partialPath(Path source, double fraction) {
    final out = Path();
    for (final metric in source.computeMetrics()) {
      out.addPath(metric.extractPath(0, metric.length * fraction), Offset.zero);
    }
    return out;
  }

  @override
  bool shouldRepaint(_TrendPainter old) =>
      old.hours != hours ||
      old.accent != accent ||
      old.glow != glow ||
      old.cellWidth != cellWidth ||
      old.progress != progress;
}
