import 'dart:math';

import 'package:flutter/material.dart';

import '../core/theme/tokens.dart';
import '../core/theme/weather_palette.dart';
import 'primitives/surface.dart';

/// SunArc — half-circle visualisation of the sun's path across the day.
///
/// A solid stroke fills from sunrise → `now` in the current weather accent,
/// and a glowing dot rides the arc at the current ratio.  Before sunrise
/// or after sunset the dot anchors at the corresponding end and the stroke
/// dims to muted-fg.  Beneath the arc sits a sunrise/sunset row with
/// pre-formatted times the caller supplies (so locale + 12h/24h is the
/// caller's concern).
class SunArc extends StatelessWidget {
  const SunArc({
    super.key,
    required this.sunrise,
    required this.sunset,
    required this.sunriseLabel,
    required this.sunsetLabel,
    required this.sunriseTime,
    required this.sunsetTime,
    required this.currentCondition,
    this.now,
  });

  final DateTime sunrise;
  final DateTime sunset;
  final String sunriseLabel;
  final String sunsetLabel;
  final String sunriseTime;
  final String sunsetTime;
  final String currentCondition;
  final DateTime? now;

  @override
  Widget build(BuildContext context) {
    final accent = WeatherPalette.accent(currentCondition);
    final glow = WeatherPalette.glow(currentCondition);
    final n = (now ?? DateTime.now()).millisecondsSinceEpoch;
    final r = sunrise.millisecondsSinceEpoch;
    final s = sunset.millisecondsSinceEpoch;
    final isDay = n > r && n < s;
    final progress = isDay ? (n - r) / max(1, s - r).toDouble() : (n <= r ? 0.0 : 1.0);

    return Surface(
      tier: SurfaceTier.t2,
      radius: WxTokens.radiusLg,
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AspectRatio(
            aspectRatio: 2.4,
            child: CustomPaint(
              painter: _SunArcPainter(
                progress: progress.clamp(0.0, 1.0),
                isDay: isDay,
                accent: accent,
                glow: glow,
                horizonColor:
                    Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.15),
                mutedColor:
                    Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.35),
                fgColor: Theme.of(context).colorScheme.onSurface,
              ),
            ),
          ),
          const SizedBox(height: 6),
          Row(
            children: [
              Expanded(
                child: _Label(
                  label: sunriseLabel,
                  value: sunriseTime,
                  align: CrossAxisAlignment.start,
                ),
              ),
              _Label(
                label: sunsetLabel,
                value: sunsetTime,
                align: CrossAxisAlignment.end,
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _Label extends StatelessWidget {
  const _Label({required this.label, required this.value, required this.align});
  final String label;
  final String value;
  final CrossAxisAlignment align;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: align,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          label.toUpperCase(),
          style: const TextStyle(
            fontSize: 10,
            fontWeight: FontWeight.w700,
            letterSpacing: 1.8,
            color: Color(0xFF94A3B8),
          ),
        ),
        const SizedBox(height: 2),
        Text(
          value,
          style: const TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w600,
            fontFeatures: [FontFeature.tabularFigures()],
          ),
        ),
      ],
    );
  }
}

class _SunArcPainter extends CustomPainter {
  _SunArcPainter({
    required this.progress,
    required this.isDay,
    required this.accent,
    required this.glow,
    required this.horizonColor,
    required this.mutedColor,
    required this.fgColor,
  });

  final double progress;
  final bool isDay;
  final Color accent;
  final Color glow;
  final Color horizonColor;
  final Color mutedColor;
  final Color fgColor;

  @override
  void paint(Canvas canvas, Size size) {
    const padX = 10.0;
    final cy = size.height - 10;
    final cx = size.width / 2;
    final r = (size.width - padX * 2) / 2;

    // Horizon dashed line.
    final dashPaint = Paint()
      ..color = horizonColor
      ..strokeWidth = 1.2
      ..style = PaintingStyle.stroke;
    const dashLen = 2.0;
    const gapLen = 3.0;
    var x = padX;
    while (x < size.width - padX) {
      canvas.drawLine(Offset(x, cy), Offset(x + dashLen, cy), dashPaint);
      x += dashLen + gapLen;
    }

    // Gradient fill under the arc.
    final fillPath = Path()
      ..moveTo(cx - r, cy)
      ..arcToPoint(Offset(cx + r, cy), radius: Radius.circular(r), clockwise: true)
      ..lineTo(cx + r, cy)
      ..close();
    final fillPaint = Paint()
      ..shader = LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [
          accent.withValues(alpha: 0.18),
          accent.withValues(alpha: 0.0),
        ],
      ).createShader(Rect.fromLTWH(0, 0, size.width, size.height));
    canvas.drawPath(fillPath, fillPaint);

    // Full half-circle stroke (muted when night).
    final fullArcPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5
      ..strokeCap = StrokeCap.round
      ..color = isDay ? accent : mutedColor;
    final fullRect = Rect.fromCircle(center: Offset(cx, cy), radius: r);
    canvas.drawArc(fullRect, pi, pi, false, fullArcPaint);

    // Travelled arc (sunrise → now) in solid accent + glow shadow.
    if (isDay && progress > 0) {
      // Glow underlay
      final glowPaint = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..strokeCap = StrokeCap.round
        ..color = glow.withValues(alpha: 0.5)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 4);
      canvas.drawArc(fullRect, pi, pi * progress, false, glowPaint);
      final solidPaint = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..strokeCap = StrokeCap.round
        ..color = accent;
      canvas.drawArc(fullRect, pi, pi * progress, false, solidPaint);
    }

    // Sun dot.
    final theta = pi - progress * pi;
    final sunX = cx + r * cos(theta);
    final sunY = cy - r * sin(theta);
    if (isDay) {
      // Outer glow
      canvas.drawCircle(
        Offset(sunX, sunY),
        12,
        Paint()
          ..color = glow.withValues(alpha: 0.7)
          ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 8),
      );
      // Main dot
      canvas.drawCircle(Offset(sunX, sunY), 7, Paint()..color = accent);
      // White core
      canvas.drawCircle(
        Offset(sunX, sunY),
        3,
        Paint()..color = fgColor.withValues(alpha: 0.85),
      );
    } else {
      canvas.drawCircle(Offset(sunX, sunY), 5, Paint()..color = mutedColor);
    }
  }

  @override
  bool shouldRepaint(_SunArcPainter old) =>
      old.progress != progress ||
      old.isDay != isDay ||
      old.accent != accent;
}
