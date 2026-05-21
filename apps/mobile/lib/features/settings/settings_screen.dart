import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n/locale_controller.dart';
import '../../core/theme/theme_controller.dart';
import '../../core/theme/tokens.dart';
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
class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppL.of(context);
    final locale = ref.watch(localeControllerProvider);
    final themeMode = ref.watch(themeControllerProvider);

    return Scaffold(
      appBar: AppBar(title: Text(l.navSettings)),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
        children: [
          // Theme card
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
          const SizedBox(height: WxTokens.space4),

          // Language card
          Surface(
            tier: SurfaceTier.t2,
            radius: WxTokens.radiusLg,
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SectionHeader(title: l.settingsLanguageTitle),
                for (final code in supportedLocaleCodes)
                  RadioListTile<String>(
                    value: code,
                    // ignore: deprecated_member_use
                    groupValue: locale.languageCode,
                    title: Text(_languageDisplayName(code)),
                    contentPadding: EdgeInsets.zero,
                    visualDensity: const VisualDensity(vertical: -2),
                    // ignore: deprecated_member_use
                    onChanged: (v) async {
                      if (v != null) {
                        await ref
                            .read(localeControllerProvider.notifier)
                            .set(v);
                      }
                    },
                  ),
              ],
            ),
          ),
          const SizedBox(height: WxTokens.space4),

          // Notifications card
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
          const SizedBox(height: WxTokens.space4),

          // About card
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
        ],
      ),
    );
  }

  String _languageDisplayName(String code) {
    switch (code) {
      case 'en': return 'English';
      case 'de': return 'Deutsch';
      case 'fr': return 'Français';
      case 'ar': return 'العربية';
      case 'es': return 'Español';
      case 'it': return 'Italiano';
      case 'tr': return 'Türkçe';
      case 'hi': return 'हिन्दी';
      case 'zh': return '中文';
      case 'pt': return 'Português';
      default:   return code.toUpperCase();
    }
  }
}
