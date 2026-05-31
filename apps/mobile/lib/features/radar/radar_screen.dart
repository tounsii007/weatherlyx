import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:maplibre_gl/maplibre_gl.dart';

import '../../core/theme/tokens.dart';
import '../../l10n/gen/app_localizations.dart';
import '../../widgets/primitives/surface.dart';
import '../../widgets/primitives/wx_segmented_control.dart';

/// Two keyless, CDN-backed RainViewer layers — both animate. (Wind/temp would
/// need an OpenWeatherMap key, which we deliberately keep server-side and out
/// of the shipped app binary, so they're not offered here.)
enum _RadarLayer { precipitation, clouds }

class _Frame {
  const _Frame({required this.time, required this.path, required this.forecast});
  final int time; // unix seconds
  final String path; // e.g. /v2/radar/1700000000
  final bool forecast;
}

class RadarScreen extends StatefulWidget {
  const RadarScreen({super.key});
  @override
  State<RadarScreen> createState() => _RadarScreenState();
}

class _RadarScreenState extends State<RadarScreen> {
  MapLibreMapController? _ctrl;
  bool _styleReady = false;

  _RadarLayer _layer = _RadarLayer.precipitation;
  double _opacity = 0.7;

  String _host = 'https://tilecache.rainviewer.com';
  List<_Frame> _radarFrames = const [];
  List<_Frame> _satelliteFrames = const [];

  /// Layer ids currently added to the map, in frame order.
  final List<String> _addedLayerIds = [];
  int _index = 0;
  bool _playing = true;
  bool _loading = true;
  Timer? _ticker;

  List<_Frame> get _frames =>
      _layer == _RadarLayer.precipitation ? _radarFrames : _satelliteFrames;

  @override
  void initState() {
    super.initState();
    _loadManifest();
  }

  @override
  void dispose() {
    _ticker?.cancel();
    super.dispose();
  }

