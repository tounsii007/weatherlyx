import 'package:flutter_test/flutter_test.dart';
import 'package:weatherlyx/core/units/units.dart';

/// Conversions + formatters mirror `packages/shared/src/utils/units.ts`; these
/// pin the numeric behaviour (constants, rounding, suffixes) so web and mobile
/// stay in lockstep. Inputs are always metric, exactly as the backend ships.
void main() {
  group('raw conversions', () {
    test('cToF / fToC round-trip and known points', () {
      expect(cToF(0), 32);
      expect(cToF(100), 212);
      expect(cToF(-40), -40); // the famous crossover
      expect(fToC(32), 0);
      expect(fToC(212), 100);
      expect(fToC(cToF(21.7)), closeTo(21.7, 1e-9));
    });

    test('wind conversions match TS constants', () {
      // 36 km/h = 10 m/s exactly (KMH_PER_MS = 3.6).
      expect(msFromKmh(36), closeTo(10, 1e-9));
      // 1.609344 km/h = 1 mph exactly.
      expect(kmhToMph(1.609344), closeTo(1, 1e-9));
      expect(kmhToMph(100), closeTo(62.1371, 1e-3));
    });

    test('mm to inch and hPa to inHg', () {
      expect(mmToIn(25.4), closeTo(1, 1e-9));
      expect(hpaToInhg(1013), closeTo(29.91, 1e-2));
    });
  });

  group('fmtTemp', () {
    test('metric shows whole °C', () {
      expect(fmtTemp(21.4, UnitPrefs.metric), '21°C');
      // Rounds to whole degrees.
      expect(fmtTemp(21.6, UnitPrefs.metric), '22°C');
    });

    test('imperial converts and shows °F', () {
      // 21°C -> 69.8°F -> 70°F
      expect(fmtTemp(21, UnitPrefs.imperial), '70°F');
      expect(fmtTemp(0, UnitPrefs.imperial), '32°F');
    });

    test('tempValue returns the bare rounded number in the active unit', () {
      expect(tempValue(21.4, UnitPrefs.metric), 21);
      expect(tempValue(21, UnitPrefs.imperial), 70);
    });

    test('tempUnitSymbol reflects the unit', () {
      expect(tempUnitSymbol(UnitPrefs.metric), '°C');
      expect(tempUnitSymbol(UnitPrefs.imperial), '°F');
    });
  });

  group('fmtWind', () {
    test('km/h (default) rounds with suffix', () {
      expect(fmtWind(11.2, UnitPrefs.metric), '11 km/h');
    });

    test('mph conversion', () {
      // 16.09344 km/h -> 10 mph
      expect(fmtWind(16.09344, UnitPrefs.imperial), '10 mph');
    });

    test('m/s conversion', () {
      const ms = UnitPrefs(wind: WindUnit.ms);
      // 36 km/h -> 10 m/s
      expect(fmtWind(36, ms), '10 m/s');
    });
  });

  group('fmtPrecip', () {
    test('mm shows one decimal', () {
      expect(fmtPrecip(2.5, UnitPrefs.metric), '2.5 mm');
      expect(fmtPrecip(0, UnitPrefs.metric), '0 mm');
    });

    test('inches show two decimals', () {
      // 25.4 mm -> 1.00 in -> "1 in" (trailing zeros trimmed by NumberFormat)
      expect(fmtPrecip(25.4, UnitPrefs.imperial), '1 in');
      // 12.7 mm -> 0.5 in
      expect(fmtPrecip(12.7, UnitPrefs.imperial), '0.5 in');
    });
  });

  group('fmtPressure', () {
    test('hPa shows no decimals', () {
      expect(fmtPressure(1013, UnitPrefs.metric), '1,013 hPa');
    });

    test('inHg shows two decimals', () {
      // 1013 hPa -> 29.91 inHg
      expect(fmtPressure(1013, UnitPrefs.imperial), '29.91 inHg');
    });
  });

  group('UnitPrefs', () {
    test('metric / imperial presets and detection', () {
      expect(UnitPrefs.metric.isMetric, isTrue);
      expect(UnitPrefs.metric.isImperial, isFalse);
      expect(UnitPrefs.imperial.isImperial, isTrue);
      expect(UnitPrefs.imperial.isMetric, isFalse);
    });

    test('copyWith only changes the named field', () {
      final p = UnitPrefs.metric.copyWith(temperature: TempUnit.f);
      expect(p.temperature, TempUnit.f);
      expect(p.wind, WindUnit.kmh);
      expect(p.precipitation, PrecipUnit.mm);
      expect(p.pressure, PressureUnit.hpa);
    });

    test('id round-trips through fromId', () {
      expect(TempUnit.fromId('f'), TempUnit.f);
      expect(TempUnit.fromId(null), TempUnit.c); // safe default
      expect(WindUnit.fromId('mph'), WindUnit.mph);
      expect(WindUnit.fromId('garbage'), WindUnit.kmh);
      expect(PrecipUnit.fromId('in'), PrecipUnit.inch);
      expect(PressureUnit.fromId('inhg'), PressureUnit.inhg);
    });
  });
}
