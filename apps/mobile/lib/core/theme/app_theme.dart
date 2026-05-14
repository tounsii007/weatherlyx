import 'package:flutter/material.dart';

/// WeatherlyX theme. Dark-first, glassmorphism-friendly.
class AppTheme {
  static ThemeData dark() => _theme(brightness: Brightness.dark);
  static ThemeData light() => _theme(brightness: Brightness.light);

  static ThemeData _theme({required Brightness brightness}) {
    final isDark = brightness == Brightness.dark;
    final scheme = ColorScheme.fromSeed(
      seedColor: const Color(0xFF38B6FF),
      brightness: brightness,
    );

    final textTheme = const TextTheme(
      displayLarge: TextStyle(
        fontFamily: 'Manrope',
        fontWeight: FontWeight.w200,
        fontSize: 88,
        height: 1.0,
        letterSpacing: -2,
      ),
      headlineLarge: TextStyle(
        fontFamily: 'Manrope',
        fontWeight: FontWeight.w500,
        fontSize: 28,
        letterSpacing: -0.5,
      ),
      titleMedium: TextStyle(
        fontWeight: FontWeight.w500,
        fontSize: 16,
        letterSpacing: 0.1,
      ),
      bodyMedium: TextStyle(fontSize: 14, height: 1.4),
      labelSmall: TextStyle(fontSize: 11, letterSpacing: 1.5),
    );

    return ThemeData(
      useMaterial3: true,
      brightness: brightness,
      colorScheme: scheme,
      textTheme: textTheme,
      scaffoldBackgroundColor: isDark ? const Color(0xFF0A0F1C) : const Color(0xFFF8FAFC),
      appBarTheme: AppBarTheme(
        backgroundColor: Colors.transparent,
        scrolledUnderElevation: 0,
        elevation: 0,
        foregroundColor: isDark ? Colors.white : Colors.black87,
      ),
      // Flutter 3.34+ renamed the theme param type from CardTheme → CardThemeData.
      cardTheme: CardThemeData(
        color: isDark ? Colors.white.withValues(alpha: 0.06) : Colors.white,
        elevation: 0,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          shape: const StadiumBorder(),
          padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 14),
        ),
      ),
      bottomNavigationBarTheme: BottomNavigationBarThemeData(
        backgroundColor: isDark ? const Color(0xFF111827) : Colors.white,
        type: BottomNavigationBarType.fixed,
        showUnselectedLabels: false,
      ),
    );
  }
}
