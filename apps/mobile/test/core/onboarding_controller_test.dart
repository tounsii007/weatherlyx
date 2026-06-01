import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weatherlyx/core/onboarding/onboarding_controller.dart';

void main() {
  test('loadSeen defaults to false when nothing is stored', () async {
    SharedPreferences.setMockInitialValues({});
    expect(await OnboardingController.loadSeen(), isFalse);
  });

  test('loadSeen reads a persisted true flag', () async {
    SharedPreferences.setMockInitialValues({
      OnboardingController.prefKey: true,
    });
    expect(await OnboardingController.loadSeen(), isTrue);
  });

  test('markSeen flips state and persists', () async {
    SharedPreferences.setMockInitialValues({});
    final container = ProviderContainer(
      overrides: [onboardingSeenInitialProvider.overrideWithValue(false)],
    );
    addTearDown(container.dispose);

    // Starts unseen from the injected initial value.
    expect(container.read(onboardingControllerProvider), isFalse);

    await container.read(onboardingControllerProvider.notifier).markSeen();

    // In-memory state flipped…
    expect(container.read(onboardingControllerProvider), isTrue);
    // …and persisted so the next launch reads true.
    expect(await OnboardingController.loadSeen(), isTrue);
  });

  test('initial provider value seeds the controller (seen=true)', () {
    final container = ProviderContainer(
      overrides: [onboardingSeenInitialProvider.overrideWithValue(true)],
    );
    addTearDown(container.dispose);
    expect(container.read(onboardingControllerProvider), isTrue);
  });
}
