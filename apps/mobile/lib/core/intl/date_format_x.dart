import 'package:intl/intl.dart';
import 'package:timezone/timezone.dart' as tz;

/// Formats a UTC `DateTime` in the place's IANA timezone, falling back to local
/// if the zone is unknown to the timezone DB.
///
/// `tz.initializeTimeZones()` MUST have run before any of these are called —
/// it's called once in `main.dart`.
class DateFormatX {
  DateFormatX._();

  static tz.Location _resolve(String zone) {
    try {
      return tz.getLocation(zone);
    } catch (_) {
      return tz.local;
    }
  }

  /// "13:00" / "1 PM" depending on locale.
  static String hour(DateTime utc, String timezone, String locale) {
    final loc = _resolve(timezone);
    final at = tz.TZDateTime.from(utc, loc);
    return DateFormat.j(locale).format(at);
  }

  /// "Mon" / "Lun" / etc.
  static String weekdayShort(DateTime utc, String timezone, String locale) {
    final loc = _resolve(timezone);
    final at = tz.TZDateTime.from(utc, loc);
    return DateFormat.E(locale).format(at);
  }

  /// "06:38".
  static String timeShort(DateTime utc, String timezone, String locale) {
    final loc = _resolve(timezone);
    final at = tz.TZDateTime.from(utc, loc);
    return DateFormat.Hm(locale).format(at);
  }

  /// "Today" if `utc` is today in [timezone], else short weekday.
  static bool isToday(DateTime utc, String timezone) {
    final loc = _resolve(timezone);
    final at = tz.TZDateTime.from(utc, loc);
    final now = tz.TZDateTime.now(loc);
    return at.year == now.year && at.month == now.month && at.day == now.day;
  }
}
