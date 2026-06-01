import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:go_router/go_router.dart';

import '../../core/onboarding/onboarding_controller.dart';
import '../../core/theme/tokens.dart';
import '../../core/units/units.dart';
import '../../core/units/units_controller.dart';
import '../../l10n/gen/app_localizations.dart';
import '../../widgets/primitives/surface.dart';
import '../../widgets/primitives/wx_segmented_control.dart';
import '../../widgets/push_opt_in.dart';

/// OnboardingScreen — the first-run, three-page welcome flow.
///
///   1. Welcome — what WeatherlyX is.
///   2. Location — why we ask for location, with an inline permission prompt.
///   3. Preferences — pick units + opt into weather alerts, then finish.
///
/// Shown once (gated on the persisted `seen_onboarding` flag via
/// [OnboardingController]); completing or skipping marks it seen and routes to
/// the home screen. Uses the app's Surface/WxTokens design system with
/// flutter_animate page-content transitions, all gated on
/// [MediaQuery.disableAnimations].
class OnboardingScreen extends ConsumerStatefulWidget {
  const OnboardingScreen({super.key});

  @override
  ConsumerState<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends ConsumerState<OnboardingScreen> {
  final PageController _controller = PageController();
  int _page = 0;
  static const _pageCount = 3;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  bool get _reduced => MediaQuery.maybeOf(context)?.disableAnimations ?? false;

  Future<void> _finish() async {
    await ref.read(onboardingControllerProvider.notifier).markSeen();
    if (!mounted) return;
    context.go('/');
  }

  void _next() {
    if (_page >= _pageCount - 1) {
      _finish();
      return;
    }
    if (_reduced) {
      _controller.jumpToPage(_page + 1);
    } else {
      _controller.nextPage(
        duration: WxTokens.durationFlow,
        curve: WxTokens.curveStandard,
      );
    }
  }

  void _back() {
    if (_page == 0) return;
    if (_reduced) {
      _controller.jumpToPage(_page - 1);
    } else {
      _controller.previousPage(
        duration: WxTokens.durationFlow,
        curve: WxTokens.curveStandard,
      );
    }
  }

  /// Request location permission, then advance regardless of the outcome — the
  /// home screen handles a denied result gracefully (search fallback).
  Future<void> _requestLocation() async {
    try {
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) {
        perm = await Geolocator.requestPermission();
      }
    } catch (_) {/* platform without location services — just continue */}
    if (!mounted) return;
    _next();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppL.of(context);
    final scheme = Theme.of(context).colorScheme;
    final isLast = _page == _pageCount - 1;

    return Scaffold(
      body: SafeArea(
        child: Column(
          children: [
            // Top bar: Back (when past page 1) on the left, Skip on the right.
            SizedBox(
              height: 52,
              child: Row(
                children: [
                  AnimatedOpacity(
                    opacity: _page == 0 ? 0 : 1,
                    duration: WxTokens.durationSwift,
                    child: TextButton.icon(
                      onPressed: _page == 0 ? null : _back,
                      icon: const Icon(Icons.arrow_back, size: 18),
                      label: Text(l.onboardingBack),
                    ),
                  ),
                  const Spacer(),
                  TextButton(
                    onPressed: _finish,
                    child: Text(l.onboardingSkip),
                  ),
                  const SizedBox(width: 8),
                ],
              ),
            ),
            Expanded(
              child: PageView(
                controller: _controller,
                onPageChanged: (i) => setState(() => _page = i),
                children: [
                  _WelcomePage(reduced: _reduced),
                  _LocationPage(
                    reduced: _reduced,
                    onAllow: _requestLocation,
                    onSkip: _next,
                  ),
                  _PrefsPage(reduced: _reduced),
                ],
              ),
            ),
            // Page dots.
            Padding(
              padding: const EdgeInsets.symmetric(vertical: WxTokens.space3),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  for (var i = 0; i < _pageCount; i++)
                    AnimatedContainer(
                      duration: WxTokens.durationFlow,
                      curve: WxTokens.curveStandard,
                      margin: const EdgeInsets.symmetric(horizontal: 4),
                      width: i == _page ? 22 : 7,
                      height: 7,
                      decoration: BoxDecoration(
                        color: i == _page
                            ? scheme.primary
                            : scheme.onSurface.withValues(alpha: 0.22),
                        borderRadius: BorderRadius.circular(WxTokens.radiusPill),
                      ),
                    ),
                ],
              ),
            ),
            // Primary CTA.
            Padding(
              padding: const EdgeInsets.fromLTRB(24, 0, 24, 20),
              child: SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: _next,
                  style: FilledButton.styleFrom(
                    padding: const EdgeInsets.symmetric(vertical: 15),
                  ),
                  child: Text(
                    isLast ? l.onboardingGetStarted : l.onboardingNext,
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Shared scaffolding for a single onboarding page: a large haloed glyph, a
/// display-font title and a body paragraph, with an optional [extra] slot below
/// (used for the location buttons / preferences controls). Content fades + rises
/// on entry unless reduced motion is on.
class _OnboardingPage extends StatelessWidget {
  const _OnboardingPage({
    required this.icon,
    required this.iconColor,
    required this.title,
    required this.body,
    required this.reduced,
    this.extra,
  });

  final IconData icon;
  final Color iconColor;
  final String title;
  final String body;
  final bool reduced;
  final Widget? extra;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;

    Widget glyph = Container(
      width: 116,
      height: 116,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: iconColor.withValues(alpha: 0.14),
        boxShadow: [
          BoxShadow(
            color: iconColor.withValues(alpha: 0.28),
            blurRadius: 48,
            spreadRadius: 2,
          ),
        ],
      ),
      child: Icon(icon, size: 56, color: iconColor),
    );
    if (!reduced) {
      glyph = glyph.animate().fadeIn(duration: 420.ms).scale(
            begin: const Offset(0.8, 0.8),
            end: const Offset(1, 1),
            duration: 540.ms,
            curve: WxTokens.curveSpring,
          );
    }

    Widget text = Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          title,
          textAlign: TextAlign.center,
          style: const TextStyle(
            fontFamily: 'Manrope',
            fontSize: 25,
            fontWeight: FontWeight.w700,
            letterSpacing: -0.6,
            height: 1.15,
          ),
        ),
        const SizedBox(height: WxTokens.space4),
        Text(
          body,
          textAlign: TextAlign.center,
          style: TextStyle(
            fontSize: 14.5,
            height: 1.5,
            color: scheme.onSurface.withValues(alpha: 0.72),
          ),
        ),
      ],
    );
    if (!reduced) {
      text = text.animate(delay: 120.ms).fadeIn(duration: 420.ms).moveY(
            begin: 16,
            end: 0,
            duration: 520.ms,
            curve: WxTokens.curveSpring,
          );
    }

    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(28, 12, 28, 12),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const SizedBox(height: WxTokens.space6),
          glyph,
          const SizedBox(height: WxTokens.space8),
          text,
          if (extra != null) ...[
            const SizedBox(height: WxTokens.space6),
            extra!,
          ],
        ],
      ),
    );
  }
}

