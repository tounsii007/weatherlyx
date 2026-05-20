import 'dart:ui';

import 'package:flutter/material.dart';

import '../../core/theme/tokens.dart';

class WxSegment<T> {
  const WxSegment({required this.value, required this.label, this.icon});
  final T value;
  final String label;
  final IconData? icon;
}

/// WxSegmentedControl — single-select tab strip with an animated indicator.
///
/// The active background slides between segments using `AnimatedAlign`
/// driven by the selected index, giving the iOS-style "magic ink" feel.
/// Mirrors the web's `<SegmentedControl>` primitive.
class WxSegmentedControl<T> extends StatelessWidget {
  const WxSegmentedControl({
    super.key,
    required this.segments,
    required this.value,
    required this.onChanged,
    this.dense = false,
  });

  final List<WxSegment<T>> segments;
  final T value;
  final ValueChanged<T> onChanged;
  final bool dense;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final tint = isDark ? Colors.white : Colors.black;
    final scheme = Theme.of(context).colorScheme;
    final idx = segments.indexWhere((s) => s.value == value).clamp(0, segments.length - 1);
    final h = dense ? 32.0 : 40.0;
    final padH = dense ? 10.0 : 14.0;

    return ClipRRect(
      borderRadius: BorderRadius.circular(WxTokens.radiusPill),
      child: BackdropFilter(
        filter: ImageFilter.blur(sigmaX: WxTokens.blurSubtle, sigmaY: WxTokens.blurSubtle),
        child: Container(
          height: h,
          padding: const EdgeInsets.all(3),
          decoration: BoxDecoration(
            color: tint.withValues(alpha: WxTokens.surface1Alpha),
            borderRadius: BorderRadius.circular(WxTokens.radiusPill),
            border: Border.all(color: tint.withValues(alpha: WxTokens.borderAlphaMd), width: 0.6),
          ),
          child: LayoutBuilder(builder: (ctx, c) {
            final segWidth = c.maxWidth / segments.length;
            return Stack(
              clipBehavior: Clip.none,
              children: [
                // Animated indicator
                AnimatedPositioned(
                  duration: WxTokens.durationFlow,
                  curve: WxTokens.curveStandard,
                  left: idx * segWidth,
                  top: 0,
                  bottom: 0,
                  width: segWidth,
                  child: Container(
                    decoration: BoxDecoration(
                      color: tint.withValues(alpha: WxTokens.surface3Alpha),
                      borderRadius: BorderRadius.circular(WxTokens.radiusPill),
                      border: Border.all(color: tint.withValues(alpha: 0.12), width: 0.6),
                    ),
                  ),
                ),
                // Labels
                Row(
                  children: [
                    for (final seg in segments)
                      Expanded(
                        child: Semantics(
                          button: true,
                          selected: seg.value == value,
                          child: InkWell(
                            borderRadius: BorderRadius.circular(WxTokens.radiusPill),
                            onTap: () => onChanged(seg.value),
                            child: Padding(
                              padding: EdgeInsets.symmetric(horizontal: padH),
                              child: Row(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  if (seg.icon != null) ...[
                                    Icon(
                                      seg.icon,
                                      size: dense ? 14 : 16,
                                      color: seg.value == value
                                          ? scheme.onSurface
                                          : scheme.onSurface.withValues(alpha: 0.55),
                                    ),
                                    const SizedBox(width: 6),
                                  ],
                                  Flexible(
                                    child: Text(
                                      seg.label,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        fontSize: dense ? 12 : 13,
                                        fontWeight: FontWeight.w600,
                                        color: seg.value == value
                                            ? scheme.onSurface
                                            : scheme.onSurface.withValues(alpha: 0.55),
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ],
            );
          },),
        ),
      ),
    );
  }
}
