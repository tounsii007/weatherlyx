import 'package:flutter/material.dart';

import '../core/theme/tokens.dart';
import '../data/models/weather.dart';
import '../l10n/gen/app_localizations.dart';
import 'primitives/section_header.dart';
import 'primitives/surface.dart';

/// AirQualityCard — AQI headline + 24h sparkline, full 6-pollutant breakdown
/// (with the dominant pollutant highlighted), a one-line health note and
/// labelled pollen bands. Mirrors the web `AirQualityCard`; hidden entirely
/// when the provider returned no air-quality data for these coords.
class AirQualityCard extends StatelessWidget {
  const AirQualityCard({super.key, required this.data});

  final AirQuality data;

  @override
  Widget build(BuildContext context) {
    final l = AppL.of(context);
    final tone = _aqiColor(data.category);
    final muted = Theme.of(context).colorScheme.onSurfaceVariant;
    final pollutants = <_PollutantData>[
      _PollutantData('PM2.5', data.pm25, _ratio(data.pm25, 25)),
      _PollutantData('PM10', data.pm10, _ratio(data.pm10, 50)),
      _PollutantData('O₃', data.o3, _ratio(data.o3, 120)),
      _PollutantData('NO₂', data.no2, _ratio(data.no2, 40)),
      _PollutantData('SO₂', data.so2, _ratio(data.so2, 40)),
      _PollutantData('CO', data.co, _ratio(data.co, 4000)),
    ];
    // The pollutant sitting highest against its guideline is the one driving
    // the index — flag it so the eye lands on what actually matters here.
    final dominant = _dominant(pollutants);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SectionHeader(eyebrow: l.airEyebrow, title: l.airTitle),
        Surface(
          tier: SurfaceTier.t2,
          radius: WxTokens.radiusLg,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Headline AQI + sparkline
              Row(
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      color: tone.withValues(alpha: 0.16),
                      shape: BoxShape.circle,
                    ),
                    child: Icon(Icons.air, size: 22, color: tone),
                  ),
                  const SizedBox(width: WxTokens.space3),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          data.aqi.round().toString(),
                          style: const TextStyle(
                            fontFamily: 'Manrope',
                            fontSize: 26,
                            fontWeight: FontWeight.w600,
                            height: 1.0,
                            fontFeatures: [FontFeature.tabularFigures()],
                          ),
                        ),
                        Text(
                          '${_categoryLabel(data.category, l)} · ${data.aqiScale == 'us-epa' ? l.airScaleUs : l.airScaleEu}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 11.5, color: tone),
                        ),
                      ],
                    ),
                  ),
                  if (data.hourly != null && data.hourly!.length > 1) ...[
                    const SizedBox(width: WxTokens.space2),
                    SizedBox(
                      width: 96,
                      height: 34,
                      child: CustomPaint(
                        painter: _AqiSparkline(hours: data.hourly!),
                      ),
                    ),
                  ],
                ],
              ),
              // One-line health guidance derived from the category band.
              const SizedBox(height: WxTokens.space3),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(Icons.health_and_safety_outlined, size: 14, color: muted),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      _healthGuidance(data.category, l),
                      style: TextStyle(fontSize: 12, height: 1.35, color: muted),
                    ),
                  ),
                ],
              ),
              if (dominant != null) ...[
                const SizedBox(height: 6),
                _DominantNote(label: dominant.label, tone: tone, l: l),
              ],
              const SizedBox(height: WxTokens.space4),
              // Pollutant grid — all six, two rows of three. A fixed tile
              // height keeps the label + value from clipping on narrow phones
              // where an aspect ratio would crush them.
              GridView(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 3,
                  mainAxisSpacing: WxTokens.space3,
                  crossAxisSpacing: WxTokens.space3,
                  mainAxisExtent: 58,
                ),
                children: [
                  for (final p in pollutants)
                    _Pollutant(
                      label: p.label,
                      value: p.value,
                      highlight: dominant != null && p.label == dominant.label,
                      tone: tone,
                    ),
                ],
              ),
              // Pollen
              if (data.pollen?.hasAny ?? false) ...[
                const SizedBox(height: WxTokens.space4),
                Text(
                  l.pollenTitle.toUpperCase(),
                  style: TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 1.6,
                    color: muted,
                  ),
                ),
                const SizedBox(height: WxTokens.space2),
                Row(
                  children: [
                    Expanded(child: _PollenTile(label: l.pollenGrass, value: data.pollen!.grass, l: l)),
                    const SizedBox(width: WxTokens.space2),
                    Expanded(child: _PollenTile(label: l.pollenTree, value: data.pollen!.tree, l: l)),
                    const SizedBox(width: WxTokens.space2),
                    Expanded(child: _PollenTile(label: l.pollenWeed, value: data.pollen!.weed, l: l)),
                  ],
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }

  /// Concentration as a fraction of a rough per-pollutant guideline value, so
  /// pollutants on different scales can be compared on one axis. Null/zero
  /// readings yield null (excluded from the "dominant" race).
  static double? _ratio(double? value, double reference) {
    if (value == null || value <= 0) return null;
    return value / reference;
  }

  /// The pollutant with the highest guideline ratio, when one is meaningfully
  /// elevated (>= 30% of its guideline) — otherwise none stands out.
  static _PollutantData? _dominant(List<_PollutantData> all) {
    _PollutantData? top;
    for (final p in all) {
      final r = p.ratio;
      if (r == null) continue;
      if (top == null || r > top.ratio!) top = p;
    }
    if (top == null || (top.ratio ?? 0) < 0.3) return null;
    return top;
  }
}

