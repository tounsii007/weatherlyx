import 'dart:ui';

import 'package:flutter/material.dart';

import '../../core/theme/tokens.dart';

/// Elevation tier for [Surface].
enum SurfaceTier { flat, t1, t2, t3, t4 }

/// Surface — a translucent content container with elevation tiers.
///
/// Tiers are layered translucent fills atop the scaffold bg.  Use:
///   - `flat`  for grouped stats with no boxed background
///   - `t1`    for inline tiles (input bg, segmented control track)
///   - `t2`    for standard cards (the default)
///   - `t3`    for popovers and hover states
///   - `t4`    for modals and sheets
///
/// Pairs with [GlassCard] — use `GlassCard` for content that should
/// *float* over the animated weather background, `Surface` everywhere
/// else.
class Surface extends StatelessWidget {
  const Surface({
    super.key,
    required this.child,
    this.tier = SurfaceTier.t2,
    this.radius = WxTokens.radiusLg,
    this.padding = const EdgeInsets.all(WxTokens.space4),
    this.border = true,
    this.onTap,
  });

  final Widget child;
  final SurfaceTier tier;
  final double radius;
  final EdgeInsetsGeometry padding;
  final bool border;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final tint = isDark ? Colors.white : Colors.black;
    final fill = tint.withValues(alpha: _alpha(tier));
    final borderColor = tint.withValues(alpha: WxTokens.borderAlphaMd);

    final container = ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: BackdropFilter(
        filter: ImageFilter.blur(
          sigmaX: tier == SurfaceTier.flat ? 0 : WxTokens.blurSubtle,
          sigmaY: tier == SurfaceTier.flat ? 0 : WxTokens.blurSubtle,
        ),
        child: Container(
          padding: padding,
          decoration: BoxDecoration(
            color: tier == SurfaceTier.flat ? null : fill,
            borderRadius: BorderRadius.circular(radius),
            border: border && tier != SurfaceTier.flat
                ? Border.all(color: borderColor, width: 0.6)
                : null,
          ),
          child: child,
        ),
      ),
    );

    if (onTap == null) return container;
    // Wrap in Material+InkWell for ripple feedback when interactive.
    return Material(
      color: Colors.transparent,
      borderRadius: BorderRadius.circular(radius),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(radius),
        child: container,
      ),
    );
  }

  double _alpha(SurfaceTier t) {
    switch (t) {
      case SurfaceTier.flat: return 0;
      case SurfaceTier.t1:   return WxTokens.surface1Alpha;
      case SurfaceTier.t2:   return WxTokens.surface2Alpha;
      case SurfaceTier.t3:   return WxTokens.surface3Alpha;
      case SurfaceTier.t4:   return WxTokens.surface4Alpha;
    }
  }
}
