import 'package:flutter/material.dart';

import '../../l10n/gen/app_localizations.dart';
import 'pill.dart';

/// PremiumBadge — a compact "Premium" pill for premium surfaces.
///
/// Pure presentation, mirroring the web's badge: it marks a feature as premium
/// regardless of the user's tier. Colours come from the [Pill] primitive
/// (`primary` tone → theme colour scheme), so it reads correctly in light and
/// dark without any hardcoded colours.
class PremiumBadge extends StatelessWidget {
  const PremiumBadge({super.key, this.dense = true});

  final bool dense;

  @override
  Widget build(BuildContext context) {
    final l = AppL.of(context);
    return Pill(
      tone: PillTone.primary,
      dense: dense,
      icon: const Icon(Icons.auto_awesome),
      child: Text(l.premiumBadge),
    );
  }
}
