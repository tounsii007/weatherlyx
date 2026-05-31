import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api_client.dart';

/// Args for [aiSummaryProvider]. A record so Riverpod's family cache keys on
/// value-equality — same (placeId, locale, audience) reuses the in-flight call.
typedef AiSummaryArgs = ({int placeId, String locale, String audience});

/// AI weather summary for a place. Mirrors the web's `useAiSummary` hook —
/// the card calls `ref.invalidate(aiSummaryProvider(args))` to regenerate.
final aiSummaryProvider =
    FutureProvider.family<({String text, int ageSeconds}), AiSummaryArgs>((ref, args) async {
  final api = ref.read(apiProvider);
  return api.aiSummary(
    placeId: args.placeId,
    locale: args.locale,
    audience: args.audience,
  );
});
