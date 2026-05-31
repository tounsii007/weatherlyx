import 'package:flutter/material.dart';

import '../../core/theme/tokens.dart';

/// SectionHeader — unified title row used between each card group in
/// the dashboard.  Eyebrow (uppercase tracked) + display-font title +
/// optional trailing action (icon button, link).
///
/// Pass [accent] (typically the current weather accent) to tint a small
/// leading dot on the eyebrow and a short rule under the title — a quiet,
/// flagship-style section marker. Additive: omit it for the plain header.
class SectionHeader extends StatelessWidget {
  const SectionHeader({
    super.key,
    required this.title,
    this.eyebrow,
    this.action,
    this.accent,
  });

  final String title;
  final String? eyebrow;
  final Widget? action;

  /// Optional weather-reactive accent. Drives a leading eyebrow dot and a
  /// short underline rule beneath the title for a subtle section marker.
  final Color? accent;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    // Theme-correct muted tone (was a hard-coded slate) so the eyebrow reads
    // correctly in both light and dark.
    final eyebrowColor = scheme.onSurfaceVariant;

    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                if (eyebrow != null) ...[
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      if (accent != null) ...[
                        Container(
                          width: 5,
                          height: 5,
                          decoration: BoxDecoration(
                            color: accent,
                            shape: BoxShape.circle,
                            boxShadow: [
                              BoxShadow(
                                color: accent!.withValues(alpha: 0.6),
                                blurRadius: 6,
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 7),
                      ],
                      Text(
                        eyebrow!.toUpperCase(),
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 1.8,
                          color: eyebrowColor,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 3),
                ],
                Text(
                  title,
                  style: const TextStyle(
                    fontFamily: 'Manrope',
                    fontSize: 19,
                    fontWeight: FontWeight.w600,
                    letterSpacing: -0.4,
                  ),
                ),
                if (accent != null) ...[
                  const SizedBox(height: 7),
                  Container(
                    width: 28,
                    height: 2.5,
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        colors: [
                          accent!.withValues(alpha: 0.9),
                          accent!.withValues(alpha: 0.0),
                        ],
                      ),
                      borderRadius: BorderRadius.circular(WxTokens.radiusPill),
                    ),
                  ),
                ],
              ],
            ),
          ),
          if (action != null) action!,
        ],
      ),
    );
  }
}
