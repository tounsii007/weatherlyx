import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/i18n/locale_controller.dart';
import '../core/messaging/push_service.dart';
import '../core/router/router.dart';
import '../core/theme/app_theme.dart';
import '../core/theme/theme_controller.dart';
import '../data/api_client.dart';
import '../l10n/gen/app_localizations.dart';
import '../main.dart';
import 'push_subscription_handle.dart';

class WeatherlyXApp extends ConsumerStatefulWidget {
  const WeatherlyXApp({super.key});

  @override
  ConsumerState<WeatherlyXApp> createState() => _WeatherlyXAppState();
}

class _WeatherlyXAppState extends ConsumerState<WeatherlyXApp> {
  @override
  void initState() {
    super.initState();
    // After first frame, wire push registration with the backend (best-effort).
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      if (!ref.read(firebaseAvailableProvider)) return;
      await PushSubscriptionHandle(
        ref.read(pushServiceProvider),
        ref.read(apiProvider),
      ).start();
    });
  }

  @override
  Widget build(BuildContext context) {
    final router = ref.watch(appRouterProvider);
    final locale = ref.watch(localeControllerProvider);
    final themeMode = ref.watch(themeControllerProvider);

    return MaterialApp.router(
      onGenerateTitle: (ctx) => AppL.of(ctx).appName,
      debugShowCheckedModeBanner: false,
      themeMode: themeMode,
      theme: AppTheme.light(),
      darkTheme: AppTheme.dark(),
      routerConfig: router,
      locale: locale,
      supportedLocales: AppL.supportedLocales,
      localizationsDelegates: const [
        AppL.delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
      ],
    );
  }
}
