import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:timezone/data/latest.dart' as tzdata;
import 'package:weatherlyx/core/intl/date_format_x.dart';

void main() {
  setUpAll(() async {
    tzdata.initializeTimeZones();
    // intl/DateFormat requires per-locale symbols loaded before .j/.E etc. work.
    await initializeDateFormatting();
  });

  group('DateFormatX', () {
    final utc = DateTime.utc(2026, 5, 10, 16, 30);

    test('formats hour in the place timezone, not the device locale tz', () {
      final tunis = DateFormatX.hour(utc, 'Africa/Tunis', 'en');     // UTC+1
      final tokyo = DateFormatX.hour(utc, 'Asia/Tokyo',  'en');      // UTC+9
      final newYork = DateFormatX.hour(utc, 'America/New_York', 'en'); // UTC-4 in May
      expect(tunis, isNot(tokyo));
      expect(tunis, isNot(newYork));
      expect(tokyo, contains('1')); // 01:30 the next day in JST → "1 AM"
    });

    test('weekdayShort uses the locale', () {
      final en = DateFormatX.weekdayShort(utc, 'UTC', 'en');
      final de = DateFormatX.weekdayShort(utc, 'UTC', 'de');
      expect(en, isNotEmpty);
      expect(de, isNotEmpty);
      // Sunday May 10, 2026 → "Sun" / "So." (or similar)
      expect(en.toLowerCase(), startsWith('s'));
    });

    test('falls back to local zone for unknown timezone', () {
      final result = DateFormatX.hour(utc, 'Mars/Olympus_Mons', 'en');
      expect(result, isNotEmpty);
    });
  });
}
