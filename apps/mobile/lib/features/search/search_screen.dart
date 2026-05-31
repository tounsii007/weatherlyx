import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/theme/tokens.dart';
import '../../data/api_client.dart';
import '../../data/models/weather.dart';
import '../../data/providers/favorites_provider.dart';
import '../../l10n/gen/app_localizations.dart';
import '../../widgets/primitives/surface.dart';

/// SearchScreen — debounced place search with staggered list reveal.
///
/// Visual upgrades over the original:
///   - Search field embedded in a Surface tier-1 pill with a focus glow
///   - Loading spinner inside the field instead of a top progress bar
///   - Result rows are Surface tiles with a tinted MapPin avatar
///   - Each result fades + slides in with a springy, capped stagger
///   - First-search loading shows shimmering skeleton rows
///   - Distinct "type to search" vs "no matches" empty states, each with a
///     gentle entrance; bodies cross-fade via an [AnimatedSwitcher]
///
/// All motion is gated on [MediaQuery.disableAnimations] — under reduced
/// motion every state renders statically with a plain swap.
class SearchScreen extends ConsumerStatefulWidget {
  const SearchScreen({super.key});
  @override
  ConsumerState<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends ConsumerState<SearchScreen> {
  Timer? _debounce;
  List<PlaceSuggestion> _results = const [];
  bool _loading = false;
  String? _error;
  final FocusNode _focus = FocusNode();
  final TextEditingController _ctrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _focus.requestFocus());
  }

  void _onChanged(String q) {
    _debounce?.cancel();
    if (q.trim().length < 2) {
      setState(() {
        _results = const [];
        _error = null;
      });
      return;
    }
    _debounce = Timer(const Duration(milliseconds: 200), () => _doSearch(q));
  }

  Future<void> _doSearch(String q) async {
    setState(() => _loading = true);
    try {
      final api = ref.read(apiProvider);
      final lang = Localizations.localeOf(context).languageCode;
      final results = await api.searchPlaces(q, lang: lang);
      if (!mounted) return;
      setState(() {
        _results = results;
        _loading = false;
        _error = null;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = AppL.of(context).errorsGeneric;
      });
    }
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _focus.dispose();
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppL.of(context);
    final scheme = Theme.of(context).colorScheme;
    final reduced = MediaQuery.maybeOf(context)?.disableAnimations ?? false;

    return Scaffold(
      appBar: AppBar(title: Text(l.commonSearch)),
      body: Column(
        children: [
          // Search input row
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
            child: Surface(
              tier: SurfaceTier.t1,
              radius: WxTokens.radiusPill,
              padding: const EdgeInsets.symmetric(horizontal: 14),
              child: SizedBox(
                height: 48,
                child: Row(
                  children: [
                    Icon(
                      Icons.search,
                      size: 18,
                      color: scheme.onSurface.withValues(alpha: 0.6),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: TextField(
                        controller: _ctrl,
                        focusNode: _focus,
                        onChanged: _onChanged,
                        decoration: InputDecoration(
                          hintText: l.searchPlaceholder,
                          border: InputBorder.none,
                          isCollapsed: true,
                          hintStyle: TextStyle(
                            color: scheme.onSurface.withValues(alpha: 0.45),
                          ),
                        ),
                        textInputAction: TextInputAction.search,
                      ),
                    ),
                    if (_loading)
                      const SizedBox(
                        width: 16,
                        height: 16,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      ),
                    if (!_loading && _ctrl.text.isNotEmpty)
                      IconButton(
                        icon: const Icon(Icons.close, size: 18),
                        onPressed: () {
                          _ctrl.clear();
                          _onChanged('');
                        },
                      ),
                  ],
                ),
              ),
            ),
          ),

          if (_error != null)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Surface(
                tier: SurfaceTier.t2,
                radius: WxTokens.radiusMd,
                padding: const EdgeInsets.all(12),
                child: Row(
                  children: [
                    const Icon(
                      Icons.error_outline,
                      color: Color(0xFFEF4444),
                      size: 20,
                    ),
                    const SizedBox(width: 10),
                    Expanded(child: Text(_error!)),
                  ],
                ),
              ).withReveal(
                reduced: reduced,
                // Error banner drops in with a tiny settle.
                builder: (w) => w.animate().fadeIn(duration: 220.ms).slideY(
                      begin: -0.25,
                      end: 0,
                      duration: 320.ms,
                      curve: WxTokens.curveSpring,
                    ),
              ),
            ),

          Expanded(child: _buildBody(context, l, reduced)),
        ],
      ),
    );
  }

  /// Result body — switches between four states:
  ///   - first-search loading → animated skeleton rows (only when we have no
  ///     stale results to keep on screen)
  ///   - no results after a real query → "no matches" state
  ///   - idle / too-short query → "type to search" prompt
  ///   - results → staggered list
  ///
  /// The branch is wrapped in an [AnimatedSwitcher] so the transition between
  /// states cross-fades rather than popping. All of it degrades to a plain
  /// swap under reduced motion.
  Widget _buildBody(BuildContext context, AppL l, bool reduced) {
    final query = _ctrl.text.trim();
    final searched = query.length > 1;

    late final Widget body;
    if (_results.isEmpty && _loading) {
      body = _SkeletonList(key: const ValueKey('loading'), reduced: reduced);
    } else if (_results.isEmpty && searched && !_loading) {
      body = _EmptyState(
        key: const ValueKey('no-results'),
        icon: Icons.travel_explore,
        message: l.searchEmpty,
        reduced: reduced,
      );
    } else if (_results.isEmpty) {
      body = _EmptyState(
        key: const ValueKey('prompt'),
        icon: Icons.search,
        message: l.searchPlaceholder,
        reduced: reduced,
      );
    } else {
      body = ListView.separated(
        key: const ValueKey('results'),
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
        itemCount: _results.length,
        separatorBuilder: (_, __) => const SizedBox(height: WxTokens.space2),
        itemBuilder: (ctx, i) {
          final p = _results[i];
          return _ResultTile(
            place: p,
            index: i,
            reduced: reduced,
            onTap: () async {
              await ref.read(favoritesProvider.notifier).add(p);
              if (!context.mounted) return;
              context.go('/forecast/${p.id}');
            },
          );
        },
      );
    }

    if (reduced) return body;
    return AnimatedSwitcher(
      duration: WxTokens.durationFlow,
      switchInCurve: WxTokens.curveStandard,
      switchOutCurve: WxTokens.curveStandard,
      child: body,
    );
  }
}

