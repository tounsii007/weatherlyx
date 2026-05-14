import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../data/api_client.dart';
import '../../data/models/weather.dart';
import '../../data/providers/favorites_provider.dart';
import '../../l10n/gen/app_localizations.dart';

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
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppL.of(context);
    return Scaffold(
      appBar: AppBar(
        title: TextField(
          autofocus: true,
          onChanged: _onChanged,
          decoration: InputDecoration(
            hintText: l.searchPlaceholder,
            border: InputBorder.none,
          ),
        ),
      ),
      body: Column(
        children: [
          if (_loading) const LinearProgressIndicator(minHeight: 2),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.all(16),
              child: Text(_error!, style: const TextStyle(color: Color(0xFFEF4444))),
            ),
          Expanded(
            child: _results.isEmpty && !_loading
                ? Center(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Text(l.searchEmpty,
                          textAlign: TextAlign.center,
                          style: const TextStyle(color: Colors.white54),),
                    ),
                  )
                : ListView.separated(
                    itemCount: _results.length,
                    separatorBuilder: (_, __) => const Divider(height: 1),
                    itemBuilder: (ctx, i) {
                      final p = _results[i];
                      return ListTile(
                        title: Text(p.name),
                        subtitle: Text([p.admin1, p.country].whereType<String>().join(' · ')),
                        trailing: p.distanceKm != null
                            ? Text('${p.distanceKm!.toStringAsFixed(0)} km',
                                style: const TextStyle(color: Colors.white54, fontSize: 12),)
                            : null,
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
