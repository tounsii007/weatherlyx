import 'package:flutter/material.dart';

import '../core/theme/tokens.dart';
import '../data/models/weather.dart';
import '../l10n/gen/app_localizations.dart';
import 'primitives/surface.dart';

/// MinutelyNowcastCard — the "rain starting in X min" hyperlocal nowcast.
///
/// Reads the minute-scale precipitation series (1-min from OpenWeatherMap,
/// 15-min from Open-Meteo — normalized to an mm/h rate) and renders an
/// animated intensity bar chart with a plain-language headline derived from
/// when rain starts or stops within the window.
class MinutelyNowcastCard extends StatelessWidget {
  const MinutelyNowcastCard({super.key, required this.minutely});

  final List<MinutelyPoint> minutely;

  /// mm/h below which we treat the step as dry.
  static const double _wet = 0.1;

  /// Only worth showing when there's actual signal: rain now, or rain arriving
  /// within the window. A flat-dry series stays hidden to keep the feed tight.
  static bool shouldShow(List<MinutelyPoint>? m) {
    if (m == null || m.length < 2) return false;
    return m.any((p) => p.precipitationMm > _wet);
  }

  @override
  Widget build(BuildContext context) {
    final l = AppL.of(context);
    final pts = minutely.take(9).toList(growable: false);
    if (pts.length < 2) return const SizedBox.shrink();

    final headline = _headline(pts, l);
    final peak = pts.map((p) => p.precipitationMm).reduce((a, b) => a > b ? a : b);

    return Surface(
      tier: SurfaceTier.t2,
      radius: WxTokens.radiusLg,
      padding: const EdgeInsets.fromLTRB(
        WxTokens.space4,
        WxTokens.space4,
        WxTokens.space4,
        WxTokens.space3,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(headline.icon, size: 18, color: headline.color),
              const SizedBox(width: WxTokens.space2),
              Expanded(
                child: Text(
                  headline.title,
                  style: const TextStyle(
                    fontFamily: 'Manrope',
                    fontSize: 16.5,
                    fontWeight: FontWeight.w600,
                    letterSpacing: -0.3,
                  ),
                ),
              ),
              Text(
                '${peak.toStringAsFixed(peak >= 1 ? 0 : 1)} mm/h',
                style: const TextStyle(
                  fontSize: 11,
                  color: Color(0xFF94A3B8),
                  fontFeatures: [FontFeature.tabularFigures()],
                ),
              ),
            ],
          ),
          if (headline.subtitle != null) ...[
            const SizedBox(height: 2),
            Padding(
              padding: const EdgeInsets.only(left: 26),
              child: Text(
                headline.subtitle!,
                style: TextStyle(
                  fontSize: 12,
                  color: Colors.white.withValues(alpha: 0.55),
                ),
              ),
            ),
          ],
          const SizedBox(height: WxTokens.space4),
          // Animated bars: a 0→1 entrance sweep scales every bar height.
          TweenAnimationBuilder<double>(
            tween: Tween(begin: 0, end: 1),
            duration: WxTokens.durationLush,
            curve: WxTokens.curveDecelerate,
            builder: (context, t, _) => SizedBox(
              height: 56,
              child: CustomPaint(
                size: Size.infinite,
                painter: _NowcastBarsPainter(points: pts, progress: t),
              ),
            ),
          ),
          const SizedBox(height: WxTokens.space2),
          _AxisLabels(points: pts, nowLabel: l.nowcastAxisNow),
        ],
      ),
    );
  }

  _Headline _headline(List<MinutelyPoint> pts, AppL l) {
    int minutesTo(int idx) {
      final diff = pts[idx].time.difference(pts.first.time).inMinutes;
      return (diff / 5).round() * 5; // round to nearest 5 min
    }

    final wetNow = pts.first.precipitationMm > _wet;
    if (wetNow) {
      final stopIdx = pts.indexWhere((p) => p.precipitationMm <= _wet);
      if (stopIdx > 0) {
        return _Headline(
          title: l.nowcastRainStopping(minutesTo(stopIdx)),
          subtitle: l.nowcastRainStoppingSub,
          icon: Icons.umbrella_outlined,
          color: const Color(0xFF38BDF8),
        );
      }
      return _Headline(
        title: l.nowcastRainContinuing,
        subtitle: l.nowcastRainContinuingSub,
        icon: Icons.water_drop,
        color: const Color(0xFF38BDF8),
      );
    }

    final startIdx = pts.indexWhere((p) => p.precipitationMm > _wet);
    if (startIdx > 0) {
      return _Headline(
        title: l.nowcastRainStarting(minutesTo(startIdx)),
        subtitle: l.nowcastRainStartingSub,
        icon: Icons.umbrella,
        color: const Color(0xFF818CF8),
      );
    }

    return _Headline(
      title: l.nowcastNoRain,
      subtitle: l.nowcastNoRainSub,
      icon: Icons.wb_sunny_outlined,
      color: const Color(0xFF22C55E),
    );
  }
}

