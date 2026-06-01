import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Persisted "has the user seen the first-run onboarding?" flag.
///
/// Stored under `seen_onboarding` in SharedPreferences — the same mechanism the
/// theme + locale controllers use. The initial value is preloaded at app
/// bootstrap (so the router can decide synchronously whether to show onboarding
/// without a flash of the home screen) and injected via
/// [onboardingSeenInitialProvider]; [markSeen] flips the flag and persists it.
class OnboardingController extends StateNotifier<bool> {
  OnboardingController(super.initialSeen);

  static const prefKey = 'seen_onboarding';

  /// Mark onboarding complete and persist it (best-effort).
  Future<void> markSeen() async {
    state = true;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setBool(prefKey, true);
    } catch (_) {/* best-effort — flag still flips in-memory for this run */}
  }

  /// Read the persisted flag at startup. Defaults to `false` (show onboarding)
  /// when storage is unavailable or the key was never written.
  static Future<bool> loadSeen() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      return prefs.getBool(prefKey) ?? false;
    } catch (_) {
      return false;
    }
  }
}

/// Overridden in `bootstrap()` with the preloaded value. Defaults to `true`
/// (skip onboarding) so any context that forgets to override — e.g. a widget
/// test pumping a screen directly — never wedges on the onboarding redirect.
final onboardingSeenInitialProvider = Provider<bool>((_) => true);

final onboardingControllerProvider =
    StateNotifierProvider<OnboardingController, bool>(
  (ref) => OnboardingController(ref.watch(onboardingSeenInitialProvider)),
);
