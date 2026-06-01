/// Compile-time flavors.
///
/// Two flavors ship: `dev` (staging API, sandbox IAP, debug-mode Sentry) and
/// `prod` (production API, App Store IAP, full Sentry). The flavor is set
/// once in the corresponding `main_<flavor>.dart` entry and read by anything
/// that needs to branch on environment (API base URL, Sentry DSN, etc.).
enum Flavor { dev, prod }

class FlavorScope {
  FlavorScope._();
  static Flavor _current = Flavor.prod;

  static void set(Flavor value) {
    _current = value;
  }

  static Flavor get current => _current;
  static bool get isDev => _current == Flavor.dev;
  static bool get isProd => _current == Flavor.prod;

  /// Base URL used by the API client. Can also be overridden at build time via
  /// `--dart-define=WEATHERLY_API_URL=...` for ad-hoc smoke testing.
  static String get apiBaseUrl {
    const fromEnv = String.fromEnvironment('WEATHERLY_API_URL', defaultValue: '');
    if (fromEnv.isNotEmpty) return fromEnv;
    return _current == Flavor.dev
        ? 'https://api.staging.weatherlyx.app'
        : 'https://api.weatherlyx.app';
  }

  /// Public web app base URL. Used to send the user to the hosted upgrade /
  /// checkout flow (`<webAppUrl>/<locale>/upgrade`) since the mobile app does
  /// not run Stripe Checkout in-app. Overridable via
  /// `--dart-define=WEATHERLY_WEB_URL=...`.
  static String get webAppUrl {
    const fromEnv = String.fromEnvironment('WEATHERLY_WEB_URL', defaultValue: '');
    if (fromEnv.isNotEmpty) return fromEnv;
    return _current == Flavor.dev
        ? 'https://staging.weatherlyx.app'
        : 'https://weatherlyx.app';
  }

  /// Build the locale-aware upgrade URL the Upgrade screen surfaces.
  static String upgradeUrl(String locale) {
    final base = webAppUrl.replaceAll(RegExp(r'/$'), '');
    final loc = locale.isEmpty ? 'en' : locale;
    return '$base/$loc/upgrade';
  }

  /// Sentry DSN per flavor. Empty in dev unless explicitly defined.
  static String get sentryDsn {
    const dev = String.fromEnvironment('SENTRY_DSN_DEV', defaultValue: '');
    const prod = String.fromEnvironment('SENTRY_DSN_PROD', defaultValue: '');
    return _current == Flavor.dev ? dev : prod;
  }

  /// Human-readable banner shown in the app drawer when not running prod.
  static String? get envBanner => _current == Flavor.dev ? 'STAGING' : null;
}