class _Headline {
  const _Headline({
    required this.title,
    required this.icon,
    required this.color,
    this.subtitle,
  });
  final String title;
  final String? subtitle;
  final IconData icon;
  final Color color;
}

class _NowcastBarsPainter extends CustomPainter {
  _NowcastBarsPainter({required this.points, required this.progress});

  final List<MinutelyPoint> points;
  final double progress;

  // mm/h reference for full-height bars; light drizzle still shows a stub.
  static const double _refIntensity = 8.0;

  @override
  void paint(Canvas canvas, Size size) {
    final n = points.length;
    if (n == 0) return;
    const gap = 4.0;
    final barW = (size.width - gap * (n - 1)) / n;
    final radius = Radius.circular(barW / 2.6);

    for (var i = 0; i < n; i++) {
      final intensity = points[i].precipitationMm;
      // sqrt curve so light rain is visible without dwarfing heavy rain.
      final norm = (intensity / _refIntensity).clamp(0.0, 1.0);
      final shaped = norm <= 0 ? 0.0 : (0.10 + 0.90 * _sqrt(norm));
      final fullH = shaped * size.height;
      final h = fullH * progress;
      final x = i * (barW + gap);
      final rect = RRect.fromLTRBAndCorners(
        x,
        size.height - h,
        x + barW,
        size.height,
        topLeft: radius,
        topRight: radius,
      );

      final paint = Paint()
        ..shader = LinearGradient(
          begin: Alignment.bottomCenter,
          end: Alignment.topCenter,
          colors: intensity <= MinutelyNowcastCard._wet
              ? [const Color(0x14FFFFFF), const Color(0x0AFFFFFF)]
              : _intensityColors(intensity),
        ).createShader(Offset(x, 0) & Size(barW, size.height));
      canvas.drawRRect(rect, paint);
    }
  }

  List<Color> _intensityColors(double mmh) {
    if (mmh >= 7.6) return [const Color(0xFF7C3AED), const Color(0xFFA78BFA)]; // heavy → violet
    if (mmh >= 2.5) return [const Color(0xFF2563EB), const Color(0xFF60A5FA)]; // moderate → blue
    return [const Color(0xFF0EA5E9), const Color(0xFF7DD3FC)]; // light → sky
  }

  static double _sqrt(double v) {
    // Cheap Newton iteration — avoids importing dart:math for one call site.
    if (v <= 0) return 0;
    var x = v;
    for (var i = 0; i < 6; i++) {
      x = 0.5 * (x + v / x);
    }
    return x;
  }

  @override
  bool shouldRepaint(_NowcastBarsPainter old) =>
      old.progress != progress || old.points != points;
}

class _AxisLabels extends StatelessWidget {
  const _AxisLabels({required this.points, required this.nowLabel});
  final List<MinutelyPoint> points;
  final String nowLabel;

  @override
  Widget build(BuildContext context) {
    String label(int i) {
      if (i == 0) return nowLabel;
      final m = points[i].time.difference(points.first.time).inMinutes;
      if (m % 60 == 0) return '+${m ~/ 60}h';
      return '+$m';
    }

    const style = TextStyle(
      fontSize: 9.5,
      color: Color(0xFF64748B),
      fontFeatures: [FontFeature.tabularFigures()],
    );
    // Show first, a middle marker, and last to avoid crowding.
    final mid = points.length ~/ 2;
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(label(0), style: style),
        Text(label(mid), style: style),
        Text(label(points.length - 1), style: style),
      ],
    );
  }
}
