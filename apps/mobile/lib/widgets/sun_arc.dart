import 'dart:math';

import 'package:flutter/material.dart';

import '../core/theme/tokens.dart';
import '../core/theme/weather_palette.dart';
import '../l10n/gen/app_localizations.dart';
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
    this.moonPhase,
    this.now,
  });

  final DateTime sunrise;
  final DateTime sunset;
  final String sunriseLabel;
  final String sunsetLabel;
  final String sunriseTime;
  final String sunsetTime;
  final String currentCondition;

  /// Lunar phase in [0,1] (0 = new … 0.5 = full … 1 = new). When supplied, the
  /// phase name + illumination % surface beside the day-length readout.
  final double? moonPhase;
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
            child: _AnimatedSunArc(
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
          _Footer(
            dayLength: _dayLength(),
            moonPhase: moonPhase,
          ),
        ],
      ),
    );
  }

  /// Daylight span "Xh Ym" between the supplied sun times, or null if the
  /// pair is degenerate (e.g. polar day/night).
  String? _dayLength() {
    final mins = sunset.difference(sunrise).inMinutes;
    if (mins <= 0) return null;
    return '${mins ~/ 60}h ${(mins % 60).toString().padLeft(2, '0')}m';
  }
}

/// Day-length + moon summary tucked under the sunrise/sunset row. A hairline
/// divider lifts it off the times above; both halves are optional so the
/// footer collapses gracefully when data is missing.
class _Footer extends StatelessWidget {
  const _Footer({required this.dayLength, required this.moonPhase});

  final String? dayLength;
  final double? moonPhase;

