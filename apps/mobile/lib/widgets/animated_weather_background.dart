import 'dart:math';

import 'package:flutter/material.dart';

import 'weather_particles.dart';

/// Vivid, sky-true gradients for every condition code. Never "just dark or
/// light" — each is the colour of that sky: azure for clear, slate for rain,
/// violet-black for storms, soft blue-white for snow.
const _sky = <String, List<Color>>{
  'clear-day':            [Color(0xFF2E8BE6), Color(0xFFBFE3FF)],
  'clear-night':          [Color(0xFF0B1437), Color(0xFF243366)],
  'partly-cloudy-day':    [Color(0xFF3D9BE9), Color(0xFFCDE7FB)],
  'partly-cloudy-night':  [Color(0xFF131D45), Color(0xFF2A3A6B)],
  'cloudy':               [Color(0xFF6B8BB0), Color(0xFFC2D2E2)],
  'overcast':             [Color(0xFF5A6B7E), Color(0xFF9AA9B8)],
  'fog':                  [Color(0xFF9AA9B5), Color(0xFFD3DCE2)],
  'drizzle':              [Color(0xFF3E7CA8), Color(0xFF8AA1B4)],
  'rain':                 [Color(0xFF2C5A86), Color(0xFF5A6E82)],
  'heavy-rain':           [Color(0xFF1E3A5F), Color(0xFF35455C)],
  'sleet':                [Color(0xFF5E7E96), Color(0xFFB6C8D5)],
  'snow':                 [Color(0xFF9DC7E8), Color(0xFFEAF4FB)],
  'heavy-snow':           [Color(0xFFAFCEE6), Color(0xFFF3F9FD)],
  'thunderstorm':         [Color(0xFF2A2350), Color(0xFF11162E)],
  'thunderstorm-rain':    [Color(0xFF2A2A52), Color(0xFF1A2238)],
  'hail':                 [Color(0xFF4E7E94), Color(0xFFB6C8D5)],
  'tornado':              [Color(0xFF2B2E36), Color(0xFF15171C)],
  'hurricane':            [Color(0xFF3A2436), Color(0xFF161018)],
  'wind':                 [Color(0xFF4FA0B8), Color(0xFFBBD2DA)],
  'dust':                 [Color(0xFFB08A4E), Color(0xFFDCC196)],
  'haze':                 [Color(0xFFC79A5E), Color(0xFFE9CD98)],
  'unknown':              [Color(0xFF6B7E90), Color(0xFFB4C2CF)],
};

/// Hazy, glaring midday-heat sky — swapped in for a clear day when it's hot.
const _hotSky = [Color(0xFF3E9BD6), Color(0xFFFCE6A8)];

/// AnimatedWeatherBackground — a living sky that mirrors the real weather.
///
/// A condition-driven gradient sets the base, then a [CustomPainter] scene adds
/// the sun (with rotating rays + a blazing "harsh" variant when it's hot), the
/// moon and a twinkling starfield at night, and clouds drifting at depth. The
/// precipitation/fog layer is the existing [WeatherParticles] painter on top.
class AnimatedWeatherBackground extends StatefulWidget {
  const AnimatedWeatherBackground({
    super.key,
    required this.condition,
    this.temperatureC,
  });

  final String condition;
  /// Current temperature in °C. Drives the harsh-sun + heat-haze treatment on
  /// clear days (≥30°C). Null → never "hot".
  final double? temperatureC;

  @override
  State<AnimatedWeatherBackground> createState() => _ABState();
}

class _ABState extends State<AnimatedWeatherBackground>
    with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl =
      AnimationController(vsync: this, duration: const Duration(seconds: 60))..repeat();

  late final List<_Star> _stars;
  late final List<_Cloud> _clouds;

  @override
  void initState() {
    super.initState();
    final rng = Random(42); // fixed seed → stable layout across rebuilds
    _stars = List.generate(
      44,
      (_) => _Star(
        dx: rng.nextDouble(),
        dy: rng.nextDouble() * 0.55,
        r: 0.6 + rng.nextDouble() * 1.4,
        phase: rng.nextDouble(),
        speed: 0.5 + rng.nextDouble() * 1.5,
      ),
    );
    _clouds = List.generate(
      5,
      (_) => _Cloud(
        dy: 0.04 + rng.nextDouble() * 0.46,
        scale: 0.7 + rng.nextDouble() * 0.9,
        phase: rng.nextDouble(),
        speed: 0.5 + rng.nextDouble() * 0.7,
        alpha: 0.7 + rng.nextDouble() * 0.3,
      ),
    );
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduced = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    if (reduced && _ctrl.isAnimating) {
      _ctrl.stop();
    } else if (!reduced && !_ctrl.isAnimating) {
      _ctrl.repeat();
    }

    final hot = (widget.temperatureC ?? -999) >= 30;

    return Stack(
      children: [
        Positioned.fill(
          child: AnimatedBuilder(
            animation: _ctrl,
            builder: (_, __) => CustomPaint(
              painter: _SkyPainter(
                condition: widget.condition,
                hot: hot,
                t: _ctrl.value,
                stars: _stars,
                clouds: _clouds,
              ),
              size: Size.infinite,
            ),
          ),
        ),
        Positioned.fill(
          child: WeatherParticles(condition: widget.condition),
        ),
      ],
    );
  }
}

