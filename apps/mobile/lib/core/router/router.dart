import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../features/compare/compare_screen.dart';
import '../../features/favorites/favorites_screen.dart';
import '../../features/forecast/forecast_screen.dart';
import '../../features/home/home_screen.dart';
import '../../features/onboarding/onboarding_screen.dart';
import '../../features/premium/upgrade_screen.dart';
import '../../features/radar/radar_screen.dart';
import '../../features/search/search_screen.dart';
import '../../features/settings/settings_screen.dart';
import '../onboarding/onboarding_controller.dart';

final appRouterProvider = Provider<GoRouter>((ref) {
  return GoRouter(
    initialLocation: '/',
    // First-run gate: until the user has seen the onboarding flow, every route
    // redirects to it; once seen, `/onboarding` redirects back to home so the
    // flow can't be reached again. Read (not watch) — the redirect re-runs on
    // every navigation, and finishing onboarding navigates via `context.go`.
    redirect: (context, state) {
      final seen = ref.read(onboardingControllerProvider);
      final atOnboarding = state.matchedLocation == '/onboarding';
      if (!seen) return atOnboarding ? null : '/onboarding';
      if (atOnboarding) return '/';
      return null;
    },
    routes: [
      GoRoute(path: '/',          builder: (_, __) => const HomeScreen()),
      GoRoute(path: '/onboarding',builder: (_, __) => const OnboardingScreen()),
      GoRoute(path: '/search',    builder: (_, __) => const SearchScreen()),
      GoRoute(path: '/favorites', builder: (_, __) => const FavoritesScreen()),
      GoRoute(path: '/radar',     builder: (_, __) => const RadarScreen()),
      GoRoute(path: '/settings',  builder: (_, __) => const SettingsScreen()),
      GoRoute(path: '/upgrade',   builder: (_, __) => const UpgradeScreen()),
      GoRoute(path: '/compare',   builder: (_, __) => const CompareScreen()),
      GoRoute(
        path: '/forecast/:placeId',
        builder: (ctx, st) =>
            ForecastScreen(placeId: int.parse(st.pathParameters['placeId'] ?? '0')),
      ),
    ],
  );
});
