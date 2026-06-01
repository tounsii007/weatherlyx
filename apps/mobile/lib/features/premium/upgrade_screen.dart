import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/flavors/flavor.dart';
import '../../core/i18n/locale_controller.dart';
import '../../core/theme/tokens.dart';
import '../../l10n/gen/app_localizations.dart';
import '../../widgets/primitives/premium_badge.dart';
import '../../widgets/primitives/section_header.dart';
import '../../widgets/primitives/surface.dart';

/// UpgradeScreen — mobile paywall / upgrade explainer.
///
/// The mobile app does not run Stripe Checkout in-process; instead it explains
/// the premium benefits and hands the user the secure web upgrade URL. Because
/// `url_launcher` is intentionally not a dependency, the URL is shown as
/// selectable text with a "Copy link" affordance (clipboard) rather than an
/// auto-opening link — the user pastes it into their browser.
///
/// All colours come from the [Theme] colour scheme (light + dark safe) and all
/// motion is gated on [MediaQuery.disableAnimations] for reduced-motion users.
class UpgradeScreen extends ConsumerWidget {
  const UpgradeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppL.of(context);
    final scheme = Theme.of(context).colorScheme;
    final reduced = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    final locale = ref.watch(localeControllerProvider);
    final upgradeUrl = FlavorScope.upgradeUrl(locale.languageCode);

    final features = <(IconData, String)>[
      (Icons.history, l.premiumFeatureHistory),
      (Icons.radar, l.premiumFeatureRadar),
      (Icons.route_outlined, l.premiumFeaturePlanner),
      (Icons.verified_outlined, l.premiumFeatureAdsFree),
    ];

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
      appBar: AppBar(title: Text(l.premiumUpgradeTitle)),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
        children: [
          // Hero card: icon + badge + headline + subtitle.
          enter(
            Surface(
              tier: SurfaceTier.t2,
              radius: WxTokens.radiusLg,
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Container(
                        width: 48,
                        height: 48,
                        decoration: BoxDecoration(
                          color: scheme.primary.withValues(alpha: 0.15),
                          borderRadius: BorderRadius.circular(WxTokens.radiusMd),
                        ),
                        child: Icon(Icons.auto_awesome, color: scheme.primary),
                      ),
                      const SizedBox(width: WxTokens.space4),
                      const PremiumBadge(dense: false),
                    ],
                  ),
                  const SizedBox(height: WxTokens.space4),
                  Text(
                    l.premiumUpgradeTitle,
                    style: const TextStyle(
                      fontFamily: 'Manrope',
                      fontSize: 22,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: WxTokens.space1),
                  Text(
                    l.premiumUpgradeSubtitle,
                    style: TextStyle(
                      fontSize: 14,
                      color: scheme.onSurface.withValues(alpha: 0.66),
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: WxTokens.space4),

          // Benefits card.
          enter(
            Surface(
              tier: SurfaceTier.t2,
              radius: WxTokens.radiusLg,
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SectionHeader(title: l.premiumBadge),
                  const SizedBox(height: WxTokens.space2),
                  for (final (icon, label) in features)
                    _FeatureRow(icon: icon, label: label),
                ],
              ),
            ),
          ),
          const SizedBox(height: WxTokens.space4),

          // Web handoff card: hint + selectable URL + copy button.
          enter(
            Surface(
              tier: SurfaceTier.t2,
              radius: WxTokens.radiusLg,
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    l.premiumWebHint,
                    style: TextStyle(
                      fontSize: 13.5,
                      color: scheme.onSurface.withValues(alpha: 0.78),
                    ),
                  ),
                  const SizedBox(height: WxTokens.space3),
                  // Selectable URL so the user can copy it manually too.
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
                    decoration: BoxDecoration(
                      color: scheme.surfaceContainerHighest.withValues(alpha: 0.4),
                      borderRadius: BorderRadius.circular(WxTokens.radiusSm),
                      border: Border.all(
                        color: scheme.outline.withValues(alpha: 0.25),
                        width: 0.6,
                      ),
                    ),
                    child: SelectableText(
                      upgradeUrl,
                      style: TextStyle(
                        fontSize: 13,
                        fontFeatures: const [FontFeature.tabularFigures()],
                        color: scheme.onSurface,
                      ),
                    ),
                  ),
                  const SizedBox(height: WxTokens.space3),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton.icon(
                      icon: const Icon(Icons.copy_rounded, size: 18),
                      label: Text(l.premiumCopyLink),
                      onPressed: () async {
                        await Clipboard.setData(ClipboardData(text: upgradeUrl));
                        if (!context.mounted) return;
                        ScaffoldMessenger.of(context)
                          ..clearSnackBars()
                          ..showSnackBar(
                            SnackBar(content: Text(l.premiumLinkCopied)),
                          );
                      },
                    ),
                  ),
                  const SizedBox(height: WxTokens.space2),
                  Text(
                    l.premiumNote,
                    style: TextStyle(
                      fontSize: 12,
                      color: scheme.onSurface.withValues(alpha: 0.55),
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
}

/// One benefit row: a tinted leading icon chip + a check + the label.
class _FeatureRow extends StatelessWidget {
  const _FeatureRow({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: [
          Container(
            width: 34,
            height: 34,
            decoration: BoxDecoration(
              color: scheme.primary.withValues(alpha: 0.14),
              shape: BoxShape.circle,
            ),
            child: Icon(icon, size: 18, color: scheme.primary),
          ),
          const SizedBox(width: WxTokens.space3),
          Expanded(
            child: Text(
              label,
              style: const TextStyle(
                fontFamily: 'Manrope',
                fontSize: 14,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
          Icon(Icons.check_rounded, size: 18, color: scheme.primary),
        ],
      ),
    );
  }
}