  @override
  Widget build(BuildContext context) {
    if (dayLength == null && moonPhase == null) return const SizedBox.shrink();
    final l = AppL.of(context);
    final scheme = Theme.of(context).colorScheme;
    final muted = scheme.onSurfaceVariant;
    final strong = scheme.onSurface.withValues(alpha: 0.85);

    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: Column(
        children: [
          Divider(height: 1, thickness: 1, color: muted.withValues(alpha: 0.18)),
          const SizedBox(height: 10),
          Row(
            children: [
              if (dayLength != null)
                Flexible(
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.hourglass_bottom, size: 13, color: muted),
                      const SizedBox(width: 5),
                      Flexible(
                        child: Text(
                          l.sunDaylight(dayLength!),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: strong,
                            fontFeatures: const [FontFeature.tabularFigures()],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              const SizedBox(width: 8),
              if (moonPhase != null)
                Expanded(
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.end,
                    children: [
                      Text(_moonGlyph(moonPhase!), style: const TextStyle(fontSize: 14)),
                      const SizedBox(width: 6),
                      Flexible(
                        child: Text(
                          _moonLabel(moonPhase!, l),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          textAlign: TextAlign.end,
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: strong,
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      Text(
                        '${_illumination(moonPhase!)}%',
                        style: TextStyle(
                          fontSize: 12,
                          color: muted,
                          fontFeatures: const [FontFeature.tabularFigures()],
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }

  /// Illuminated fraction of the disc as a whole percent. Phase is the synodic
  /// position (0/1 = new, 0.5 = full); illumination follows (1−cos2πϕ)/2.
  static int _illumination(double phase) {
    final frac = (1 - cos(2 * pi * phase)) / 2;
    return (frac * 100).round().clamp(0, 100);
  }

  static String _moonGlyph(double p) {
    if (p < 0.0625 || p >= 0.9375) return '🌑';
    if (p < 0.1875) return '🌒';
    if (p < 0.3125) return '🌓';
    if (p < 0.4375) return '🌔';
    if (p < 0.5625) return '🌕';
    if (p < 0.6875) return '🌖';
    if (p < 0.8125) return '🌗';
    return '🌘';
  }

  static String _moonLabel(double p, AppL l) {
    if (p < 0.0625 || p >= 0.9375) return l.moonNew;
    if (p < 0.1875) return l.moonWaxingCrescent;
    if (p < 0.3125) return l.moonFirstQuarter;
    if (p < 0.4375) return l.moonWaxingGibbous;
    if (p < 0.5625) return l.moonFull;
    if (p < 0.6875) return l.moonWaningGibbous;
    if (p < 0.8125) return l.moonLastQuarter;
    return l.moonWaningCrescent;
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

/// Drives the one-shot arc sweep. The sun travels from sunrise (left) up to
/// its real-time `progress` as the [AnimationController] (`reveal`) runs
/// 0..1, and the fill/stroke fade up with it. Honours reduced-motion by
/// snapping straight to the resting frame.
class _AnimatedSunArc extends StatefulWidget {
  const _AnimatedSunArc({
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
  State<_AnimatedSunArc> createState() => _AnimatedSunArcState();
}

class _AnimatedSunArcState extends State<_AnimatedSunArc>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: WxTokens.durationLush,
  );

  @override
  void initState() {
    super.initState();
    final reduced = WidgetsBinding
        .instance.platformDispatcher.accessibilityFeatures.disableAnimations;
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
    if ((MediaQuery.maybeOf(context)?.disableAnimations ?? false) &&
        !_c.isAnimating) {
      _c.value = 1;
    }
    return CustomPaint(
      painter: _SunArcPainter(
        progress: widget.progress,
        isDay: widget.isDay,
        accent: widget.accent,
        glow: widget.glow,
        horizonColor: widget.horizonColor,
        mutedColor: widget.mutedColor,
        fgColor: widget.fgColor,
        reveal: _c,
      ),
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
    required this.reveal,
  }) : super(repaint: reveal);

  final double progress;
  final bool isDay;
  final Color accent;
  final Color glow;
  final Color horizonColor;
  final Color mutedColor;
  final Color fgColor;
  final Animation<double> reveal;

  @override
  void paint(Canvas canvas, Size size) {
    // Eased reveal fraction; the live travelled progress is scaled by it so
    // the sun sweeps out from sunrise rather than appearing in place.
    final rv = WxTokens.curveDecelerate.transform(reveal.value.clamp(0.0, 1.0));
    final shownProgress = progress * rv;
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

    // Region under the dome, clipped to the half-circle so both the daylight
    // band and the vertical fade stay inside the arc.
    final fillPath = Path()
      ..moveTo(cx - r, cy)
      ..arcToPoint(Offset(cx + r, cy), radius: Radius.circular(r), clockwise: true)
      ..lineTo(cx + r, cy)
      ..close();

    // Soft daylight band — a warm radial pool centred a little above the
    // horizon that brightens the whole dome when the sun is up and dims to a
    // faint memory at night. This is the "daylight" glow the flat linear fill
    // lacked; it makes the area feel sunlit rather than just tinted.
    final dayStrength = isDay ? rv : 0.28 * rv;
    canvas.save();
    canvas.clipPath(fillPath);
    final bandPaint = Paint()
      ..shader = RadialGradient(
        center: const Alignment(0, 0.35),
        radius: 0.95,
        colors: [
          Color.lerp(accent, glow, 0.4)!.withValues(alpha: 0.26 * dayStrength),
          accent.withValues(alpha: 0.10 * dayStrength),
          accent.withValues(alpha: 0.0),
        ],
        stops: const [0.0, 0.55, 1.0],
      ).createShader(Rect.fromCircle(center: Offset(cx, cy), radius: r));
    canvas.drawRect(Rect.fromLTWH(0, 0, size.width, size.height), bandPaint);
    // Vertical fade layered on top keeps the base grounded at the horizon.
    final fillPaint = Paint()
      ..shader = LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [
          accent.withValues(alpha: 0.14 * rv),
          accent.withValues(alpha: 0.0),
        ],
      ).createShader(Rect.fromLTWH(0, 0, size.width, size.height));
    canvas.drawRect(Rect.fromLTWH(0, 0, size.width, size.height), fillPaint);
    canvas.restore();

    // Full half-circle stroke (muted when night).
    final fullArcPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5
      ..strokeCap = StrokeCap.round
      ..color = isDay ? accent : mutedColor;
    final fullRect = Rect.fromCircle(center: Offset(cx, cy), radius: r);
    canvas.drawArc(fullRect, pi, pi, false, fullArcPaint);

    // Travelled arc (sunrise → now): a swept ribbon with a soft wide underlay,
    // a tighter halo, then a crisp accent→glow stroke on top — the same
    // luminous treatment as the hourly trend, scaled down for the arc.
    if (isDay && shownProgress > 0) {
      final sweep = pi * shownProgress;
      final wideGlow = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3.5
        ..strokeCap = StrokeCap.round
        ..color = glow.withValues(alpha: 0.3)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 7);
      canvas.drawArc(fullRect, pi, sweep, false, wideGlow);
      final tightGlow = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..strokeCap = StrokeCap.round
        ..color = glow.withValues(alpha: 0.5)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 3);
      canvas.drawArc(fullRect, pi, sweep, false, tightGlow);
      // accent (at sunrise) → glow (at the sun head) sweep gradient.
      final sweepPaint = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..strokeCap = StrokeCap.round
        ..shader = SweepGradient(
          // fullRect is centred on the arc's pivot, so the sweep centre is
          // simply the rect centre.
          startAngle: pi,
          endAngle: 2 * pi,
          colors: [accent, glow],
          stops: const [0.0, 1.0],
        ).createShader(fullRect);
      canvas.drawArc(fullRect, pi, sweep, false, sweepPaint);
    }

    // Sun dot — rides the head of the swept arc.
    final theta = pi - shownProgress * pi;
    final sunX = cx + r * cos(theta);
    final sunY = cy - r * sin(theta);
    final sun = Offset(sunX, sunY);
    if (isDay) {
      // Wide soft halo — the sun's outermost bloom into the daylight band.
      canvas.drawCircle(
        sun,
        16,
        Paint()
          ..color = glow.withValues(alpha: 0.45 * rv)
          ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 12),
      );
      // Tighter, brighter inner glow.
      canvas.drawCircle(
        sun,
        10,
        Paint()
          ..color = glow.withValues(alpha: 0.75 * rv)
          ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 6),
      );
      // Radial body: hot accent centre easing to glow at the rim, so the disc
      // reads as a light source rather than a flat coin.
      canvas.drawCircle(
        sun,
        7,
        Paint()
          ..shader = RadialGradient(
            colors: [Color.lerp(accent, fgColor, 0.25)!, accent, glow],
            stops: const [0.0, 0.6, 1.0],
          ).createShader(Rect.fromCircle(center: sun, radius: 7)),
      );
      // Thin corona ring for crisp definition against the glow.
      canvas.drawCircle(
        sun,
        7,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1
          ..color = glow.withValues(alpha: 0.9 * rv),
      );
      // Bright specular core.
      canvas.drawCircle(
        sun,
        2.6,
        Paint()..color = fgColor.withValues(alpha: 0.92),
      );
    } else {
      // Night: a muted dot with a faint cool halo so it still reads as a body
      // resting on the horizon rather than a flat pip.
      canvas.drawCircle(
        sun,
        8,
        Paint()
          ..color = mutedColor.withValues(alpha: 0.35 * rv)
          ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 5),
      );
      canvas.drawCircle(sun, 5, Paint()..color = mutedColor);
    }
  }

  @override
  bool shouldRepaint(_SunArcPainter old) =>
      old.progress != progress ||
      old.isDay != isDay ||
      old.accent != accent ||
      old.glow != glow ||
      old.reveal != reveal;
}
