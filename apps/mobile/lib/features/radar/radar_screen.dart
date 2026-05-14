import 'package:flutter/material.dart';
import 'package:maplibre_gl/maplibre_gl.dart';

import '../../l10n/gen/app_localizations.dart';

class RadarScreen extends StatefulWidget {
  const RadarScreen({super.key});
  @override
  State<RadarScreen> createState() => _RadarScreenState();
}

class _RadarScreenState extends State<RadarScreen> {
  // Held only so future layer-toggle/zoom controls can hook in.
  // ignore: unused_field
  MapLibreMapController? _ctrl;

  @override
  Widget build(BuildContext context) {
    const styleUrl = String.fromEnvironment(
      'MAP_STYLE_URL',
      defaultValue: 'https://demotiles.maplibre.org/style.json',
    );
    return Scaffold(
      appBar: AppBar(title: Text(AppL.of(context).navRadar)),
      body: MapLibreMap(
        styleString: styleUrl,
        initialCameraPosition: const CameraPosition(target: LatLng(36.8, 10.18), zoom: 5),
        onMapCreated: (c) => _ctrl = c,
        myLocationEnabled: true,
      ),
    );
  }
}
