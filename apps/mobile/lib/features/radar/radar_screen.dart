import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:maplibre_gl/maplibre_gl.dart';

import '../../core/theme/tokens.dart';
import '../../l10n/gen/app_localizations.dart';
import '../../widgets/primitives/surface.dart';
import '../../widgets/primitives/wx_segmented_control.dart';

/// All five map layers, served securely through the backend tile proxy
/// (`/v1/radar/...`) so the OpenWeatherMap key never ships in the app binary.
///
///   - [precipitation] + [satellite] carry a time dimension and animate through
///     the RainViewer frame timeline.
///   - [clouds], [wind], [temperature] are static OWM overlays (no timeline).
enum _RadarLayer { precipitation, satellite, clouds, wind, temperature }

extension _RadarLayerX on _RadarLayer {
  /// Path segment expected by the backend proxy (`/v1/radar/tiles/<slug>/...`).
  String get slug => switch (this) {
        _RadarLayer.precipitation => 'precipitation',
        _RadarLayer.satellite => 'satellite',
        _RadarLayer.clouds => 'clouds',
        _RadarLayer.wind => 'wind',
        _RadarLayer.temperature => 'temperature',
      };

  bool get animated =>
      this == _RadarLayer.precipitation || this == _RadarLayer.satellite;
}

class _Frame {
  const _Frame({required this.time, required this.path, required this.forecast});
  final int time; // unix seconds
  final String path; // e.g. /v2/radar/1700000000
  final bool forecast;
}

