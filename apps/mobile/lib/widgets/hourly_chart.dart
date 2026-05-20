import 'package:flutter/material.dart';

import '../core/intl/date_format_x.dart';
import '../core/theme/tokens.dart';
import '../core/theme/weather_palette.dart';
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
  });

  final List<HourlyPoint> hours;
  final String timezone;
  final String currentCondition;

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
                  // Temperature trend line painter
                  Positioned.fill(
                    top: 64,
                    bottom: 24,
                    child: CustomPaint(
                      painter: _TrendPainter(
                        hours: clipped,
                        tMin: tMin,
                        tMax: tMax,
                        accent: accent,
                        glow: glow,
                        cellWidth: cellWidth,
                      ),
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
  });

  final HourlyPoint point;
  final String label;
  final bool isNow;
  final Color accent;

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
            '${point.temperature.round()}°',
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

class _TrendPainter extends CustomPainter {
  _TrendPainter({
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
  void paint(Canvas canvas, Size size) {
    if (hours.length < 2) return;
    final range = (tMax - tMin).clamp(1, 100).toDouble();
    // Compute screen points (centre of each cell)
    final pts = <Offset>[];
    for (var i = 0; i < hours.length; i++) {
      final x = i * cellWidth + cellWidth / 2;
      final y = size.height - ((hours[i].temperature - tMin) / range) * size.height;
      pts.add(Offset(x, y));
    }

    // Build a smooth quadratic-bezier path through the points.
    final stroke = Path()..moveTo(pts.first.dx, pts.first.dy);
    for (var i = 1; i < pts.length; i++) {
      final prev = pts[i - 1];
      final curr = pts[i];
      final mid = Offset((prev.dx + curr.dx) / 2, (prev.dy + curr.dy) / 2);
      stroke.quadraticBezierTo(prev.dx, prev.dy, mid.dx, mid.dy);
    }
    stroke.lineTo(pts.last.dx, pts.last.dy);

    // Fill path closes back along the bottom
    final fill = Path.from(stroke)
      ..lineTo(pts.last.dx, size.height)
      ..lineTo(pts.first.dx, size.height)
      ..close();

    final fillPaint = Paint()
      ..shader = LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [
          accent.withValues(alpha: 0.35),
          accent.withValues(alpha: 0.02),
        ],
      ).createShader(Offset.zero & size);
    canvas.drawPath(fill, fillPaint);

    final strokePaint = Paint()
      ..color = accent
      ..strokeWidth = 2.5
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 0.5);
    canvas.drawPath(stroke, strokePaint);

    // Drop-shadow glow under the stroke
    final glowPaint = Paint()
      ..color = glow.withValues(alpha: 0.45)
      ..strokeWidth = 2.5
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 6);
    canvas.drawPath(stroke, glowPaint);
  }

  @override
  bool shouldRepaint(_TrendPainter old) =>
      old.hours != hours || old.accent != accent || old.cellWidth != cellWidth;
}
