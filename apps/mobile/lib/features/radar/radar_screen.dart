import 'package:flutter/material.dart';
import 'package:maplibre_gl/maplibre_gl.dart';

import '../../core/theme/tokens.dart';
import '../../l10n/gen/app_localizations.dart';
import '../../widgets/primitives/surface.dart';
import '../../widgets/primitives/wx_segmented_control.dart';

enum _RadarLayer { precipitation, clouds, wind, temperature }

class RadarScreen extends StatefulWidget {
  const RadarScreen({super.key});
  @override
  State<RadarScreen> createState() => _RadarScreenState();
}

class _RadarScreenState extends State<RadarScreen> {
  // Held only so future layer-toggle/zoom controls can hook in.
  // ignore: unused_field
  MapLibreMapController? _ctrl;
  _RadarLayer _layer = _RadarLayer.precipitation;
  double _opacity = 0.65;

  @override
  Widget build(BuildContext context) {
    const styleUrl = String.fromEnvironment(
      'MAP_STYLE_URL',
      defaultValue: 'https://demotiles.maplibre.org/style.json',
    );
    final l = AppL.of(context);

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
                  onChanged: (v) => setState(() => _layer = v),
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
                    WxSegment(
                      value: _RadarLayer.wind,
                      label: 'Wind',
                      icon: Icons.air,
                    ),
                    WxSegment(
                      value: _RadarLayer.temperature,
                      label: 'Temp',
                      icon: Icons.thermostat_outlined,
                    ),
                  ],
                ),
              ),
            ),
          ),

          // Opacity slider (bottom)
          SafeArea(
            child: Align(
              alignment: Alignment.bottomCenter,
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Surface(
                  tier: SurfaceTier.t3,
                  radius: WxTokens.radiusPill,
                  padding:
                      const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Text(
                        'OPACITY',
                        style: TextStyle(
                          fontSize: 10.5,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 1.6,
                          color: Color(0xFF94A3B8),
                        ),
                      ),
                      const SizedBox(width: 12),
                      SizedBox(
                        width: 140,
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
                            value: _opacity,
                            onChanged: (v) => setState(() => _opacity = v),
                            activeColor:
                                Theme.of(context).colorScheme.primary,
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
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
