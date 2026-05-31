import 'package:flutter/material.dart';

/// WeatherlyX design tokens — mirror of the web's
/// `packages/config/tailwind/tokens.js`.  Kept in lockstep so a brand
/// refresh ships to both surfaces from one source of truth.
class WxTokens {
  WxTokens._();

  // ------------------------------------------------------------- spacing
  static const double space1 = 4;
  static const double space2 = 8;
  static const double space3 = 12;
  static const double space4 = 16;
  static const double space5 = 20;
  static const double space6 = 24;
  static const double space8 = 32;
  static const double space10 = 40;

  // ------------------------------------------------------------- radii
  static const double radiusXs = 6;
  static const double radiusSm = 10;
  static const double radiusMd = 14;
  static const double radiusLg = 20;
  static const double radiusXl = 28;
  static const double radius2Xl = 36;
  static const double radiusPill = 999;

  // ------------------------------------------------------------- blur sigmas
  static const double blurSubtle = 12;
  static const double blurGlass = 24;
  static const double blurHeavy = 40;

  // ------------------------------------------------------------- motion
  static const Duration durationSwift = Duration(milliseconds: 160);
  static const Duration durationFlow = Duration(milliseconds: 320);
  static const Duration durationLush = Duration(milliseconds: 620);

  static const Curve curveStandard = Cubic(0.22, 1, 0.36, 1);
  static const Curve curveDecelerate = Cubic(0.05, 0.7, 0.1, 1);
  static const Curve curveAccelerate = Cubic(0.3, 0, 0.8, 0.15);
  static const Curve curveSpring = Cubic(0.34, 1.56, 0.64, 1);

  // ------------------------------------------------------------- elevation tiers
  // Translucent surface colours composed atop the scaffold bg.  Pair the
  // alpha with `Colors.white` (dark) or `Colors.black` (light) — see
  // `Surface.tierColor` in widgets/primitives/surface.dart.
  //
  // Nudged up to match the web's "Aurora Deep" glass depth: the new `--bg`
  // (224 52% 5%) is darker, so surfaces need a touch more lift to separate
  // from the moving sky.  These approximate the effective white-over-bg alpha
  // that reproduces web `--surface-1..4`, held back slightly so panels stay
  // glassy rather than milky over the animated background.
  static const double surface1Alpha = 0.06;
  static const double surface2Alpha = 0.10;
  static const double surface3Alpha = 0.15;
  static const double surface4Alpha = 0.21;

  // ------------------------------------------------------------- borders
  static const double borderAlphaSubtle = 0.06;
  static const double borderAlphaMd = 0.10;
  static const double borderAlphaStrong = 0.18;

  // ------------------------------------------------------------- shadow opacities (glow)
  static const double glowAlpha = 0.55;
  static const double glowAlphaSm = 0.4;
}

/// Fluid text-style helpers that scale with the viewport's shortestSide.
/// Flutter doesn't have CSS `clamp()`, so we compute a t in [0..1] from
/// device width and lerp font-size between min and max.
TextStyle wxFluid({
  required BuildContext context,
  required double min,
  required double max,
  FontWeight weight = FontWeight.w400,
  double? height,
  double? letterSpacing,
  String? fontFamily,
}) {
  final w = MediaQuery.of(context).size.shortestSide;
  // Range matches the web's clamp viewport breakpoints (320..1280).
  final t = ((w - 320) / (1280 - 320)).clamp(0.0, 1.0);
  return TextStyle(
    fontFamily: fontFamily,
    fontSize: min + (max - min) * t,
    fontWeight: weight,
    height: height,
    letterSpacing: letterSpacing,
  );
}