/// Resolve the backend radar base from the same compile-time env the data
/// layer uses (`api_client.dart`). The map SDK fetches these tile URLs directly
/// (outside Dio), so we hand it a plain reachable base.
String _radarBase() {
  const base = String.fromEnvironment(
    'WEATHERLY_API_URL',
    defaultValue: 'http://10.0.2.2:4000',
  );
  return '$base/v1/radar';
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

  List<_Frame> _radarFrames = const [];
  List<_Frame> _satelliteFrames = const [];

  /// Layer ids currently added to the map, in frame order.
  final List<String> _addedLayerIds = [];
  int _index = 0;
  bool _playing = true;
  bool _loading = true;
  Timer? _ticker;

  List<_Frame> get _frames => switch (_layer) {
        _RadarLayer.precipitation => _radarFrames,
        _RadarLayer.satellite => _satelliteFrames,
        _ => const [],
      };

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
      // Backend reshapes RainViewer to { host, radar, nowcast, satellite } and
      // caches it (~60s) — one stable contract shared with the web client.
      final res = await dio.get<Map<String, dynamic>>('${_radarBase()}/frames');
      final j = res.data ?? const {};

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

      final radarFrames = [
        ...parse(j['radar'] as List<dynamic>?, forecast: false),
        ...parse(j['nowcast'] as List<dynamic>?, forecast: true),
      ];
      final satFrames = parse(j['satellite'] as List<dynamic>?, forecast: false);

      if (!mounted) return;
      setState(() {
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

  /// Tile URL template for the active layer, routed through the backend proxy.
  /// `{z}/{x}/{y}` are substituted by the map SDK. Animated layers append the
  /// validated RainViewer `?path=` for the given frame; static OWM layers omit
  /// it (the backend serves the latest tile with its server-side key).
  String _tileUrl({_Frame? frame}) {
    final base = '${_radarBase()}/tiles/${_layer.slug}/{z}/{x}/{y}';
    if (frame != null) {
      return '$base?path=${Uri.encodeQueryComponent(frame.path)}';
    }
    return base;
  }

  /// Tear down existing layers and rebuild for the active layer.
  ///
  /// Animated layers add one raster layer per frame (all transparent; the
  /// ticker reveals exactly one at a time, so tiles are fetched once and
  /// animation is a cheap opacity flip). Static layers add a single overlay.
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

    if (!_layer.animated) {
      // Single static overlay (clouds / wind / temperature).
      const id = 'wxlyx_static';
      await ctrl.addSource(
        id,
        RasterSourceProperties(tiles: [_tileUrl()], tileSize: 256),
      );
      await ctrl.addLayer(id, id, RasterLayerProperties(rasterOpacity: _opacity));
      _addedLayerIds.add(id);
      return;
    }

    final frames = _frames;
    if (frames.isEmpty) return;

    for (var i = 0; i < frames.length; i++) {
      final id = 'wxlyx_frame_$i';
      await ctrl.addSource(
        id,
        RasterSourceProperties(tiles: [_tileUrl(frame: frames[i])], tileSize: 256),
      );
      await ctrl.addLayer(id, id, const RasterLayerProperties(rasterOpacity: 0));
      _addedLayerIds.add(id);
    }

    if (_index >= frames.length) _index = frames.length - 1;
    await _showOnly(_index);
    if (_playing && !_reducedMotion) _startTicker();
  }

  bool get _reducedMotion =>
      MediaQuery.maybeOf(context)?.disableAnimations ?? false;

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
    if (_playing && !_reducedMotion) {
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
      // Re-seat the playhead on the new animated layer's latest observation.
      if (layer.animated) {
        final f = _frames;
        final lastPast = f.lastIndexWhere((fr) => !fr.forecast);
        _index = lastPast >= 0 ? lastPast : 0;
        _playing = true;
      } else {
        _index = 0;
      }
    });
    _rebuildLayers();
  }

  /// Relative frame label, e.g. "−40m", "now", "+30m".
  String _frameLabel(_Frame f, AppL l) {
    final now = DateTime.now().millisecondsSinceEpoch ~/ 1000;
    final deltaMin = ((f.time - now) / 60).round();
    if (deltaMin == 0) return l.radarNow;
    if (deltaMin > 0) return '+${deltaMin}m';
    return '−${deltaMin.abs()}m';
  }

  /// Absolute, locale-aware clock for the current frame (respects 24h setting).
  String _frameClock(_Frame f) {
    final dt = DateTime.fromMillisecondsSinceEpoch(f.time * 1000);
    return MaterialLocalizations.of(context)
        .formatTimeOfDay(TimeOfDay.fromDateTime(dt));
  }

  @override
  Widget build(BuildContext context) {
    const styleUrl = String.fromEnvironment(
      'MAP_STYLE_URL',
      defaultValue: 'https://demotiles.maplibre.org/style.json',
    );
    final l = AppL.of(context);
    final cs = Theme.of(context).colorScheme;
    final frames = _frames;
    final showTimeline = _layer.animated;
    final current =
        (frames.isNotEmpty && _index < frames.length) ? frames[_index] : null;
    const forecastTone = _kForecastTone;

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
                  segments: [
                    WxSegment(
                      value: _RadarLayer.precipitation,
                      label: l.radarLayerPrecipitation,
                      icon: Icons.water_drop_outlined,
                    ),
                    WxSegment(
                      value: _RadarLayer.satellite,
                      label: l.radarLayerSatellite,
                      icon: Icons.satellite_alt_outlined,
                    ),
                    WxSegment(
                      value: _RadarLayer.clouds,
                      label: l.radarLayerClouds,
                      icon: Icons.cloud_outlined,
                    ),
                    WxSegment(
                      value: _RadarLayer.wind,
                      label: l.radarLayerWind,
                      icon: Icons.air_outlined,
                    ),
                    WxSegment(
                      value: _RadarLayer.temperature,
                      label: l.radarLayerTemperature,
                      icon: Icons.thermostat_outlined,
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

          // Legend + playback + scrubber + opacity (bottom)
          SafeArea(
            child: Align(
              alignment: Alignment.bottomCenter,
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Surface(
                  tier: SurfaceTier.t3,
                  radius: WxTokens.radiusLg,
                  padding: const EdgeInsets.fromLTRB(12, 10, 14, 10),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      // Colour legend for the active layer.
                      _RadarLegend(layer: _layer),
                      const SizedBox(height: 10),

                      // Timeline row (animated layers only): play/pause +
                      // scrubber + live/forecast badge + relative label.
                      if (showTimeline) ...[
                        Row(
                          children: [
                            IconButton(
                              onPressed: frames.isEmpty ? null : _togglePlay,
                              iconSize: 26,
                              color: cs.primary,
                              icon: Icon(
                                _playing ? Icons.pause_circle : Icons.play_circle,
                              ),
                            ),
                            Expanded(
                              child: SliderTheme(
                                data: SliderTheme.of(context).copyWith(
                                  trackHeight: 3,
                                  thumbShape: const RoundSliderThumbShape(
                                    enabledThumbRadius: 7,
                                  ),
                                  overlayShape: const RoundSliderOverlayShape(
                                    overlayRadius: 14,
                                  ),
                                ),
                                child: Slider(
                                  value: frames.isEmpty
                                      ? 0
                                      : _index.toDouble().clamp(
                                          0,
                                          (frames.length - 1).toDouble(),
                                        ),
                                  min: 0,
                                  max: frames.isEmpty
                                      ? 1
                                      : (frames.length - 1).toDouble(),
                                  divisions: frames.length > 1
                                      ? frames.length - 1
                                      : null,
                                  activeColor: (current?.forecast ?? false)
                                      ? forecastTone
                                      : cs.primary,
                                  onChanged: frames.isEmpty
                                      ? null
                                      : (v) => _scrubTo(v.round()),
                                ),
                              ),
                            ),
                            SizedBox(
                              width: 48,
                              child: Text(
                                current != null ? _frameLabel(current, l) : '—',
                                textAlign: TextAlign.right,
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                  color: (current?.forecast ?? false)
                                      ? forecastTone
                                      : cs.onSurface,
                                  fontFeatures: const [
                                    FontFeature.tabularFigures(),
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ),
                        // Live/forecast indicator + absolute clock.
                        if (current != null)
                          Padding(
                            padding: const EdgeInsets.only(left: 8, right: 2),
                            child: Row(
                              mainAxisAlignment:
                                  MainAxisAlignment.spaceBetween,
                              children: [
                                Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Container(
                                      width: 7,
                                      height: 7,
                                      decoration: BoxDecoration(
                                        shape: BoxShape.circle,
                                        color: current.forecast
                                            ? forecastTone
                                            : _kLiveTone,
                                      ),
                                    ),
                                    const SizedBox(width: 6),
                                    Text(
                                      current.forecast
                                          ? l.radarForecast
                                          : l.radarLive,
                                      style: TextStyle(
                                        fontSize: 11,
                                        fontWeight: FontWeight.w700,
                                        letterSpacing: 1.2,
                                        color: current.forecast
                                            ? forecastTone
                                            : cs.onSurfaceVariant,
                                      ),
                                    ),
                                  ],
                                ),
                                Text(
                                  _frameClock(current),
                                  style: TextStyle(
                                    fontSize: 12,
                                    color: cs.onSurfaceVariant,
                                    fontFeatures: const [
                                      FontFeature.tabularFigures(),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          ),
                        const SizedBox(height: 6),
                      ],

                      // Opacity row (all layers).
                      Row(
                        children: [
                          Padding(
                            padding: const EdgeInsets.only(left: 8),
                            child: Text(
                              l.radarOpacity.toUpperCase(),
                              style: TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w700,
                                letterSpacing: 1.6,
                                color: cs.onSurfaceVariant,
                              ),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: SliderTheme(
                              data: SliderTheme.of(context).copyWith(
                                trackHeight: 3,
                                thumbShape: const RoundSliderThumbShape(
                                  enabledThumbRadius: 6,
                                ),
                                overlayShape: const RoundSliderOverlayShape(
                                  overlayRadius: 12,
                                ),
                              ),
                              child: Slider(
                                value: _opacity,
                                onChanged: (v) {
                                  setState(() => _opacity = v);
                                  _showOnly(_layer.animated ? _index : 0);
                                },
                                activeColor: cs.primary,
                              ),
                            ),
                          ),
                          SizedBox(
                            width: 38,
                            child: Text(
                              '${(_opacity * 100).round()}%',
                              textAlign: TextAlign.right,
                              style: TextStyle(
                                fontSize: 12,
                                color: cs.onSurface,
                                fontFeatures: const [
                                  FontFeature.tabularFigures(),
                                ],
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

/// Forecast/nowcast accent — the indigo used for "future" frames app-wide.
/// A fixed semantic-state colour (not a surface token), kept readable on both
/// the light and dark glass surfaces. Mirrors the web's `FORECAST_TONE`.
const Color _kForecastTone = Color(0xFF818CF8);

/// "Live" indicator dot — emerald positive/now tone, readable on both themes.
const Color _kLiveTone = Color(0xFF34D399);

/// Per-layer colour legend.
///
/// Each gradient mirrors the *fixed scientific palette baked into the upstream
/// tiles* (RainViewer "Universal Blue" radar, its IR satellite ramp, and the
/// OWM clouds/wind/temperature ramps) — data-domain colours in the same spirit
/// as the AQI / UV scales elsewhere in the app, deliberately not surface
/// tokens, because a legend has to match the pixels painted on the map. The
/// surrounding chrome (labels) stays on the theme's [ColorScheme].
class _RadarLegend extends StatelessWidget {
  const _RadarLegend({required this.layer});
  final _RadarLayer layer;

  // Gradient stops + end labels per layer. `min`/`max` are AppL getters.
  static const _stops = <_RadarLayer, List<Color>>{
    _RadarLayer.precipitation: [
      Color(0xFF63B3FF),
      Color(0xFF2563EB),
      Color(0xFF22D3EE),
      Color(0xFF22C55E),
      Color(0xFFEAB308),
      Color(0xFFF97316),
      Color(0xFFEF4444),
      Color(0xFF7C3AED),
    ],
    _RadarLayer.satellite: [
      Color(0xFF1E293B),
      Color(0xFF475569),
      Color(0xFF94A3B8),
      Color(0xFFE2E8F0),
      Color(0xFFFFFFFF),
    ],
    _RadarLayer.clouds: [
      Color(0x11E2E8F0),
      Color(0x8CE2E8F0),
      Color(0xF2F1F5F9),
    ],
    _RadarLayer.wind: [
      Color(0xFFA7F3D0),
      Color(0xFF38BDF8),
      Color(0xFF6366F1),
      Color(0xFF7C3AED),
    ],
    _RadarLayer.temperature: [
      Color(0xFF7C3AED),
      Color(0xFF2563EB),
      Color(0xFF22D3EE),
      Color(0xFF22C55E),
      Color(0xFFEAB308),
      Color(0xFFF97316),
      Color(0xFFEF4444),
    ],
  };

  String _minLabel(AppL l) => switch (layer) {
        _RadarLayer.precipitation => l.radarLegendLight,
        _RadarLayer.satellite => l.radarLegendWarm,
        _RadarLayer.clouds => l.radarLegendClear,
        _RadarLayer.wind => l.radarLegendCalm,
        _RadarLayer.temperature => l.radarLegendCold,
      };

  String _maxLabel(AppL l) => switch (layer) {
        _RadarLayer.precipitation => l.radarLegendHeavy,
        _RadarLayer.satellite => l.radarLegendCold,
        _RadarLayer.clouds => l.radarLegendOvercast,
        _RadarLayer.wind => l.radarLegendStrong,
        _RadarLayer.temperature => l.radarLegendHot,
      };

  @override
  Widget build(BuildContext context) {
    final l = AppL.of(context);
    final cs = Theme.of(context).colorScheme;
    final stops = _stops[layer] ?? const [];
    final labelStyle = TextStyle(
      fontSize: 10,
      fontWeight: FontWeight.w600,
      color: cs.onSurfaceVariant,
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          height: 8,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(WxTokens.radiusPill),
            gradient: LinearGradient(colors: stops),
            border: Border.all(
              color: cs.onSurface.withValues(alpha: WxTokens.borderAlphaMd),
            ),
          ),
        ),
        const SizedBox(height: 4),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(_minLabel(l), style: labelStyle),
            Text(_maxLabel(l), style: labelStyle),
          ],
        ),
      ],
    );
  }
}