  Future<void> _loadManifest() async {
    try {
      final dio = Dio(BaseOptions(
        connectTimeout: const Duration(seconds: 4),
        receiveTimeout: const Duration(seconds: 6),
      ),);
      final res = await dio.get<Map<String, dynamic>>(
        'https://api.rainviewer.com/public/weather-maps.json',
      );
      final j = res.data ?? const {};
      final host = (j['host'] as String?) ?? _host;

      List<_Frame> parse(List<dynamic>? arr, {required bool forecast}) =>
          (arr ?? const [])
              .whereType<Map<String, dynamic>>()
              .where((f) => f['time'] is num && f['path'] is String)
              .map((f) => _Frame(
                    time: (f['time'] as num).toInt(),
                    path: f['path'] as String,
                    forecast: forecast,
                  ),)
              .toList(growable: false);

      final radar = j['radar'] as Map<String, dynamic>?;
      final sat = j['satellite'] as Map<String, dynamic>?;
      final radarFrames = [
        ...parse(radar?['past'] as List<dynamic>?, forecast: false),
        ...parse(radar?['nowcast'] as List<dynamic>?, forecast: true),
      ];
      final satFrames = parse(sat?['infrared'] as List<dynamic>?, forecast: false);

      if (!mounted) return;
      setState(() {
        _host = host;
        _radarFrames = radarFrames;
        _satelliteFrames = satFrames;
        _loading = false;
        // Start near the most recent observation (last non-forecast frame).
        final lastPast = radarFrames.lastIndexWhere((f) => !f.forecast);
        _index = lastPast >= 0 ? lastPast : 0;
      });
      await _rebuildLayers();
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  String _tileUrl(_Frame f) {
    // color 2 = Universal Blue (radar); options 1_1 = smooth + show-snow.
    // Satellite uses color 0 with no smoothing.
    final isRadar = _layer == _RadarLayer.precipitation;
    final color = isRadar ? 2 : 0;
    final opts = isRadar ? '1_1' : '0_0';
    return '$_host${f.path}/256/{z}/{x}/{y}/$color/$opts.png';
  }

  /// Tear down any existing frame layers and add one raster layer per frame for
  /// the active layer type. Layers start fully transparent; the ticker reveals
  /// exactly one at a time, so tiles are fetched once and animation is a cheap
  /// opacity flip (no re-download, no flicker).
  Future<void> _rebuildLayers() async {
    final ctrl = _ctrl;
    if (ctrl == null || !_styleReady) return;

    for (final id in _addedLayerIds) {
      try {
        await ctrl.removeLayer(id);
        await ctrl.removeSource(id);
      } catch (_) {/* layer may already be gone after a style reload */}
    }
    _addedLayerIds.clear();
    _ticker?.cancel();

    final frames = _frames;
    if (frames.isEmpty) return;

    for (var i = 0; i < frames.length; i++) {
      final id = 'wxlyx_frame_$i';
      await ctrl.addSource(
        id,
        RasterSourceProperties(tiles: [_tileUrl(frames[i])], tileSize: 256),
      );
      await ctrl.addLayer(id, id, const RasterLayerProperties(rasterOpacity: 0));
      _addedLayerIds.add(id);
    }

    if (_index >= frames.length) _index = frames.length - 1;
    await _showOnly(_index);
    if (_playing) _startTicker();
  }

  Future<void> _showOnly(int index) async {
    final ctrl = _ctrl;
    if (ctrl == null) return;
    for (var i = 0; i < _addedLayerIds.length; i++) {
      await ctrl.setLayerProperties(
        _addedLayerIds[i],
        RasterLayerProperties(rasterOpacity: i == index ? _opacity : 0.0),
      );
    }
  }

  void _startTicker() {
    _ticker?.cancel();
    _ticker = Timer.periodic(const Duration(milliseconds: 650), (_) {
      if (_frames.isEmpty) return;
      final next = (_index + 1) % _frames.length;
      setState(() => _index = next);
      _showOnly(next);
    });
  }

  void _togglePlay() {
    setState(() => _playing = !_playing);
    if (_playing) {
      _startTicker();
    } else {
      _ticker?.cancel();
    }
  }

  void _scrubTo(int index) {
    _ticker?.cancel();
    setState(() {
      _playing = false;
      _index = index;
    });
    _showOnly(index);
  }

  void _switchLayer(_RadarLayer layer) {
    if (layer == _layer) return;
    setState(() {
      _layer = layer;
      _index = 0;
    });
    _rebuildLayers();
  }

  String _frameLabel(_Frame f) {
    final now = DateTime.now().millisecondsSinceEpoch ~/ 1000;
    final deltaMin = ((f.time - now) / 60).round();
    if (deltaMin == 0) return 'now';
    if (deltaMin > 0) return '+${deltaMin}m';
    return '${deltaMin}m';
  }

  @override
  Widget build(BuildContext context) {
    const styleUrl = String.fromEnvironment(
      'MAP_STYLE_URL',
      defaultValue: 'https://demotiles.maplibre.org/style.json',
    );
    final l = AppL.of(context);
    final frames = _frames;
    final current = (frames.isNotEmpty && _index < frames.length) ? frames[_index] : null;

    return Scaffold(
      extendBodyBehindAppBar: true,
      appBar: AppBar(title: Text(l.navRadar)),
      body: Stack(
        children: [
          MapLibreMap(
            styleString: styleUrl,
            initialCameraPosition: const CameraPosition(
              target: LatLng(36.8, 10.18),
              zoom: 5,
            ),
            onMapCreated: (c) => _ctrl = c,
            onStyleLoadedCallback: () {
              _styleReady = true;
              _rebuildLayers();
            },
            myLocationEnabled: true,
          ),

          // Layer picker (top-center)
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.only(top: 72),
              child: Align(
                alignment: Alignment.topCenter,
                child: WxSegmentedControl<_RadarLayer>(
                  value: _layer,
                  onChanged: _switchLayer,
                  dense: true,
                  segments: const [
                    WxSegment(
                      value: _RadarLayer.precipitation,
                      label: 'Rain',
                      icon: Icons.water_drop_outlined,
                    ),
                    WxSegment(
                      value: _RadarLayer.clouds,
                      label: 'Clouds',
                      icon: Icons.cloud_outlined,
                    ),
                  ],
                ),
              ),
            ),
          ),

          if (_loading)
            const Align(
              alignment: Alignment.center,
              child: CircularProgressIndicator(),
            ),

          // Playback + time scrubber + opacity (bottom)
          SafeArea(
            child: Align(
              alignment: Alignment.bottomCenter,
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Surface(
                  tier: SurfaceTier.t3,
                  radius: WxTokens.radiusLg,
                  padding: const EdgeInsets.fromLTRB(8, 6, 14, 8),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      // Timeline row: play/pause + scrubber + frame label
                      Row(
                        children: [
                          IconButton(
                            onPressed: frames.isEmpty ? null : _togglePlay,
                            iconSize: 26,
                            color: Theme.of(context).colorScheme.primary,
                            icon: Icon(_playing ? Icons.pause_circle : Icons.play_circle),
                          ),
                          Expanded(
                            child: SliderTheme(
                              data: SliderTheme.of(context).copyWith(
                                trackHeight: 3,
                                thumbShape:
                                    const RoundSliderThumbShape(enabledThumbRadius: 7),
                                overlayShape:
                                    const RoundSliderOverlayShape(overlayRadius: 14),
                              ),
                              child: Slider(
                                value: frames.isEmpty
                                    ? 0
                                    : _index.toDouble().clamp(0, (frames.length - 1).toDouble()),
                                min: 0,
                                max: frames.isEmpty ? 1 : (frames.length - 1).toDouble(),
                                divisions: frames.length > 1 ? frames.length - 1 : null,
                                activeColor: current?.forecast ?? false
                                    ? const Color(0xFF818CF8)
                                    : Theme.of(context).colorScheme.primary,
                                onChanged: frames.isEmpty
                                    ? null
                                    : (v) => _scrubTo(v.round()),
                              ),
                            ),
                          ),
                          SizedBox(
                            width: 48,
                            child: Text(
                              current != null ? _frameLabel(current) : '—',
                              textAlign: TextAlign.right,
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                color: current?.forecast ?? false
                                    ? const Color(0xFF818CF8)
                                    : Colors.white,
                                fontFeatures: const [FontFeature.tabularFigures()],
                              ),
                            ),
                          ),
                        ],
                      ),
                      // Opacity row
                      Row(
                        children: [
                          const Padding(
                            padding: EdgeInsets.only(left: 8),
                            child: Text(
                              'OPACITY',
                              style: TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w700,
                                letterSpacing: 1.6,
                                color: Color(0xFF94A3B8),
                              ),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: SliderTheme(
                              data: SliderTheme.of(context).copyWith(
                                trackHeight: 3,
                                thumbShape:
                                    const RoundSliderThumbShape(enabledThumbRadius: 6),
                                overlayShape:
                                    const RoundSliderOverlayShape(overlayRadius: 12),
                              ),
                              child: Slider(
                                value: _opacity,
                                onChanged: (v) {
                                  setState(() => _opacity = v);
                                  _showOnly(_index);
                                },
                                activeColor: Theme.of(context).colorScheme.primary,
                              ),
                            ),
                          ),
                          SizedBox(
                            width: 38,
                            child: Text(
                              '${(_opacity * 100).round()}%',
                              textAlign: TextAlign.right,
                              style: const TextStyle(
                                fontSize: 12,
                                fontFeatures: [FontFeature.tabularFigures()],
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