class _Star {
  const _Star({required this.dx, required this.dy, required this.r, required this.phase, required this.speed});
  final double dx, dy, r, phase, speed;
}

class _Cloud {
  const _Cloud({required this.dy, required this.scale, required this.phase, required this.speed, required this.alpha});
  final double dy, scale, phase, speed, alpha;
}

class _CloudSpec {
  const _CloudSpec(this.count, this.tint, this.speed, this.opacity);
  final int count;
  final _Tint tint;
  final double speed;
  final double opacity;
}

enum _Tint { light, grey, dark }

_CloudSpec? _cloudSpec(String c) {
  switch (c) {
    case 'partly-cloudy-day':
    case 'partly-cloudy-night':
      return const _CloudSpec(2, _Tint.light, 1.0, 0.85);
    case 'cloudy':
      return const _CloudSpec(3, _Tint.light, 1.1, 0.9);
    case 'overcast':
      return const _CloudSpec(4, _Tint.grey, 1.2, 0.9);
    case 'wind':
      return const _CloudSpec(3, _Tint.grey, 2.4, 0.8);
    case 'drizzle':
    case 'rain':
      return const _CloudSpec(3, _Tint.dark, 1.5, 0.92);
    case 'heavy-rain':
    case 'thunderstorm':
    case 'thunderstorm-rain':
    case 'hurricane':
    case 'tornado':
      return const _CloudSpec(4, _Tint.dark, 1.8, 0.95);
    case 'snow':
    case 'heavy-snow':
    case 'sleet':
    case 'hail':
      return const _CloudSpec(3, _Tint.grey, 1.2, 0.85);
    default:
      return null;
  }
}

class _SkyPainter extends CustomPainter {
  _SkyPainter({
    required this.condition,
    required this.hot,
    required this.t,
    required this.stars,
    required this.clouds,
  });

  final String condition;
  final bool hot;
  final double t;
  final List<_Star> stars;
  final List<_Cloud> clouds;

  bool get _night => condition == 'clear-night' || condition == 'partly-cloudy-night';
  bool get _sun => condition == 'clear-day' || condition == 'partly-cloudy-day';
  bool get _harsh => _sun && hot;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;

    // 1. Base sky gradient (gentle drift for life).
    final colors = _harsh ? _hotSky : (_sky[condition] ?? _sky['unknown']!);
    final drift = Alignment(sin(t * 2 * pi) * 0.25, -0.85 + cos(t * 2 * pi) * 0.12);
    canvas.drawRect(
      rect,
      Paint()
        ..shader = LinearGradient(begin: drift, end: Alignment.bottomRight, colors: colors)
            .createShader(rect),
    );

    // 2. Night sky.
    if (_night) {
      _paintStars(canvas, size);
      _paintMoon(canvas, size);
    }

    // 3. Sun (behind clouds so partly-cloudy reads correctly).
    if (_sun) _paintSun(canvas, size);

    // 4. Drifting clouds.
    final spec = _cloudSpec(condition);
    if (spec != null) _paintClouds(canvas, size, spec);