@immutable
class _PollutantData {
  const _PollutantData(this.label, this.value, this.ratio);
  final String label;
  final double? value;
  final double? ratio;
}

class _DominantNote extends StatelessWidget {
  const _DominantNote({required this.label, required this.tone, required this.l});
  final String label;
  final Color tone;
  final AppL l;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: tone.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(WxTokens.radiusPill),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(Icons.trending_up, size: 12, color: tone),
          const SizedBox(width: 4),
          Text(
            l.airMainPollutant(label),
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w600,
              color: tone,
            ),
          ),
        ],
      ),
    );
  }
}

class _Pollutant extends StatelessWidget {
  const _Pollutant({
    required this.label,
    required this.value,
    required this.highlight,
    required this.tone,
  });
  final String label;
  final double? value;
  final bool highlight;
  final Color tone;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final muted = scheme.onSurfaceVariant;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
      decoration: BoxDecoration(
        color: highlight ? tone.withValues(alpha: 0.10) : null,
        borderRadius: BorderRadius.circular(WxTokens.radiusMd),
        border: highlight
            ? Border.all(color: tone.withValues(alpha: 0.30), width: 0.8)
            : null,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 10.5,
              fontWeight: FontWeight.w600,
              letterSpacing: 0.6,
              color: highlight ? tone : muted,
            ),
          ),
          const SizedBox(height: 3),
          Row(
            crossAxisAlignment: CrossAxisAlignment.baseline,
            textBaseline: TextBaseline.alphabetic,
            children: [
              Flexible(
                child: Text(
                  value != null ? _fmt(value!) : '—',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontFamily: 'Manrope',
                    fontSize: 15,
                    fontWeight: FontWeight.w500,
                    fontFeatures: [FontFeature.tabularFigures()],
                  ),
                ),
              ),
              const SizedBox(width: 2),
              Text(
                'µg/m³',
                style: TextStyle(fontSize: 8.5, color: muted.withValues(alpha: 0.8)),
              ),
            ],
          ),
        ],
      ),
    );
  }

  /// Compact reading — large concentrations (CO) drop the decimal so tiles
  /// stay tidy; small ones keep one place for resolution.
  static String _fmt(double v) =>
      v >= 100 ? v.round().toString() : v.toStringAsFixed(1);
}

class _PollenTile extends StatelessWidget {
  const _PollenTile({required this.label, required this.value, required this.l});
  final String label;
  final double? value;
  final AppL l;

