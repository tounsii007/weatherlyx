import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n/locale_controller.dart';
import '../../core/theme/theme_controller.dart';
import '../../core/theme/tokens.dart';
import '../../core/units/units.dart';
import '../../core/units/units_controller.dart';
import '../../l10n/gen/app_localizations.dart';
import '../../widgets/primitives/section_header.dart';
import '../../widgets/primitives/surface.dart';
import '../../widgets/primitives/wx_segmented_control.dart';
import '../../widgets/push_opt_in.dart';

/// SettingsScreen — language picker (10 locales) + about card.
///
/// Each section is wrapped in a Surface tier-2 card; locale rows render
/// as RadioListTile inside the language card.  Visual language matches
/// the home + city dashboards.
///
/// On load the four section cards reveal top-down in a soft cascade (fade +
/// rise, springy settle) and the language rows fan in with a short per-row
/// stagger. All motion is gated on [MediaQuery.disableAnimations] so the
/// reduced-motion experience is fully static.
class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppL.of(context);
    final locale = ref.watch(localeControllerProvider);
    final themeMode = ref.watch(themeControllerProvider);
    final units = ref.watch(unitsControllerProvider);
    final reduced = MediaQuery.maybeOf(context)?.disableAnimations ?? false;

    // Running stagger cursor — each section card reveals a beat after the
    // previous one for a smooth top-down cascade (mirrors the dashboard feed).
    var step = 0;
    Widget enter(Widget child) {
      final delay = (70 * step++).ms;
      if (reduced) return child;
      return child.animate(delay: delay).fadeIn(duration: 380.ms).moveY(
            begin: 14,
            end: 0,
            duration: 480.ms,
            curve: WxTokens.curveSpring,
          );
    }

    return Scaffold(
      appBar: AppBar(title: Text(l.navSettings)),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
        children: [
          // Theme card
          enter(
            Surface(
              tier: SurfaceTier.t2,
              radius: WxTokens.radiusLg,
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SectionHeader(title: l.settingsThemeTitle),
                  const SizedBox(height: WxTokens.space2),
                  WxSegmentedControl<ThemeMode>(
                    value: themeMode,
                    onChanged: (m) =>
                        ref.read(themeControllerProvider.notifier).set(m),
                    segments: [
                      WxSegment(
                        value: ThemeMode.light,
                        label: l.settingsThemeLight,
                        icon: Icons.light_mode_outlined,
                      ),
                      WxSegment(
                        value: ThemeMode.dark,
                        label: l.settingsThemeDark,
                        icon: Icons.dark_mode_outlined,
                      ),
                      WxSegment(
                        value: ThemeMode.system,
                        label: l.settingsThemeSystem,
                        icon: Icons.brightness_auto_outlined,
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: WxTokens.space4),

          // Units card — temperature + wind segmented controls, with a
          // Metric/Imperial quick-set above them. Mirrors the theme control's
          // visual language; changes persist + re-render the dashboard live.
          enter(
            Surface(
              tier: SurfaceTier.t2,
              radius: WxTokens.radiusLg,
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SectionHeader(title: l.settingsUnitsTitle),
                  const SizedBox(height: WxTokens.space2),
                  // Quick-set: flip every unit between the metric default and
                  // the imperial preset in one tap.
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
                  const SizedBox(height: WxTokens.space3),
                  // Temperature: °C / °F
                  _UnitRow(
                    label: l.settingsUnitsTemperature,
                    control: WxSegmentedControl<TempUnit>(
                      dense: true,
                      value: units.temperature,
                      onChanged: (u) => ref
                          .read(unitsControllerProvider.notifier)
                          .setTemperature(u),
                      segments: const [
                        WxSegment(value: TempUnit.c, label: '°C'),
                        WxSegment(value: TempUnit.f, label: '°F'),
                      ],
                    ),
                  ),
                  const SizedBox(height: WxTokens.space3),
                  // Wind: km/h / mph / m/s
                  _UnitRow(
                    label: l.weatherWind,
                    control: WxSegmentedControl<WindUnit>(
                      dense: true,
                      value: units.wind,
                      onChanged: (u) =>
                          ref.read(unitsControllerProvider.notifier).setWind(u),
                      segments: const [
                        WxSegment(value: WindUnit.kmh, label: 'km/h'),
                        WxSegment(value: WindUnit.mph, label: 'mph'),
                        WxSegment(value: WindUnit.ms, label: 'm/s'),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: WxTokens.space4),

          // Language card
          enter(
            Surface(
              tier: SurfaceTier.t2,
              radius: WxTokens.radiusLg,
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SectionHeader(title: l.settingsLanguageTitle),
                  for (final (i, code) in supportedLocaleCodes.indexed)
                    _localeRow(
                      code: code,
                      index: i,
                      selected: locale.languageCode,
                      reduced: reduced,
                      onSelect: (v) async {
                        await ref
                            .read(localeControllerProvider.notifier)
                            .set(v);
                      },
                    ),
                ],
              ),
            ),
          ),
          const SizedBox(height: WxTokens.space4),

          // Notifications card
          enter(
            Surface(
              tier: SurfaceTier.t2,
              radius: WxTokens.radiusLg,
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SectionHeader(title: l.settingsNotificationsTitle),
                  const SizedBox(height: WxTokens.space2),
                  const PushOptIn(),
                ],
              ),
            ),
          ),
          const SizedBox(height: WxTokens.space4),

          // About card
          enter(
            Surface(
              tier: SurfaceTier.t2,
              radius: WxTokens.radiusLg,
              padding: const EdgeInsets.all(20),
              child: Row(
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      color: Theme.of(context)
                          .colorScheme
                          .primary
                          .withValues(alpha: 0.15),
                      shape: BoxShape.circle,
                    ),
                    child: Icon(
                      Icons.info_outline,
                      color: Theme.of(context).colorScheme.primary,
                    ),
                  ),
                  const SizedBox(width: WxTokens.space4),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          l.settingsAbout,
                          style: const TextStyle(
                            fontFamily: 'Manrope',
                            fontSize: 16,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          l.appTagline,
                          style: TextStyle(
                            fontSize: 13,
                            color: Theme.of(context)
                                .colorScheme
                                .onSurface
                                .withValues(alpha: 0.65),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  /// A single language [RadioListTile] with a short per-row entrance stagger.
  ///
  /// Functionality (the radio group + locale switch) is unchanged — the row is
  /// merely wrapped in a gated fade/slide so the list fans in beneath the
  /// section header. Under reduced motion the tile renders at rest.
  Widget _localeRow({
    required String code,
    required int index,
    required String selected,
    required bool reduced,
    required Future<void> Function(String) onSelect,
  }) {
    final tile = RadioListTile<String>(
      value: code,
      // ignore: deprecated_member_use
      groupValue: selected,
      title: Text(_languageDisplayName(code)),
      contentPadding: EdgeInsets.zero,
      visualDensity: const VisualDensity(vertical: -2),
      // ignore: deprecated_member_use
      onChanged: (v) async {
        if (v != null) await onSelect(v);
      },
    );

    if (reduced) return tile;
    return tile
        .animate(delay: (220 + 40 * index).ms)
        .fadeIn(duration: 260.ms)
        .slideX(
          begin: 0.06,
          end: 0,
          duration: 320.ms,
          curve: WxTokens.curveStandard,
        );
  }

  String _languageDisplayName(String code) {
    switch (code) {
      case 'en':
        return 'English';
      case 'de':
        return 'Deutsch';
      case 'fr':
        return 'Français';
      case 'ar':
        return 'العربية';
      case 'es':
        return 'Español';
      case 'it':
        return 'Italiano';
      case 'tr':
        return 'Türkçe';
      case 'hi':
        return 'हिन्दी';
      case 'zh':
        return '中文';
      case 'pt':
        return 'Português';
      default:
        return code.toUpperCase();
    }
  }
}

/// One labelled unit picker row: a short caption on the leading edge and its
/// segmented [control] filling the rest. The label is width-capped and the
/// control is [Expanded], so the row can't overflow on a 320 dp phone even with
/// the three-segment wind control.
class _UnitRow extends StatelessWidget {
  const _UnitRow({required this.label, required this.control});

  final String label;
  final Widget control;

  @override
  Widget build(BuildContext context) {
    final muted = Theme.of(context).colorScheme.onSurfaceVariant;
    return Row(
      children: [
        SizedBox(
          width: 96,
          child: Text(
            label,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w600,
              color: muted,
            ),
          ),
        ),
        const SizedBox(width: WxTokens.space3),
        Expanded(child: control),
      ],
    );
  }
}