    // 5. Horizon shadow.
    canvas.drawRect(
      Rect.fromLTWH(0, size.height * 0.66, size.width, size.height * 0.34),
      Paint()
        ..shader = LinearGradient(
          begin: Alignment.bottomCenter,
          end: Alignment.topCenter,
          colors: [Colors.black.withValues(alpha: 0.16), Colors.black.withValues(alpha: 0)],
        ).createShader(Rect.fromLTWH(0, size.height * 0.66, size.width, size.height * 0.34)),
    );
  }

  void _paintStars(Canvas canvas, Size size) {
    for (final s in stars) {
      final twinkle = 0.25 + 0.65 * (0.5 + 0.5 * sin(t * 2 * pi * s.speed + s.phase * 2 * pi));
      canvas.drawCircle(
        Offset(s.dx * size.width, s.dy * size.height),
        s.r,
        Paint()..color = Colors.white.withValues(alpha: twinkle),
      );
    }
  }

  void _paintMoon(Canvas canvas, Size size) {
    final c = Offset(size.width * 0.8, size.height * 0.16);
    final r = size.shortestSide * 0.07;
    // glow
    final glowShader = RadialGradient(
      colors: [
        const Color(0xFFE2E8F0).withValues(alpha: 0.45),
        const Color(0xFF94A3B8).withValues(alpha: 0),
      ],
    ).createShader(Rect.fromCircle(center: c, radius: r * 2.4));
    canvas.drawCircle(
      c,
      r * 2.4,
      Paint()
        ..shader = glowShader
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 12),
    );
    // disc
    const discGradient = RadialGradient(
      center: Alignment(-0.3, -0.3),
      colors: [Color(0xFFF8FAFC), Color(0xFFCBD5E1), Color(0xFF94A3B8)],
    );
    canvas.drawCircle(
      c,
      r,
      Paint()..shader = discGradient.createShader(Rect.fromCircle(center: c, radius: r)),
    );
  }

  void _paintSun(Canvas canvas, Size size) {
    final c = Offset(size.width * 0.8, size.height * 0.16);
    final r = size.shortestSide * (_harsh ? 0.11 : 0.075);
    final pulse = 1 + 0.06 * sin(t * 2 * pi * (_harsh ? 3 : 2));

    // glow halo
    final haloRadius = r * 3.2 * pulse;
    final haloShader = RadialGradient(
      colors: [
        (_harsh ? const Color(0xFFFFFFFF) : const Color(0xFFFFF9E0))
            .withValues(alpha: _harsh ? 0.85 : 0.6),
        const Color(0xFFFFD24A).withValues(alpha: 0),
      ],
    ).createShader(Rect.fromCircle(center: c, radius: haloRadius));
    canvas.drawCircle(
      c,
      haloRadius,
      Paint()
        ..shader = haloShader
        ..maskFilter = MaskFilter.blur(BlurStyle.normal, _harsh ? 22 : 14),
    );

    // rotating rays
    final rayCount = _harsh ? 28 : 20;
    final rayColor = (_harsh ? const Color(0xFFFFFFFF) : const Color(0xFFFFEFC0))
        .withValues(alpha: _harsh ? 0.5 : 0.35);
    final rayPaint = Paint()
      ..color = rayColor
      ..strokeWidth = _harsh ? 2.4 : 1.8
      ..strokeCap = StrokeCap.round;
    final base = t * 2 * pi; // one slow rotation per loop
    final inner = r * 1.35;
    final outer = r * (2.0 + 0.12 * sin(t * 2 * pi * 2));
    for (var i = 0; i < rayCount; i++) {
      final a = base + i * (2 * pi / rayCount);
      canvas.drawLine(
        c + Offset(cos(a), sin(a)) * inner,
        c + Offset(cos(a), sin(a)) * outer,
        rayPaint,
      );
    }

    // disc
    canvas.drawCircle(
      c,
      r,
      Paint()
        ..shader = RadialGradient(
          colors: _harsh
              ? const [Color(0xFFFFFFFF), Color(0xFFFFF3D6), Color(0xFFFFD86B)]
              : const [Color(0xFFFFFDF5), Color(0xFFFFE9A8), Color(0xFFFFD24A)],
        ).createShader(Rect.fromCircle(center: c, radius: r)),
    );
  }

  void _paintClouds(Canvas canvas, Size size, _CloudSpec spec) {
    final fill = switch (spec.tint) {
      _Tint.dark => const Color(0xFF475569),
      _Tint.grey => const Color(0xFFCBD5E1),
      _Tint.light => Colors.white,
    };
    final n = min(spec.count, clouds.length);
    for (var i = 0; i < n; i++) {
      final cl = clouds[i];
      // drift left→right, wrapping with a margin so clouds never pop.
      final p = (cl.phase + t * cl.speed * spec.speed) % 1.3;
      final x = (p * 1.3 - 0.15) * size.width;
      final y = cl.dy * size.height;
      _drawCloud(
        canvas,
        Offset(x, y),
        size.shortestSide * 0.16 * cl.scale,
        fill.withValues(alpha: cl.alpha * spec.opacity),
      );
    }
  }

  void _drawCloud(Canvas canvas, Offset at, double w, Color color) {
    final paint = Paint()
      ..color = color
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 10);
    final h = w * 0.42;
    // three overlapping lobes read as a soft cloud.
    canvas.drawCircle(at + Offset(0, h * 0.2), h * 0.7, paint);
    canvas.drawCircle(at + Offset(w * 0.34, -h * 0.05), h * 0.95, paint);
    canvas.drawCircle(at + Offset(w * 0.72, h * 0.18), h * 0.72, paint);
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(at.dx - h * 0.2, at.dy + h * 0.25, w * 1.1, h * 0.6),
        Radius.circular(h),
      ),
      paint,
    );
  }

  @override
  bool shouldRepaint(_SkyPainter old) =>
      old.t != t || old.condition != condition || old.hot != hot;
}
