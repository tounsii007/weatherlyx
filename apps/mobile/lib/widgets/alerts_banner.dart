import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../core/theme/tokens.dart';
import '../data/models/weather.dart';
import '../l10n/gen/app_localizations.dart';

/// AlertsBanner — inline severe-weather warning above the dashboard, fed by the
/// `alerts[]` bundled in the weather payload (NOAA / DWD / Meteoalarm via the
/// backend ingest worker). Mirrors the web `ActiveAlertsBanner`: shows the most
/// severe active alert, dismissible, with a "+N more" affordance.
class AlertsBanner extends StatefulWidget {
  const AlertsBanner({super.key, required this.alerts});

  final List<WeatherAlert> alerts;

  static const _minSeverity = {'moderate', 'severe', 'extreme'};

  static bool hasShowable(List<WeatherAlert> alerts) =>
      alerts.any((a) => _minSeverity.contains(a.severity));

  @override
  State<AlertsBanner> createState() => _AlertsBannerState();
}

class _AlertsBannerState extends State<AlertsBanner> {
  final Set<String> _dismissed = {};

  @override
  Widget build(BuildContext context) {
    final l = AppL.of(context);
    final candidates = widget.alerts
        .where((a) => AlertsBanner._minSeverity.contains(a.severity) && !_dismissed.contains(a.id))
        .toList(growable: false);
    if (candidates.isEmpty) return const SizedBox.shrink();

    final top = candidates.first;
    final chrome = _chromeFor(top.severity);
    final othersCount = widget.alerts.length - 1;

    return Container(
      margin: const EdgeInsets.only(bottom: WxTokens.space3),
      decoration: BoxDecoration(
        color: chrome.bg,
        borderRadius: BorderRadius.circular(WxTokens.radiusLg),
        border: Border.all(color: chrome.border, width: 0.8),
        boxShadow: chrome.loud
            ? [
                BoxShadow(
                  color: chrome.fg.withValues(alpha: 0.35),
                  blurRadius: 28,
                  offset: const Offset(0, 8),
                ),
              ]
            : null,
      ),
      child: Padding(
        padding: const EdgeInsets.all(WxTokens.space4),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Pulsing warning glyph for the loud severities.
            _GlyphRing(color: chrome.fg, pulse: chrome.loud),
            const SizedBox(width: WxTokens.space3),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    top.headline,
                    style: TextStyle(
                      fontFamily: 'Manrope',
                      fontSize: 15.5,
                      fontWeight: FontWeight.w600,
                      height: 1.2,
                      color: chrome.fg,
                    ),
                  ),
                  if (top.areas.isNotEmpty) ...[
                    const SizedBox(height: 2),
                    Text(
                      top.areas.take(3).join(' · '),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 11.5, color: chrome.fg.withValues(alpha: 0.8)),
                    ),
                  ],
                  if (top.body.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(
                      top.body,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 12.5, height: 1.35, color: chrome.fg.withValues(alpha: 0.9)),
                    ),
                  ],
                  if (othersCount > 0) ...[
                    const SizedBox(height: 4),
                    Text(
                      l.alertsMore(othersCount),
                      style: TextStyle(fontSize: 11, color: chrome.fg.withValues(alpha: 0.7)),
                    ),
                  ],
                ],
              ),
            ),
            IconButton(
              onPressed: () => setState(() => _dismissed.add(top.id)),
              iconSize: 18,
              color: chrome.fg,
              visualDensity: VisualDensity.compact,
              tooltip: l.alertsDismiss,
              icon: const Icon(Icons.close),
            ),
          ],
        ),
      ),
    ).animate().fadeIn(duration: 360.ms).moveY(begin: -8, end: 0, curve: WxTokens.curveStandard);
  }

  _AlertChrome _chromeFor(String severity) {
    switch (severity) {
      case 'extreme':
        return const _AlertChrome(
          bg: Color(0xE6DC2626),
          border: Color(0x66EF4444),
          fg: Colors.white,
          loud: true,
        );
      case 'severe':
        return _AlertChrome(
          bg: const Color(0xFFEF4444).withValues(alpha: 0.16),
          border: const Color(0xFFEF4444).withValues(alpha: 0.4),
          fg: const Color(0xFFFCA5A5),
          loud: true,
        );
      case 'moderate':
        return _AlertChrome(
          bg: const Color(0xFFF59E0B).withValues(alpha: 0.16),
          border: const Color(0xFFF59E0B).withValues(alpha: 0.4),
          fg: const Color(0xFFFCD34D),
          loud: false,
        );
      default:
        return _AlertChrome(
          bg: const Color(0xFF38BDF8).withValues(alpha: 0.14),
          border: const Color(0xFF38BDF8).withValues(alpha: 0.35),
          fg: const Color(0xFF7DD3FC),
          loud: false,
        );
    }
  }
}

class _AlertChrome {
  const _AlertChrome({
    required this.bg,
    required this.border,
    required this.fg,
    required this.loud,
  });
  final Color bg;
  final Color border;
  final Color fg;
  final bool loud;
}

class _GlyphRing extends StatelessWidget {
  const _GlyphRing({required this.color, required this.pulse});
  final Color color;
  final bool pulse;

  @override
  Widget build(BuildContext context) {
    final ring = Container(
      width: 36,
      height: 36,
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.16),
        shape: BoxShape.circle,
      ),
      child: Icon(Icons.warning_amber_rounded, size: 19, color: color),
    );
    if (!pulse) return ring;
    return ring
        .animate(onPlay: (c) => c.repeat())
        .fadeIn()
        .then()
        .scaleXY(begin: 1, end: 1.08, duration: 900.ms, curve: Curves.easeInOut)
        .then()
        .scaleXY(begin: 1.08, end: 1, duration: 900.ms, curve: Curves.easeInOut);
  }
}