class _WelcomePage extends StatelessWidget {
  const _WelcomePage({required this.reduced});
  final bool reduced;

  @override
  Widget build(BuildContext context) {
    final l = AppL.of(context);
    return _OnboardingPage(
      icon: Icons.wb_sunny_outlined,
      iconColor: const Color(0xFFFAB742),
      title: l.onboardingWelcomeTitle,
      body: l.onboardingWelcomeBody,
      reduced: reduced,
    );
  }
}

class _LocationPage extends StatelessWidget {
  const _LocationPage({
    required this.reduced,
    required this.onAllow,
    required this.onSkip,
  });

  final bool reduced;
  final VoidCallback onAllow;
  final VoidCallback onSkip;

  @override
  Widget build(BuildContext context) {
    final l = AppL.of(context);
    return _OnboardingPage(
      icon: Icons.my_location,
      iconColor: const Color(0xFF38BDF8),
      title: l.onboardingLocationTitle,
      body: l.onboardingLocationBody,
      reduced: reduced,
      extra: Column(
        children: [
          SizedBox(
            width: double.infinity,
            child: FilledButton.tonalIcon(
              onPressed: onAllow,
              icon: const Icon(Icons.location_on_outlined, size: 18),
              label: Text(l.onboardingLocationCta),
              style: FilledButton.styleFrom(
                padding: const EdgeInsets.symmetric(vertical: 13),
              ),
            ),
          ),
          const SizedBox(height: WxTokens.space2),
          TextButton(
            onPressed: onSkip,
            child: Text(l.onboardingLocationSkip),
          ),
        ],
      ),
    );
  }
}

class _PrefsPage extends ConsumerWidget {
  const _PrefsPage({required this.reduced});
  final bool reduced;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppL.of(context);
    final units = ref.watch(unitsControllerProvider);

    return _OnboardingPage(
      icon: Icons.tune,
      iconColor: const Color(0xFF22C55E),
      title: l.onboardingPrefsTitle,
      body: l.onboardingPrefsBody,
      reduced: reduced,
      extra: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Units quick-set — Metric / Imperial, persisted live.
          Surface(
            tier: SurfaceTier.t2,
            radius: WxTokens.radiusLg,
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  l.settingsUnitsTitle,
                  style: const TextStyle(
                    fontFamily: 'Manrope',
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: WxTokens.space2),
                WxSegmentedControl<bool>(
                  value: units.isImperial,
                  onChanged: (imperial) => ref
                      .read(unitsControllerProvider.notifier)
                      .setAll(imperial ? UnitPrefs.imperial : UnitPrefs.metric),
                  segments: [
                    WxSegment(
                      value: false,
                      label: l.settingsUnitsMetric,
                      icon: Icons.straighten,
                    ),
                    WxSegment(
                      value: true,
                      label: l.settingsUnitsImperial,
                      icon: Icons.square_foot,
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: WxTokens.space3),
          // Notifications opt-in — reuses the soft-prompt card. Renders nothing
          // when Firebase isn't configured in this build, so the page stays
          // clean in dev.
          const PushOptIn(),
        ],
      ),
    );
  }
}