  @override
  Widget build(BuildContext context) {
    final tone = _pollenColor(value);
    final muted = Theme.of(context).colorScheme.onSurfaceVariant;
    return Surface(
      tier: SurfaceTier.t1,
      radius: WxTokens.radiusMd,
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label.toUpperCase(),
            style: TextStyle(
              fontSize: 9.5,
              fontWeight: FontWeight.w700,
              letterSpacing: 1.0,
              color: muted,
            ),
          ),
          const SizedBox(height: 3),
          Text(
            value != null ? _pollenSeverity(value!, l) : '—',
            style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: tone),
          ),
        ],
      ),
    );
  }
}

class _AqiSparkline extends CustomPainter {
  _AqiSparkline({required this.hours});
  final List<AirQualityHour> hours;

  @override
  void paint(Canvas canvas, Size size) {
    final values = hours.map((h) => h.aqi).whereType<double>().toList();
    if (values.length < 2) return;
    final min = values.reduce((a, b) => a < b ? a : b);
    final max = values.reduce((a, b) => a > b ? a : b);
    final range = (max - min).clamp(20, 500).toDouble();

    final path = Path();
    for (var i = 0; i < hours.length; i++) {
      final v = hours[i].aqi ?? min;
      final x = (i / (hours.length - 1)) * size.width;
      final y = size.height - ((v - min) / range) * size.height;
      if (i == 0) {
        path.moveTo(x, y);
      } else {
        path.lineTo(x, y);
      }
    }

    final stroke = max > 100
        ? const Color(0xFFEF4444)
        : max > 60
            ? const Color(0xFFF59E0B)
            : max > 40
                ? const Color(0xFF38BDF8)
                : const Color(0xFF22C55E);

    canvas.drawPath(
      path,
      Paint()
        ..color = stroke
        ..strokeWidth = 1.8
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );
  }

  @override
  bool shouldRepaint(_AqiSparkline old) => old.hours != hours;
}

Color _aqiColor(String category) {
  switch (category) {
    case 'good':
      return const Color(0xFF22C55E);
    case 'moderate':
      return const Color(0xFF38BDF8);
    case 'unhealthy-sg':
      return const Color(0xFFF59E0B);
    case 'unhealthy':
    case 'very-unhealthy':
    case 'hazardous':
      return const Color(0xFFEF4444);
    default:
      return const Color(0xFF94A3B8);
  }
}

String _categoryLabel(String category, AppL l) {
  switch (category) {
    case 'good':
      return l.airCategoryGood;
    case 'moderate':
      return l.airCategoryModerate;
    case 'unhealthy-sg':
      return l.airCategoryUnhealthySensitive;
    case 'unhealthy':
      return l.airCategoryUnhealthy;
    case 'very-unhealthy':
      return l.airCategoryVeryUnhealthy;
    case 'hazardous':
      return l.airCategoryHazardous;
    default:
      return category;
  }
}

/// One-line, plain-language advice for each AQI band — what a reasonable
/// person should actually do today.
String _healthGuidance(String category, AppL l) {
  switch (category) {
    case 'good':
      return l.airGuidanceGood;
    case 'moderate':
      return l.airGuidanceModerate;
    case 'unhealthy-sg':
      return l.airGuidanceUnhealthySensitive;
    case 'unhealthy':
      return l.airGuidanceUnhealthy;
    case 'very-unhealthy':
      return l.airGuidanceVeryUnhealthy;
    case 'hazardous':
      return l.airGuidanceHazardous;
    default:
      return l.airGuidanceUnknown;
  }
}

Color _pollenColor(double? v) {
  if (v == null || v < 1) return const Color(0xFF94A3B8);
  if (v < 10) return const Color(0xFF22C55E);
  if (v < 50) return const Color(0xFFF59E0B);
  return const Color(0xFFEF4444);
}

String _pollenSeverity(double v, AppL l) {
  if (v < 1) return l.pollenNone;
  if (v < 10) return l.pollenLow;
  if (v < 50) return l.pollenModerate;
  if (v < 200) return l.pollenHigh;
  return l.pollenVeryHigh;
}
