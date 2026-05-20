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
///   - Each result fades + slides in with a 30ms stagger
///   - Empty state gets a glass illustration card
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
              ),
            ),

          Expanded(
            child: _results.isEmpty
                ? _EmptyState(
                    message: _ctrl.text.trim().length > 1
                        ? l.searchEmpty
                        : l.searchPlaceholder,
                  )
                : ListView.separated(
                    padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
                    itemCount: _results.length,
                    separatorBuilder: (_, __) =>
                        const SizedBox(height: WxTokens.space2),
                    itemBuilder: (ctx, i) {
                      final p = _results[i];
                      return _ResultTile(
                        place: p,
                        index: i,
                        onTap: () async {
                          await ref.read(favoritesProvider.notifier).add(p);
                          if (!context.mounted) return;
                          context.go('/forecast/${p.id}');
                        },
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}

class _ResultTile extends StatelessWidget {
  const _ResultTile({
    required this.place,
    required this.index,
    required this.onTap,
  });

  final PlaceSuggestion place;
  final int index;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Surface(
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
    ).animate(delay: (30 * index).ms).fadeIn(duration: 240.ms).slideY(
          begin: 0.1,
          end: 0,
          duration: 240.ms,
          curve: WxTokens.curveStandard,
        );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState({required this.message});
  final String message;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 56,
              height: 56,
              decoration: BoxDecoration(
                color: scheme.primary.withValues(alpha: 0.10),
                shape: BoxShape.circle,
              ),
              child: Icon(
                Icons.search,
                size: 24,
                color: scheme.primary,
              ),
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
  }
}
