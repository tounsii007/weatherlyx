import 'dart:math';

import 'package:flutter/material.dart';

/// WeatherParticles — full-bleed particle layer driven by the current
/// weather condition.  Mirrors the web's `WeatherParticles` Canvas widget
/// 1:1 in behaviour:
///
///   - rain / drizzle / heavy-rain → angled blue-white streaks
///   - thunderstorm / thunderstorm-rain → rain + occasional white flash
///   - snow / heavy-snow → soft white dots with horizontal wobble
///   - sleet / hail → short angled lines
///   - fog / haze / dust → slow horizontal radial-gradient wisps
///   - everything else → empty (gradient only)
///
/// Runs as a single `CustomPainter` redraw per AnimationController tick,
/// keeping frame cost flat regardless of particle count.  Respects the
/// platform's reduced-motion preference: when set, particles render a
/// single frozen frame so texture is preserved without movement.
class WeatherParticles extends StatefulWidget {
  const WeatherParticles({super.key, required this.condition});
  final String condition;

  @override
  State<WeatherParticles> createState() => _WeatherParticlesState();
}

class _WeatherParticlesState extends State<WeatherParticles>
    with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl;
  final _rng = Random();
  List<_Particle> _ps = const [];
  Size? _size;
  _Profile? _profile;

  // Lightning state — only ticks when profile.lightning is true.
  double _lightningT = 0;
  int _nextLightningAt = 0;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 30),
    );
    _profile = _profileFor(widget.condition);
    if (_profile != null) _ctrl.repeat();
  }

  @override
  void didUpdateWidget(covariant WeatherParticles old) {
    super.didUpdateWidget(old);
    if (old.condition != widget.condition) {
      _profile = _profileFor(widget.condition);
      _ps = const [];
      if (_profile != null) {
        if (!_ctrl.isAnimating) _ctrl.repeat();
      } else {
        _ctrl.stop();
      }
    }
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  void _seed(Size s) {
    if (_profile == null) return;
    final n = _profile!.density(s.width, s.height);
    _ps = List.generate(n, (_) => _spawn(_profile!, s, _rng));
    _size = s;
  }

  @override
  Widget build(BuildContext context) {
    if (_profile == null) return const SizedBox.shrink();
    return LayoutBuilder(builder: (ctx, c) {
      final s = Size(c.maxWidth, c.maxHeight);
      if (_size != s || _ps.isEmpty) _seed(s);
      final reduced = MediaQuery.of(context).disableAnimations;

      return IgnorePointer(
        child: AnimatedBuilder(
          animation: _ctrl,
          builder: (_, __) {
            if (!reduced) _step(s);
            return CustomPaint(
              size: s,
              painter: _Painter(
                particles: _ps,
                lightningAlpha: _lightningT > 0 ? (_lightningT / 120) * 0.35 : 0,
              ),
            );
          },
        ),
      );
    },);
  }

  void _step(Size s) {
    final profile = _profile!;
    final now = DateTime.now().millisecondsSinceEpoch;

    // Particles
    for (final p in _ps) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.wobble) p.x += sin((now + p.seed) / 600) * 0.4;
      if (p.kind == _Kind.fog) {
        if (p.x > s.width + 80) p.x = -80;
      } else if (p.y > s.height + 12) {
        final next = _spawn(profile, s, _rng);
        p
          ..x = next.x
          ..y = -12
          ..vx = next.vx
          ..vy = next.vy
          ..size = next.size
          ..alpha = next.alpha;
      }
    }

    // Lightning
    if (profile.lightning) {
      _lightningT -= 16;
      if (_lightningT <= 0 && now > _nextLightningAt) {
        _lightningT = 120;
        _nextLightningAt = now + 5000 + _rng.nextInt(7000);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Internal — particle types, profiles, drawing
// ---------------------------------------------------------------------------

enum _Kind { rain, snow, sleet, fog }

class _Particle {
  _Particle({
    required this.kind,
    required this.x,
    required this.y,
    required this.vx,
    required this.vy,
    required this.size,
    required this.alpha,
    required this.wobble,
    required this.seed,
  });
  final _Kind kind;
  double x, y, vx, vy, size, alpha;
  final bool wobble;
  final int seed;
}

class _Profile {
  const _Profile({required this.kind, required this.density, this.lightning = false});
  final _Kind kind;
  final int Function(double w, double h) density;
  final bool lightning;
}

_Profile? _profileFor(String code) {
  switch (code) {
    case 'drizzle':
      return _Profile(kind: _Kind.rain, density: (w, h) => (w * h / 18000).round());
    case 'rain':
      return _Profile(kind: _Kind.rain, density: (w, h) => (w * h / 9500).round());
    case 'heavy-rain':
      return _Profile(kind: _Kind.rain, density: (w, h) => (w * h / 6500).round());
    case 'thunderstorm-rain':
      return _Profile(
        kind: _Kind.rain,
        density: (w, h) => (w * h / 7000).round(),
        lightning: true,
      );
    case 'thunderstorm':
      return _Profile(
        kind: _Kind.rain,
        density: (w, h) => (w * h / 12000).round(),
        lightning: true,
      );
    case 'snow':
      return _Profile(kind: _Kind.snow, density: (w, h) => (w * h / 11000).round());
    case 'heavy-snow':
      return _Profile(kind: _Kind.snow, density: (w, h) => (w * h / 7500).round());
    case 'sleet':
    case 'hail':
      return _Profile(kind: _Kind.sleet, density: (w, h) => (w * h / 10500).round());
    case 'fog':
    case 'haze':
    case 'dust':
      return _Profile(kind: _Kind.fog, density: (w, h) => (w * h / 60000).round());
    default:
      return null;
  }
}

_Particle _spawn(_Profile profile, Size s, Random rng) {
  switch (profile.kind) {
    case _Kind.rain:
      return _Particle(
        kind: _Kind.rain,
        x: rng.nextDouble() * s.width,
        y: -rng.nextDouble() * s.height * 0.5,
        vx: 0.6 + rng.nextDouble() * 0.4,
        vy: 7 + rng.nextDouble() * 5,
        size: 8 + rng.nextDouble() * 8,
        alpha: 0.35 + rng.nextDouble() * 0.35,
        wobble: false,
        seed: rng.nextInt(1000),
      );
    case _Kind.snow:
      return _Particle(
        kind: _Kind.snow,
        x: rng.nextDouble() * s.width,
        y: -rng.nextDouble() * s.height * 0.5,
        vx: -0.2 + rng.nextDouble() * 0.4,
        vy: 0.6 + rng.nextDouble() * 1.2,
        size: 1.4 + rng.nextDouble() * 2.4,
        alpha: 0.5 + rng.nextDouble() * 0.4,
        wobble: true,
        seed: rng.nextInt(1000),
      );
    case _Kind.sleet:
      return _Particle(
        kind: _Kind.sleet,
        x: rng.nextDouble() * s.width,
        y: -rng.nextDouble() * s.height * 0.5,
        vx: 0.4 + rng.nextDouble() * 0.5,
        vy: 4 + rng.nextDouble() * 3,
        size: 4 + rng.nextDouble() * 3,
        alpha: 0.45 + rng.nextDouble() * 0.3,
        wobble: false,
        seed: rng.nextInt(1000),
      );
    case _Kind.fog:
      return _Particle(
        kind: _Kind.fog,
        x: -50 + rng.nextDouble() * (s.width + 100),
        y: rng.nextDouble() * s.height,
        vx: 0.15 + rng.nextDouble() * 0.3,
        vy: 0,
        size: 80 + rng.nextDouble() * 140,
        alpha: 0.05 + rng.nextDouble() * 0.08,
        wobble: false,
        seed: rng.nextInt(1000),
      );
  }
}

class _Painter extends CustomPainter {
  _Painter({required this.particles, required this.lightningAlpha});
  final List<_Particle> particles;
  final double lightningAlpha;

  @override
  void paint(Canvas canvas, Size size) {
    for (final p in particles) {
      _drawParticle(canvas, p);
    }
    if (lightningAlpha > 0) {
      canvas.drawRect(
        Offset.zero & size,
        Paint()..color = Colors.white.withValues(alpha: lightningAlpha),
      );
    }
  }

  void _drawParticle(Canvas canvas, _Particle p) {
    switch (p.kind) {
      case _Kind.rain:
        final paint = Paint()
          ..color = const Color(0xFFB4D2FF).withValues(alpha: p.alpha)
          ..strokeWidth = 1;
        canvas.drawLine(
          Offset(p.x, p.y),
          Offset(p.x + p.vx * 1.4, p.y + p.size),
          paint,
        );
        break;
      case _Kind.snow:
        canvas.drawCircle(
          Offset(p.x, p.y),
          p.size,
          Paint()..color = Colors.white.withValues(alpha: p.alpha),
        );
        break;
      case _Kind.sleet:
        final paint = Paint()
          ..color = const Color(0xFFE6EEFA).withValues(alpha: p.alpha)
          ..strokeWidth = 1.4;
        canvas.drawLine(
          Offset(p.x, p.y),
          Offset(p.x + p.vx * 2, p.y + p.size),
          paint,
        );
        break;
      case _Kind.fog:
        final g = RadialGradient(
          colors: [
            Colors.white.withValues(alpha: p.alpha),
            Colors.white.withValues(alpha: 0),
          ],
        );
        final rect = Rect.fromCircle(center: Offset(p.x, p.y), radius: p.size);
        canvas.drawCircle(
          Offset(p.x, p.y),
          p.size,
          Paint()..shader = g.createShader(rect),
        );
        break;
    }
  }

  @override
  bool shouldRepaint(_Painter old) => true;
}
