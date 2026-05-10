import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../features/compare/compare_screen.dart';
import '../../features/forecast/forecast_screen.dart';
import '../../features/home/home_screen.dart';
import '../../features/radar/radar_screen.dart';
import '../../features/search/search_screen.dart';
import '../../features/settings/settings_screen.dart';

final appRouterProvider = Provider<GoRouter>((ref) {
  return GoRouter(
    initialLocation: '/',
    routes: [
      GoRoute(path: '/',         builder: (_, __) => const HomeScreen()),
      GoRoute(path: '/search',   builder: (_, __) => const SearchScreen()),
      GoRoute(path: '/radar',    builder: (_, __) => const RadarScreen()),
      GoRoute(path: '/settings', builder: (_, __) => const SettingsScreen()),
      GoRoute(path: '/compare',  builder: (_, __) => const CompareScreen()),
      GoRoute(
        path: '/forecast/:placeId',
        builder: (ctx, st) =>
            ForecastScreen(placeId: int.parse(st.pathParameters['placeId'] ?? '0')),
      ),
    ],
  );
});
