import 'package:flutter/material.dart';

import 'tokens.dart';

/// WeatherlyX theme — "Aurora Deep" palette.
///
/// Dark-first, glassmorphism-friendly.  Surface elevation is handled at the
/// widget level via the [Surface] primitive rather than via baked-in
/// elevation values on Material's CardTheme, because the app composes
/// translucent layers over a moving weather background and Material's
/// physical-shadow model fights with that aesthetic.
///
/// Every colour below is a precise HSL→RGB conversion of the web's design
/// tokens (apps/web/app/globals.css :root + .light, mirrored in
/// packages/config/tailwind/tokens.js) so the two surfaces match exactly.
class AppTheme {
  static ThemeData dark() => _theme(brightness: Brightness.dark);
  static ThemeData light() => _theme(brightness: Brightness.light);

  static ThemeData _theme({required Brightness brightness}) {
    final isDark = brightness == Brightness.dark;
    final c = isDark ? _AuroraDark.colors : _AuroraLight.colors;
    final scheme = ColorScheme(
      brightness: brightness,
      // --primary / --primary-fg
      primary: c.primary,
      onPrimary: c.primaryFg,
      // --accent drives the secondary slot (chips, selection tints)
      secondary: c.accent,
      onSecondary: c.primaryFg,
      // --info as a distinct tertiary accent
      tertiary: c.info,
      onTertiary: c.primaryFg,
      // --danger
      error: c.danger,
      onError: isDark ? c.bg : Colors.white,
      // --bg / --card / --fg
      surface: c.bg,
      onSurface: c.fg,
      // tints + variants mapped to the muted/surface tiers
      surfaceContainerHighest: c.surface4,
      surfaceContainerHigh: c.surface3,
      surfaceContainer: c.surface2,
      surfaceContainerLow: c.surface1,
      surfaceContainerLowest: c.card,
      onSurfaceVariant: c.mutedFg,
      // --border maps to outline; muted to its subtler variant
      outline: c.border,
      outlineVariant: c.muted,
    );

    final textTheme = _baseTextTheme.apply(
      bodyColor: c.fg,
      displayColor: c.fg,
    );

    return ThemeData(
      useMaterial3: true,
      brightness: brightness,
      colorScheme: scheme,
      textTheme: textTheme,
      // --bg from the matching block.
      scaffoldBackgroundColor: c.bg,
      appBarTheme: AppBarTheme(
        backgroundColor: Colors.transparent,
        scrolledUnderElevation: 0,
        elevation: 0,
        centerTitle: false,
        foregroundColor: c.fg,
        titleTextStyle: TextStyle(
          fontFamily: 'Manrope',
          fontWeight: FontWeight.w600,
          fontSize: 19,
          letterSpacing: -0.4,
          color: c.fg,
        ),
        iconTheme: IconThemeData(
          color: c.mutedFg,
          size: 22,
        ),
      ),
      cardTheme: CardThemeData(
        // Web `.glass` composites `--card` at ~58% over the moving sky; mirror
        // that translucency so cards read as glass on both surfaces.  Light
        // cards stay solid white (--card = 0 0% 100%) to match the web.
        color: isDark
            ? c.card.withValues(alpha: 0.58)
            : c.card,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(WxTokens.radiusLg),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          shape: const StadiumBorder(),
          padding:
              const EdgeInsets.symmetric(horizontal: 22, vertical: 14),
          textStyle: const TextStyle(
            fontFamily: 'Manrope',
            fontWeight: FontWeight.w600,
            fontSize: 14,
            letterSpacing: 0.1,
          ),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          shape: const StadiumBorder(),
        ),
      ),
      iconButtonTheme: IconButtonThemeData(
        style: IconButton.styleFrom(
          shape: const CircleBorder(),
          padding: const EdgeInsets.all(10),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: false,
        contentPadding:
            const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(WxTokens.radiusPill),
          borderSide: BorderSide(color: scheme.outline),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(WxTokens.radiusPill),
          borderSide: BorderSide(color: scheme.outline),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(WxTokens.radiusPill),
          borderSide: BorderSide(color: scheme.primary, width: 1.5),
        ),
      ),
      dialogTheme: DialogThemeData(
        // surface-2 tier (web --surface-2) reads as a raised sheet.
        backgroundColor: c.surface2,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(WxTokens.radiusXl),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: isDark ? c.surface3 : c.fg,
        contentTextStyle: TextStyle(color: isDark ? c.fg : c.bg),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(WxTokens.radiusMd),
        ),
        behavior: SnackBarBehavior.floating,
      ),
      bottomNavigationBarTheme: BottomNavigationBarThemeData(
        backgroundColor: isDark ? c.surface2 : c.card,
        selectedItemColor: c.primary,
        unselectedItemColor: c.mutedFg,
        type: BottomNavigationBarType.fixed,
        showUnselectedLabels: false,
      ),
      dividerTheme: DividerThemeData(
        color: scheme.onSurface.withValues(alpha: 0.07),
        thickness: 1,
        space: 1,
      ),
      progressIndicatorTheme: ProgressIndicatorThemeData(
        color: scheme.primary,
        circularTrackColor: scheme.onSurface.withValues(alpha: 0.10),
      ),
      sliderTheme: SliderThemeData(
        activeTrackColor: scheme.primary,
        inactiveTrackColor: scheme.onSurface.withValues(alpha: 0.12),
        thumbColor: scheme.primary,
        overlayColor: scheme.primary.withValues(alpha: 0.18),
      ),
      pageTransitionsTheme: const PageTransitionsTheme(
        builders: {
          TargetPlatform.android: _WxPageTransitionsBuilder(),
          TargetPlatform.iOS: _WxPageTransitionsBuilder(),
          TargetPlatform.fuchsia: _WxPageTransitionsBuilder(),
        },
      ),
    );
  }

  /// Shared type ramp — colours are applied per-brightness via `.apply()` so
  /// the same metrics serve light + dark.
  static const TextTheme _baseTextTheme = TextTheme(
    // Hero numbers (current temperature)
    displayLarge: TextStyle(
      fontFamily: 'Manrope',
      fontWeight: FontWeight.w200,
      fontSize: 96,
      height: 0.95,
      letterSpacing: -4,
    ),
    displayMedium: TextStyle(
      fontFamily: 'Manrope',
      fontWeight: FontWeight.w300,
      fontSize: 56,
      height: 1.0,
      letterSpacing: -2,
    ),
    // Section headers ("Forecast", "Compare")
    headlineLarge: TextStyle(
      fontFamily: 'Manrope',
      fontWeight: FontWeight.w600,
      fontSize: 26,
      letterSpacing: -0.6,
    ),
    headlineMedium: TextStyle(
      fontFamily: 'Manrope',
      fontWeight: FontWeight.w600,
      fontSize: 20,
      letterSpacing: -0.4,
    ),
    // Card titles
    titleLarge: TextStyle(
      fontFamily: 'Manrope',
      fontWeight: FontWeight.w600,
      fontSize: 17,
      letterSpacing: -0.2,
    ),
    titleMedium: TextStyle(
      fontWeight: FontWeight.w600,
      fontSize: 15,
      letterSpacing: 0.1,
    ),
    // Body text
    bodyLarge: TextStyle(fontSize: 15, height: 1.45),
    bodyMedium: TextStyle(fontSize: 14, height: 1.45),
    bodySmall: TextStyle(fontSize: 12.5, height: 1.4),
    // Eyebrow tracked labels (rendered in caps at the call site)
    labelSmall: TextStyle(
      fontSize: 11,
      fontWeight: FontWeight.w700,
      letterSpacing: 1.6,
    ),
  );
}

