import 'dart:math';

import 'package:flutter/material.dart';

import 'weather_particles.dart';

const _gradients = <String, List<Color>>{
  'clear-day':            [Color(0xFF60A5FA), Color(0xFFFEF3C7)],
  'clear-night':          [Color(0xFF1E1B4B), Color(0xFF0F172A)],
  'partly-cloudy-day':    [Color(0xFF38BDF8), Color(0xFFE2E8F0)],
  'partly-cloudy-night':  [Color(0xFF1E3A8A), Color(0xFF334155)],
  'cloudy':               [Color(0xFF94A3B8), Color(0xFFCBD5E1)],
  'overcast':             [Color(0xFF64748B), Color(0xFF94A3B8)],
  'fog':                  [Color(0xFFCBD5E1), Color(0xFFE2E8F0)],
  'drizzle':              [Color(0xFF0EA5E9), Color(0xFF94A3B8)],
  'rain':                 [Color(0xFF0369A1), Color(0xFF475569)],
  'heavy-rain':           [Color(0xFF1E1B4B), Color(0xFF0F172A)],
  'snow':                 [Color(0xFFBAE6FD), Color(0xFFF8FAFC)],
  'thunderstorm':         [Color(0xFF4C1D95), Color(0xFF0F172A)],
  'unknown':              [Color(0xFF64748B), Color(0xFF94A3B8)],
};

class AnimatedWeatherBackground extends StatefulWidget {
  const AnimatedWeatherBackground({super.key, required this.condition});
  final String condition;

  @override
  State<AnimatedWeatherBackground> createState() => _ABState();
}

class _ABState extends State<AnimatedWeatherBackground> with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl =
      AnimationController(vsync: this, duration: const Duration(seconds: 30))..repeat();

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colors = _gradients[widget.condition] ?? _gradients['unknown']!;
    return Stack(
      children: [
        // Gradient + glow blob — the existing painter
        Positioned.fill(
          child: AnimatedBuilder(
            animation: _ctrl,
            builder: (_, __) {
              return CustomPaint(
                painter: _GradientPainter(colors: colors, t: _ctrl.value),
                size: MediaQuery.of(context).size,
              );
            },
          ),
        ),
        // Particle overlay (rain, snow, sleet, fog, thunderstorm flash)
        Positioned.fill(
          child: WeatherParticles(condition: widget.condition),
        ),
      ],
    );
  }
}

class _GradientPainter extends CustomPainter {
  _GradientPainter({required this.colors, required this.t});
  final List<Color> colors;
  final double t;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final shifted = Alignment(sin(t * 2 * pi) * 0.4, -0.7 + cos(t * 2 * pi) * 0.2);
    final shader = LinearGradient(
      begin: shifted,
      end: Alignment.bottomRight,
      colors: colors,
    ).createShader(rect);
    canvas.drawRect(rect, Paint()..shader = shader);
    // soft glow blob
    canvas.drawCircle(
      Offset(size.width * (0.3 + sin(t * 2 * pi) * 0.05), size.height * 0.2),
      size.width * 0.5,
      Paint()
        ..color = Colors.white.withValues(alpha: 0.10)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 80),
    );
  }

  @override
  bool shouldRepaint(_GradientPainter old) => old.t != t || old.colors != colors;
}
