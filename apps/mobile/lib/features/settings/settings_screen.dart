import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n/locale_controller.dart';
import '../../l10n/gen/app_localizations.dart';

class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppL.of(context);
    final locale = ref.watch(localeControllerProvider);

    return Scaffold(
      appBar: AppBar(title: Text(l.navSettings)),
      body: ListView(
        children: [
          ListTile(
            leading: const Icon(Icons.language),
            title: Text(l.settingsLanguageTitle),
            subtitle: Text(_languageDisplayName(locale.languageCode)),
          ),
          for (final code in supportedLocaleCodes)
            RadioListTile<String>(
              value: code,
              // ignore: deprecated_member_use
              groupValue: locale.languageCode,
              title: Text(_languageDisplayName(code)),
              // ignore: deprecated_member_use
              onChanged: (v) async {
                if (v != null) {
                  await ref.read(localeControllerProvider.notifier).set(v);
                }
              },
            ),
          const Divider(),
          ListTile(
            leading: const Icon(Icons.info_outline),
            title: Text(l.settingsAbout),
            subtitle: Text(l.appTagline),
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