/// Aurora Deep — exact HSL→RGB conversions of the design tokens.
///
/// Each field below carries the inline HSL triplet it was converted from so a
/// reviewer can re-run the maths.  See the web source of truth at
/// apps/web/app/globals.css.
@immutable
class _AuroraColors {
  const _AuroraColors({
    required this.bg,
    required this.fg,
    required this.muted,
    required this.mutedFg,
    required this.card,
    required this.cardFg,
    required this.border,
    required this.surface1,
    required this.surface2,
    required this.surface3,
    required this.surface4,
    required this.primary,
    required this.primaryFg,
    required this.accent,
    required this.info,
    required this.danger,
    required this.warning,
    required this.success,
    required this.ring,
  });

  final Color bg;
  final Color fg;
  final Color muted;
  final Color mutedFg;
  final Color card;
  final Color cardFg;
  final Color border;
  final Color surface1;
  final Color surface2;
  final Color surface3;
  final Color surface4;
  final Color primary;
  final Color primaryFg;
  final Color accent;
  final Color info;
  final Color danger;
  final Color warning;
  final Color success;
  final Color ring;
}

/// Dark block — globals.css `:root`.
class _AuroraDark {
  _AuroraDark._();
  static const colors = _AuroraColors(
    bg:        Color(0xFF060A13), // 224 52% 5%
    fg:        Color(0xFFF8FAFC), // 213 44% 98%
    muted:     Color(0xFF30394B), // 220 22% 24%
    mutedFg:   Color(0xFF99A9C2), // 217 25% 68%
    card:      Color(0xFF101728), // 223 42% 11%
    cardFg:    Color(0xFFF8FAFC), // 213 44% 98%
    border:    Color(0xFF273349), // 219 30% 22%
    surface1:  Color(0xFF141B2E), // 223 40% 13%
    surface2:  Color(0xFF1C253B), // 222 36% 17%
    surface3:  Color(0xFF26314B), // 221 33% 22%
    surface4:  Color(0xFF344360), // 220 30% 29%
    primary:   Color(0xFF3D91FF), // 214 100% 62%
    primaryFg: Color(0xFF060A13), // 224 52% 5%
    accent:    Color(0xFF2ED1FA), // 192 95% 58%
    info:      Color(0xFF41B4FB), // 203 96% 62%
    danger:    Color(0xFFF25065), // 352 86% 63%
    warning:   Color(0xFFFCAD36), // 36 97% 60%
    success:   Color(0xFF1AD591), // 158 78% 47%
    ring:      Color(0xFF70B8FF), // 210 100% 72%
  );
}