/// Small motion helper: applies [builder] only when motion is allowed,
/// otherwise returns the widget untouched. Keeps call sites readable when a
/// single widget needs a one-off gated entrance.
extension _RevealX on Widget {
  Widget withReveal({
    required bool reduced,
    required Widget Function(Widget) builder,
  }) =>
      reduced ? this : builder(this);
}

class _ResultTile extends StatelessWidget {
  const _ResultTile({
    required this.place,
    required this.index,
    required this.onTap,
    required this.reduced,
  });

  final PlaceSuggestion place;
  final int index;
  final VoidCallback onTap;
  final bool reduced;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final tile = Surface(
      tier: SurfaceTier.t2,
      radius: WxTokens.radiusMd,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      onTap: onTap,
      child: Row(
        children: [
          Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(
              color: scheme.primary.withValues(alpha: 0.15),
              shape: BoxShape.circle,
            ),
            child: Icon(
              Icons.location_on_outlined,
              color: scheme.primary,
              size: 18,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  place.name,
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w600,
                  ),
                  overflow: TextOverflow.ellipsis,
                ),
                if (place.admin1 != null || place.country.isNotEmpty)
                  Text(
                    [place.admin1, place.country]
                        .whereType<String>()
                        .where((s) => s.isNotEmpty)
                        .join(' · '),
                    style: TextStyle(
                      fontSize: 12,
                      color: scheme.onSurface.withValues(alpha: 0.6),
                    ),
                    overflow: TextOverflow.ellipsis,
                  ),
              ],
            ),
          ),
          if (place.distanceKm != null)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
              decoration: BoxDecoration(
                color: Colors.white.withValues(alpha: 0.05),
                borderRadius: BorderRadius.circular(WxTokens.radiusPill),
                border: Border.all(
                  color: Colors.white.withValues(alpha: 0.10),
                  width: 0.6,
                ),
              ),
              child: Text(
                '${place.distanceKm!.toStringAsFixed(0)} km',
                style: TextStyle(
                  fontSize: 11,
                  color: scheme.onSurface.withValues(alpha: 0.7),
                  fontFeatures: const [FontFeature.tabularFigures()],
                ),
              ),
            ),
        ],
      ),
    );

    if (reduced) return tile;
    // Cap the cascade so long result sets still finish revealing quickly.
    final delay = (30 * (index.clamp(0, 12))).ms;
    return tile.animate(delay: delay).fadeIn(duration: 240.ms).slideY(
          begin: 0.12,
          end: 0,
          duration: 300.ms,
          curve: WxTokens.curveSpring,
        );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState({
    super.key,
    required this.message,
    required this.icon,
    required this.reduced,
  });

  final String message;
  final IconData icon;
  final bool reduced;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final badge = Container(
      width: 56,
      height: 56,
      decoration: BoxDecoration(
        color: scheme.primary.withValues(alpha: 0.10),
        shape: BoxShape.circle,
      ),
      child: Icon(icon, size: 24, color: scheme.primary),
    );

    final content = Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (reduced)
              badge
            else
              // Badge fades up with a gentle spring overshoot on the scale.
              badge.animate().fadeIn(duration: 320.ms).scale(
                    begin: const Offset(0.8, 0.8),
                    end: const Offset(1, 1),
                    duration: 420.ms,
                    curve: WxTokens.curveSpring,
                  ),
            const SizedBox(height: 12),
            Text(
              message,
              textAlign: TextAlign.center,
              style: TextStyle(
                color: scheme.onSurface.withValues(alpha: 0.6),
                fontSize: 14,
              ),
            ),
          ],
        ),
      ),
    );

    if (reduced) return content;
    // Whole block eases in a touch after the badge for a layered reveal.
    return content
        .animate()
        .fadeIn(duration: 360.ms, curve: WxTokens.curveStandard);
  }
}

