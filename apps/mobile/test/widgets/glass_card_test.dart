import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:weatherlyx/widgets/glass_card.dart';

void main() {
  testWidgets('renders child and applies rounded clip', (tester) async {
    await tester.pumpWidget(const MaterialApp(
      home: Scaffold(
        body: GlassCard(child: Text('hello')),
      ),
    ),);
    expect(find.text('hello'), findsOneWidget);
    expect(find.byType(ClipRRect), findsOneWidget);
  });
}