/// Light block — globals.css `.light`.  Brand + semantic accents are not
/// re-declared in `.light`, so they inherit the dark block's values (only the
/// neutral ramp + ring change), matching the web cascade exactly.
class _AuroraLight {
  _AuroraLight._();
  static const colors = _AuroraColors(
    bg:        Color(0xFFF8FAFC), // 210 44% 98%
    fg:        Color(0xFF0E1425), // 224 47% 10%
    muted:     Color(0xFFDFE5EC), // 214 24% 90%
    mutedFg:   Color(0xFF57657F), // 219 19% 42%
    card:      Color(0xFFFFFFFF), // 0 0% 100%
    cardFg:    Color(0xFF0E1425), // 224 47% 10%
    border:    Color(0xFFD3DAE4), // 216 24% 86%
    surface1:  Color(0xFFF4F7FA), // 213 38% 97%
    surface2:  Color(0xFFEBEFF5), // 214 32% 94%
    surface3:  Color(0xFFDCE2EA), // 214 26% 89%
    surface4:  Color(0xFFCAD2DD), // 214 22% 83%
    primary:   Color(0xFF3D91FF), // 214 100% 62% (inherited)
    primaryFg: Color(0xFF060A13), // 224 52% 5%   (inherited)
    accent:    Color(0xFF2ED1FA), // 192 95% 58%  (inherited)
    info:      Color(0xFF41B4FB), // 203 96% 62%  (inherited)
    danger:    Color(0xFFF25065), // 352 86% 63%  (inherited)
    warning:   Color(0xFFFCAD36), // 36 97% 60%   (inherited)
    success:   Color(0xFF1AD591), // 158 78% 47%  (inherited)
    ring:      Color(0xFF006AF5), // 214 100% 48%
  );
}

/// Custom page transition: subtle fade + slight scale.  Replaces the default
/// Material slide so route changes don't feel jumpy on a content-heavy
/// dashboard.  Respects user reduced-motion settings via MediaQuery.
class _WxPageTransitionsBuilder extends PageTransitionsBuilder {
  const _WxPageTransitionsBuilder();

  @override
  Widget buildTransitions<T>(
    PageRoute<T> route,
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) {
    if (MediaQuery.of(context).disableAnimations) {
      return child;
    }
    final fade = CurvedAnimation(parent: animation, curve: WxTokens.curveStandard);
    final scale = Tween<double>(begin: 0.985, end: 1.0).animate(fade);
    final slide = Tween<Offset>(
      begin: const Offset(0, 0.012),
      end: Offset.zero,
    ).animate(fade);
    return FadeTransition(
      opacity: fade,
      child: ScaleTransition(
        scale: scale,
        alignment: Alignment.center,
        child: SlideTransition(position: slide, child: child),
      ),
    );
  }
}
