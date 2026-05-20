import 'package:flutter/material.dart';

import '../../core/theme/tokens.dart';

enum PillTone { neutral, primary, weather, success, warning, danger, info }

/// Pill — compact label / badge for tags, statuses, and metadata.
///
/// Tones map to semantic colours.  When `tone` is `weather`, the caller
/// passes a `weatherAccent` so the pill picks up the dynamic palette
/// instead of using a hardcoded primary.
class Pill extends StatelessWidget {
  const Pill({
    super.key,
    required this.child,
    this.tone = PillTone.neutral,
    this.weatherAccent,
    this.icon,
    this.dense = false,
  });

  final Widget child;
  final PillTone tone;
  final Color? weatherAccent;
  final Widget? icon;
  final bool dense;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final tint = _tint(scheme);
    final padV = dense ? 4.0 : 6.0;
    final padH = dense ? 8.0 : 12.0;

    return Container(
      padding: EdgeInsets.symmetric(vertical: padV, horizontal: padH),
      decoration: BoxDecoration(
        color: tint.withValues(alpha: 0.15),
        borderRadius: BorderRadius.circular(WxTokens.radiusPill),
        border: Border.all(color: tint.withValues(alpha: 0.35), width: 0.6),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            IconTheme.merge(
              data: IconThemeData(size: dense ? 12 : 14, color: tint),
              child: icon!,
            ),
            const SizedBox(width: 6),
          ],
          DefaultTextStyle.merge(
            style: TextStyle(
              color: tint,
              fontSize: dense ? 11 : 12.5,
              fontWeight: FontWeight.w600,
              letterSpacing: 0.2,
            ),
            child: child,
          ),
        ],
      ),
    );
  }

  Color _tint(ColorScheme s) {
    switch (tone) {
      case PillTone.primary: return s.primary;
      case PillTone.weather: return weatherAccent ?? s.primary;
      case PillTone.success: return const Color(0xFF22C55E);
      case PillTone.warning: return const Color(0xFFF59E0B);
      case PillTone.danger:  return const Color(0xFFEF4444);
      case PillTone.info:    return const Color(0xFF38BDF8);
      case PillTone.neutral: return s.onSurface.withValues(alpha: 0.75);
    }
  }
}
