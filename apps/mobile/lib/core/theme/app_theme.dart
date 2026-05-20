import 'package:flutter/material.dart';

import 'tokens.dart';

/// WeatherlyX theme.
///
/// Dark-first, glassmorphism-friendly.  Surface elevation is handled at the
/// widget level via the [Surface] primitive rather than via baked-in
/// elevation values on Material's CardTheme, because the app composes
/// translucent layers over a moving weather background and Material's
/// physical-shadow model fights with that aesthetic.
class AppTheme {
  static ThemeData dark() => _theme(brightness: Brightness.dark);
  static ThemeData light() => _theme(brightness: Brightness.light);

  static ThemeData _theme({required Brightness brightness}) {
    final isDark = brightness == Brightness.dark;
    final scheme = ColorScheme.fromSeed(
      seedColor: const Color(0xFF38B6FF),
      brightness: brightness,
    );

    const textTheme = TextTheme(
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

    return ThemeData(
      useMaterial3: true,
      brightness: brightness,
      colorScheme: scheme,
      textTheme: textTheme,
      scaffoldBackgroundColor:
          isDark ? const Color(0xFF0A0F1C) : const Color(0xFFF8FAFC),
      appBarTheme: AppBarTheme(
        backgroundColor: Colors.transparent,
        scrolledUnderElevation: 0,
        elevation: 0,
        centerTitle: false,
        foregroundColor: isDark ? Colors.white : Colors.black87,
        titleTextStyle: TextStyle(
          fontFamily: 'Manrope',
          fontWeight: FontWeight.w600,
          fontSize: 19,
          letterSpacing: -0.4,
          color: isDark ? Colors.white : Colors.black87,
        ),
        iconTheme: IconThemeData(
          color: isDark ? Colors.white70 : Colors.black54,
          size: 22,
        ),
      ),
      cardTheme: CardThemeData(
        color: isDark ? Colors.white.withValues(alpha: 0.06) : Colors.white,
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
          borderSide: BorderSide(
            color: scheme.onSurface.withValues(alpha: 0.10),
          ),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(WxTokens.radiusPill),
          borderSide: BorderSide(
            color: scheme.onSurface.withValues(alpha: 0.10),
          ),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(WxTokens.radiusPill),
          borderSide: BorderSide(color: scheme.primary, width: 1.5),
        ),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: isDark
            ? const Color(0xFF111827)
            : Colors.white,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(WxTokens.radiusXl),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor:
            isDark ? const Color(0xFF111827) : Colors.black87,
        contentTextStyle: const TextStyle(color: Colors.white),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(WxTokens.radiusMd),
        ),
        behavior: SnackBarBehavior.floating,
      ),
      bottomNavigationBarTheme: BottomNavigationBarThemeData(
        backgroundColor: isDark ? const Color(0xFF111827) : Colors.white,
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
