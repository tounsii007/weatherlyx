import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:weatherlyx/l10n/gen/app_localizations.dart';
import 'package:weatherlyx/widgets/offline_banner.dart';

void main() {
  testWidgets('renders age in minutes', (tester) async {
    await tester.pumpWidget(const MaterialApp(
      supportedLocales: AppL.supportedLocales,
      localizationsDelegates: [
        AppL.delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      home: Scaffold(body: OfflineBanner(ageSeconds: 720)),
    ),);
    await tester.pumpAndSettle();
    expect(find.textContaining('12'), findsOneWidget);
  });
}