/// Loading skeleton — a short column of shimmering placeholder rows shown
/// while the first query is in flight (before we have any results to keep on
/// screen). Mirrors the [_ResultTile] silhouette: avatar + two text lines.
/// Under reduced motion the rows render as static muted placeholders.
class _SkeletonList extends StatelessWidget {
  const _SkeletonList({super.key, required this.reduced});
  final bool reduced;

  @override
  Widget build(BuildContext context) {
    return ListView.separated(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
      itemCount: 6,
      separatorBuilder: (_, __) => const SizedBox(height: WxTokens.space2),
      itemBuilder: (ctx, i) => _SkeletonTile(index: i, reduced: reduced),
    );
  }
}

class _SkeletonTile extends StatelessWidget {
  const _SkeletonTile({required this.index, required this.reduced});
  final int index;
  final bool reduced;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final bone = scheme.onSurface.withValues(alpha: 0.08);

    Widget block(double w, double h) => Container(
          width: w,
          height: h,
          decoration: BoxDecoration(
            color: bone,
            borderRadius: BorderRadius.circular(WxTokens.radiusXs),
          ),
        );

    final tile = Surface(
      tier: SurfaceTier.t2,
      radius: WxTokens.radiusMd,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      child: Row(
        children: [
          Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(color: bone, shape: BoxShape.circle),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                block(double.infinity, 12),
                const SizedBox(height: 8),
                block(120, 10),
              ],
            ),
          ),
        ],
      ),
    );

    if (reduced) return tile;
    // Inner layer: a soft shimmer that loops for as long as we're waiting.
    final shimmering = tile.animate(onPlay: (c) => c.repeat()).shimmer(
          delay: (200 * index).ms,
          duration: 1200.ms,
          color: scheme.onSurface.withValues(alpha: 0.06),
        );

    // Outer layer: a one-shot staggered entrance so the rows fan in on appear.
    return shimmering
        .animate(delay: (60 * index).ms)
        .fadeIn(duration: 260.ms)
        .slideY(
          begin: 0.12,
          end: 0,
          duration: 320.ms,
          curve: WxTokens.curveStandard,
        );
  }
}
