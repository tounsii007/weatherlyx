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
    this.glow,
    this.featured = false,
  });

  final Widget child;
  final SurfaceTier tier;
  final double radius;
  final EdgeInsetsGeometry padding;
  final bool border;
  final VoidCallback? onTap;

  /// Optional weather-reactive edge-light. When supplied, the surface gains a
  /// faint top-leading highlight (a directional sheen, as if lit from above)
  /// and — for [featured] surfaces — a soft outer glow. Tasteful by design:
  /// alphas are deliberately low so panels stay glassy in both themes. Pass
  /// the condition accent (e.g. `WeatherPalette.accent(code)`); null keeps the
  /// original neutral surface untouched (backward-compatible).
  final Color? glow;

  /// Marks a hero/featured surface — slightly lifts the edge-light and adds a
  /// soft outer glow halo (only when [glow] is also set). Additive: defaults
  /// to the original flat treatment.
  final bool featured;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final tint = isDark ? Colors.white : Colors.black;
    final fill = tint.withValues(alpha: _alpha(tier));

    // Edge-light: when a weather [glow] is supplied, warm the top-leading
    // border toward the accent so the surface reads as lit from the sky above.
    // Kept subtle (and a touch stronger in dark, where glass needs more lift).
    final hasGlow = glow != null && tier != SurfaceTier.flat;
    final edgeAlpha = featured
        ? (isDark ? 0.30 : 0.22)
        : (isDark ? 0.18 : 0.14);
    final borderColor = hasGlow
        ? Color.alphaBlend(
            glow!.withValues(alpha: edgeAlpha),
            tint.withValues(alpha: WxTokens.borderAlphaMd),
          )
        : tint.withValues(alpha: WxTokens.borderAlphaMd);

    // Featured surfaces lit by the weather palette get a soft outer halo so
    // they sit a hair proud of their neighbours — the bento's hierarchy cue.
    final boxShadow = hasGlow && featured
        ? [
            BoxShadow(
              color: glow!.withValues(alpha: isDark ? 0.16 : 0.12),
              blurRadius: 28,
              spreadRadius: -6,
              offset: const Offset(0, 6),
            ),
          ]
        : null;

    // A faint diagonal sheen pulled toward the accent in the top-leading
    // corner — only painted when a weather [glow] is present so neutral
    // surfaces stay perfectly flat.
    final sheen = hasGlow
        ? LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [
              glow!.withValues(alpha: featured ? 0.10 : 0.06),
              glow!.withValues(alpha: 0.0),
            ],
            stops: const [0.0, 0.55],
          )
        : null;

    final clipped = ClipRRect(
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
            gradient: tier == SurfaceTier.flat ? null : sheen,
            borderRadius: BorderRadius.circular(radius),
            border: border && tier != SurfaceTier.flat
                ? Border.all(color: borderColor, width: featured ? 0.8 : 0.6)
                : null,
          ),
          child: child,
        ),
      ),
    );

    // The outer glow must live *outside* the clip (a BoxShadow is drawn beyond
    // the box bounds), so wrap with a shadow-only container when needed.
    final container = boxShadow == null
        ? clipped
        : DecoratedBox(
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(radius),
              boxShadow: boxShadow,
            ),
            child: clipped,
          );

    if (onTap == null) return container;
    // Wrap in Material+InkWell for ripple feedback when interactive, plus a
    // spring press-scale so taps feel physical (Apple Weather / Linear style).
    return _PressScale(
      onTap: onTap!,
      radius: radius,
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(radius),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(radius),
          child: container,
        ),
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

/// Subtle press-scale wrapper for interactive [Surface]s.
///
/// On press-down the child settles to ~0.97 with a quick decelerate; on
/// release it springs back through [WxTokens.curveSpring] for a tasteful
/// overshoot. The InkWell underneath still owns the tap + ripple — this only
/// drives the transform. Honours reduced-motion by passing the child through
/// untouched.
class _PressScale extends StatefulWidget {
  const _PressScale({
    required this.child,
    required this.onTap,
    required this.radius,
  });

  final Widget child;
  final VoidCallback onTap;
  final double radius;

  @override
  State<_PressScale> createState() => _PressScaleState();
}

class _PressScaleState extends State<_PressScale>
    with SingleTickerProviderStateMixin {
  // Created lazily on first use so reduced-motion builds (which return the
  // child directly and never animate) don't spin up a ticker at all. Nullable
  // rather than `late final` so dispose() can skip it when it was never built —
  // touching a `late final` in dispose would force its initializer (and thus a
  // TickerMode ancestor lookup) on an already-deactivated element.
  AnimationController? _controller;

  AnimationController get _c => _controller ??= AnimationController(
        vsync: this,
        duration: WxTokens.durationSwift,
        value: 1,
        lowerBound: 0.97,
        upperBound: 1,
      );

  @override
  void dispose() {
    _controller?.dispose();
    super.dispose();
  }

  void _down() => _c.animateTo(
        0.97,
        duration: WxTokens.durationSwift,
        curve: WxTokens.curveDecelerate,
      );

  void _up() => _c.animateTo(
        1,
        duration: WxTokens.durationFlow,
        curve: WxTokens.curveSpring,
      );

  @override
  Widget build(BuildContext context) {
    final reduced = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    if (reduced) return widget.child;

    return Listener(
      onPointerDown: (_) => _down(),
      onPointerUp: (_) => _up(),
      onPointerCancel: (_) => _up(),
      child: ScaleTransition(
        scale: _c,
        child: widget.child,
      ),
    );
  }
}
