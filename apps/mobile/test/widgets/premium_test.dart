import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:weatherlyx/features/premium/upgrade_screen.dart';
import 'package:weatherlyx/l10n/gen/app_localizations.dart';
import 'package:weatherlyx/widgets/primitives/premium_badge.dart';

/// Wrap a widget with the localization delegates + reduced motion so screens
/// that read `AppL.of(context)` and gate animations render deterministically.
Widget _wrap(Widget child, {Locale locale = const Locale('en')}) {
  return ProviderScope(
    child: MaterialApp(
      locale: locale,
      supportedLocales: AppL.supportedLocales,
      localizationsDelegates: const [
        AppL.delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      theme: ThemeData.dark(),
      home: child,
      builder: (context, c) => MediaQuery(
        data: MediaQuery.of(context).copyWith(disableAnimations: true),
        child: c!,
      ),
    ),
  );
}

void main() {
  group('PremiumBadge', () {
    testWidgets('renders the localized Premium label', (t) async {
      await t.pumpWidget(_wrap(const Scaffold(body: PremiumBadge())));
      await t.pumpAndSettle();
      expect(find.text('Premium'), findsOneWidget);
    });
  });

  group('UpgradeScreen', () {
    testWidgets('shows benefits, the upgrade URL, and a copy button', (t) async {
      await t.pumpWidget(_wrap(const UpgradeScreen()));
      await t.pumpAndSettle();

      // Title + at least one benefit row render.
      expect(find.text('Unlock Premium'), findsWidgets);
      expect(find.text('40-year historical data'), findsOneWidget);

      // The locale-aware upgrade URL is shown as selectable text.
      expect(
        find.byWidgetPredicate(
          (w) => w is SelectableText && (w.data ?? '').contains('/en/upgrade'),
        ),
        findsOneWidget,
      );

      // The copy button is present.
      expect(find.text('Copy link'), findsOneWidget);
    });

    testWidgets('Copy link writes the upgrade URL to the clipboard', (t) async {
      // Record the text passed to Clipboard.setData by mocking the platform
      // channel handler. The handler must return a Future so the awaited
      // setData call completes inside the tap callback.
      String? copied;
      final messenger = TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
      messenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
        if (call.method == 'Clipboard.setData') {
          copied = (call.arguments as Map<Object?, Object?>)['text'] as String?;
        }
        if (call.method == 'Clipboard.getData') {
          return <String, dynamic>{'text': copied};
        }
        return null;
      });
      addTearDown(
        () => messenger.setMockMethodCallHandler(SystemChannels.platform, null),
      );

      await t.pumpWidget(_wrap(const UpgradeScreen()));
      await t.pumpAndSettle();

      // The copy button lives in the lowest card of a scrolling ListView; make
      // sure it is on-screen before tapping in the constrained test viewport.
      final copyButton = find.widgetWithText(FilledButton, 'Copy link');
      await t.ensureVisible(copyButton);
      await t.pumpAndSettle();
      await t.tap(copyButton);
      // Let the async clipboard write + SnackBar settle.
      await t.pump();
      await t.pump(const Duration(milliseconds: 50));

      expect(copied, isNotNull);
      expect(copied, contains('/en/upgrade'));
    });
  });
}
