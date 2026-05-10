import 'package:flutter/material.dart';

import '../l10n/gen/app_localizations.dart';

/// Slim banner shown when displaying stale data (Repository returned cache
/// because network failed or was out of TTL). Non-blocking, not modal.
class OfflineBanner extends StatelessWidget {
  const OfflineBanner({super.key, required this.ageSeconds});
  final int ageSeconds;

  @override
  Widget build(BuildContext context) {
    final l = AppL.of(context);
    final minutes = (ageSeconds / 60).floor().clamp(0, 9999);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: const Color(0xFFF59E0B).withValues(alpha: 0.20),
        border: Border.all(color: const Color(0xFFF59E0B).withValues(alpha: 0.4)),
        borderRadius: BorderRadius.circular(10),
      ),
      child: Row(
        children: [
          const Icon(Icons.wifi_off, size: 16, color: Color(0xFFFCD34D)),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              l.offlineBannerStale(minutes),
              style: const TextStyle(fontSize: 12, color: Color(0xFFFCD34D)),
            ),
          ),
        ],
      ),
    );
  }
}
