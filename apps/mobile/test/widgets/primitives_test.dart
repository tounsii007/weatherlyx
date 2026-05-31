import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:weatherlyx/widgets/primitives/metric_card.dart';
import 'package:weatherlyx/widgets/primitives/pill.dart';
import 'package:weatherlyx/widgets/primitives/section_header.dart';
import 'package:weatherlyx/widgets/primitives/surface.dart';
import 'package:weatherlyx/widgets/primitives/wx_segmented_control.dart';

void main() {
  group('Surface', () {
    testWidgets('renders child wrapped in a blur + clip', (t) async {
      await t.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: Surface(child: Text('hello')),
          ),
        ),
      );
      expect(find.text('hello'), findsOneWidget);
      expect(find.byType(ClipRRect), findsOneWidget);
      expect(find.byType(BackdropFilter), findsOneWidget);
    });

    testWidgets('tier=flat skips the blur layer alpha', (t) async {
      await t.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: Surface(
              tier: SurfaceTier.flat,
              border: false,
              child: Text('flat'),
            ),
          ),
        ),
      );
      // Container should have no fill colour when tier=flat.
      final container = t.widget<Container>(
        find.descendant(
          of: find.byType(Surface),
          matching: find.byType(Container),
        ),
      );
      final decoration = container.decoration! as BoxDecoration;
      expect(decoration.color, isNull);
    });

    testWidgets('onTap fires through InkWell ripple', (t) async {
      var taps = 0;
      await t.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Surface(
              onTap: () => taps++,
              child: const Text('tap me'),
            ),
          ),
        ),
      );
      await t.tap(find.text('tap me'));
      await t.pumpAndSettle();
      expect(taps, 1);
    });
  });

  group('Pill', () {
    testWidgets('renders the child text', (t) async {
      await t.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: Pill(child: Text('Active')),
          ),
        ),
      );
      expect(find.text('Active'), findsOneWidget);
    });

    testWidgets('weatherAccent override drives the tint', (t) async {
      const accent = Color(0xFFFBBF24);
      await t.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: Pill(
              tone: PillTone.weather,
              weatherAccent: accent,
              child: Text('Sunny'),
            ),
          ),
        ),
      );
      // The pill's container fill should pull from the accent.
      final container = t.widget<Container>(
        find.descendant(of: find.byType(Pill), matching: find.byType(Container)),
      );
      final dec = container.decoration! as BoxDecoration;
      expect(dec.color!.r, accent.r);
      expect(dec.color!.g, accent.g);
      expect(dec.color!.b, accent.b);
    });
  });

  group('MetricCard', () {
    testWidgets('renders the label, value, and hint', (t) async {
      await t.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: MetricCard(
              label: 'Wind',
              value: '12 km/h',
              hint: 'NNW',
              tone: MetricTone.info,
            ),
          ),
        ),
      );
      // Drain the flutter_animate entrance reveal (fadeIn 420ms + moveY 420ms)
      // so no Timer outlives the test.
      await t.pumpAndSettle();
      expect(find.text('WIND'), findsOneWidget);
      expect(find.text('12 km/h'), findsOneWidget);
      expect(find.text('NNW'), findsOneWidget);
    });

    testWidgets('progress renders a fractionally-sized bar', (t) async {
      await t.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: MetricCard(
              label: 'Humidity',
              value: '62%',
              progress: 0.62,
              tone: MetricTone.weather,
              weatherAccent: Color(0xFF38BDF8),
            ),
          ),
        ),
      );
      await t.pumpAndSettle();
      expect(find.byType(AnimatedFractionallySizedBox), findsOneWidget);
    });

    testWidgets('featured variant still renders label/value/hint', (t) async {
      // The featured (larger) form is additive — content must read the same.
      await t.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: SizedBox(
              width: 320,
              height: 150,
              child: MetricCard(
                label: 'Wind',
                value: '118 km/h',
                hint: 'NNW',
                secondary: 'Gust 142 km/h',
                tone: MetricTone.info,
                featured: true,
                weatherAccent: Color(0xFFFAB742),
              ),
            ),
          ),
        ),
      );
      await t.pumpAndSettle();
      expect(find.text('WIND'), findsOneWidget);
      expect(find.text('118 km/h'), findsOneWidget);
      expect(find.text('NNW'), findsOneWidget);
      expect(find.text('Gust 142 km/h'), findsOneWidget);
      expect(t.takeException(), isNull);
    });
  });

  group('SectionHeader', () {
    testWidgets('renders title with optional eyebrow + action', (t) async {
      await t.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: SectionHeader(
              title: 'Hourly Forecast',
              eyebrow: 'now',
              action: Icon(Icons.refresh, key: ValueKey('refresh')),
            ),
          ),
        ),
      );
      expect(find.text('Hourly Forecast'), findsOneWidget);
      expect(find.text('NOW'), findsOneWidget); // uppercased
      expect(find.byKey(const ValueKey('refresh')), findsOneWidget);
    });

    testWidgets('accent adds a section marker without dropping content',
        (t) async {
      // The weather accent (dot + rule) is additive — title/eyebrow stay put.
      await t.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: SectionHeader(
              title: 'Daily',
              eyebrow: '7 days',
              accent: Color(0xFFFAB742),
            ),
          ),
        ),
      );
      await t.pumpAndSettle();
      expect(find.text('Daily'), findsOneWidget);
      expect(find.text('7 DAYS'), findsOneWidget);
      expect(t.takeException(), isNull);
    });
  });

  group('WxSegmentedControl', () {
    testWidgets('renders all segments and calls onChanged on tap', (t) async {
      var current = 'a';
      await t.pumpWidget(
        StatefulBuilder(
          builder: (ctx, setState) {
            return MaterialApp(
              home: Scaffold(
                body: WxSegmentedControl<String>(
                  value: current,
                  onChanged: (v) => setState(() => current = v),
                  segments: const [
                    WxSegment(value: 'a', label: 'Alpha'),
                    WxSegment(value: 'b', label: 'Bravo'),
                    WxSegment(value: 'c', label: 'Charlie'),
                  ],
                ),
              ),
            );
          },
        ),
      );
      expect(find.text('Alpha'), findsOneWidget);
      expect(find.text('Bravo'), findsOneWidget);
      expect(find.text('Charlie'), findsOneWidget);

      await t.tap(find.text('Charlie'));
      await t.pumpAndSettle();
      expect(current, 'c');
    });
  });
}
