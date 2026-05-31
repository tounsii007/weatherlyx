import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/theme/tokens.dart';
import '../core/theme/weather_palette.dart';
import '../data/providers/ai_provider.dart';
import '../l10n/gen/app_localizations.dart';
import 'primitives/surface.dart';

/// AiSummaryCard — AI-narrated "what does today's weather mean for me" summary
/// with a typewriter reveal, mirroring the web `AiSummaryCard`.
///
/// Why typewriter: the completion arrives as one ~200–400 char paragraph.
/// Revealing it character-by-character signals "freshly generated for you"
/// (the same effect Apple's iOS weather AI uses). The reveal is frozen for
/// users who asked for reduced motion.
class AiSummaryCard extends ConsumerStatefulWidget {
  const AiSummaryCard({
    super.key,
    required this.placeId,
    required this.locale,
    required this.condition,
  });

  final int placeId;
  final String locale;
  final String condition;

  @override
  ConsumerState<AiSummaryCard> createState() => _AiSummaryCardState();
}

class _AiSummaryCardState extends ConsumerState<AiSummaryCard> {
  Timer? _timer;
  String _revealed = '';
  String _fullText = '';

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  void _startTypewriter(String text) {
    if (text == _fullText) return; // already revealing/revealed this text
    _fullText = text;
    _timer?.cancel();

    final reduceMotion = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    if (reduceMotion || text.isEmpty) {
      setState(() => _revealed = text);
      return;
    }

    setState(() => _revealed = '');
    var i = 0;
    final step = (text.length / 240).ceil().clamp(1, 8);
    _timer = Timer.periodic(const Duration(milliseconds: 12), (t) {
      i += step;
      if (i >= text.length) {
        t.cancel();
        if (mounted) setState(() => _revealed = text);
      } else {
        if (mounted) setState(() => _revealed = text.substring(0, i));
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final l = AppL.of(context);
    final accent = WeatherPalette.accent(widget.condition);
    final args = (placeId: widget.placeId, locale: widget.locale, audience: 'general');
    final async = ref.watch(aiSummaryProvider(args));

    // Drive the typewriter from the freshest completion.
    async.whenData((d) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _startTypewriter(d.text);
      });
    });

    final isLoading = async.isLoading;
    final hasText = _revealed.isNotEmpty;
    final stillTyping = _fullText.isNotEmpty && _revealed.length < _fullText.length;

    return Surface(
      tier: SurfaceTier.t2,
      radius: WxTokens.radiusXl,
      padding: const EdgeInsets.all(WxTokens.space5),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Sparkle ring
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(
                  color: accent.withValues(alpha: 0.16),
                  shape: BoxShape.circle,
                ),
                child: Icon(Icons.auto_awesome, size: 17, color: accent),
              ),
              const SizedBox(width: WxTokens.space3),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'AI',
                      style: TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 1.8,
                        color: Color(0xFF94A3B8),
                      ),
                    ),
                    const SizedBox(height: 1),
                    Text(
                      l.aiSummaryTitle,
                      style: const TextStyle(
                        fontFamily: 'Manrope',
                        fontSize: 17,
                        fontWeight: FontWeight.w600,
                        letterSpacing: -0.3,
                      ),
                    ),
                  ],
                ),
              ),
              // Regenerate
              IconButton(
                onPressed: isLoading
                    ? null
                    : () {
                        _fullText = '';
                        _revealed = '';
                        ref.invalidate(aiSummaryProvider(args));
                      },
                tooltip: l.aiSummaryRegenerate,
                iconSize: 18,
                color: Colors.white.withValues(alpha: 0.7),
                icon: const Icon(Icons.refresh),
              ),
            ],
          ),
          const SizedBox(height: WxTokens.space3),
          ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 44),
            child: async.when(
              loading: () => hasText
                  ? _body(stillTyping, accent)
                  : Row(
                      children: [
                        SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(strokeWidth: 2, color: accent),
                        ),
                        const SizedBox(width: WxTokens.space3),
                        Text(
                          l.aiSummaryLoading,
                          style: TextStyle(
                            fontSize: 13.5,
                            color: Colors.white.withValues(alpha: 0.6),
                          ),
                        ),
                      ],
                    ),
              error: (e, _) => Text(
                '—',
                style: TextStyle(color: Colors.white.withValues(alpha: 0.5)),
              ),
              data: (_) => _body(stillTyping, accent),
            ),
          ),
        ],
      ),
    );
  }

  Widget _body(bool stillTyping, Color accent) {
    return RichText(
      text: TextSpan(
        style: TextStyle(
          fontSize: 14,
          height: 1.5,
          color: Colors.white.withValues(alpha: 0.9),
        ),
        children: [
          TextSpan(text: _revealed),
          if (stillTyping)
            WidgetSpan(
              alignment: PlaceholderAlignment.middle,
              child: Container(
                width: 2,
                height: 15,
                margin: const EdgeInsets.only(left: 2),
                color: accent,
              ),
            ),
        ],
      ),
    );
  }
}
