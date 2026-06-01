import 'package:flutter/foundation.dart';

/// Which notification categories a device opts into, plus an optional local
/// quiet-hours window. Maps onto the backend `push_subs.types[]` + quiet-hours
/// columns: the booleans expand to the worker type strings ('severe' carries
/// the severity family, 'daily'/'rain'/'tempswing' the sender types), and the
/// hours are local (from inclusive → to exclusive, wrapping past midnight when
/// from > to).
@immutable
class NotificationPrefs {
  const NotificationPrefs({
    this.severe = true,
    this.daily = false,
    this.rain = false,
    this.tempSwing = false,
    this.quietFrom,
    this.quietTo,
  });

  /// Severe-weather alerts (thunder / snow / wind). On by default — the
  /// historical behaviour before per-type controls existed.
  final bool severe;

  /// Morning daily-summary forecast.
  final bool daily;

  /// Rain-starting heads-up.
  final bool rain;

  /// Big day-over-day high change.
  final bool tempSwing;

  /// Quiet-hours window bounds (local hours 0–23), or null for no quiet hours.
  /// Both null or both set — a half-set window is meaningless to the senders.
  final int? quietFrom;
  final int? quietTo;

  /// Whether a complete quiet-hours window is configured.
  bool get hasQuietHours => quietFrom != null && quietTo != null;

  /// Expand the enabled categories into the subscription `types[]`. 'severe'
  /// carries the loud severities the fan-out matches; the rest are 1:1 sender
  /// type strings. Always returns at least one entry so a subscribe call is
  /// never rejected for an empty set — falls back to 'severe'.
  List<String> toTypes() {
    final out = <String>[];
    if (severe) {
      out
        ..add('severe')
        ..add('extreme');
    }
    if (daily) out.add('daily');
    if (rain) out.add('rain');
    if (tempSwing) out.add('tempswing');
    return out.isEmpty ? const ['severe'] : out;
  }

  NotificationPrefs copyWith({
    bool? severe,
    bool? daily,
    bool? rain,
    bool? tempSwing,
    int? quietFrom,
    int? quietTo,
    bool clearQuiet = false,
  }) {
    return NotificationPrefs(
      severe: severe ?? this.severe,
      daily: daily ?? this.daily,
      rain: rain ?? this.rain,
      tempSwing: tempSwing ?? this.tempSwing,
      quietFrom: clearQuiet ? null : (quietFrom ?? this.quietFrom),
      quietTo: clearQuiet ? null : (quietTo ?? this.quietTo),
    );
  }

  @override
  bool operator ==(Object other) =>
      other is NotificationPrefs &&
      other.severe == severe &&
      other.daily == daily &&
      other.rain == rain &&
      other.tempSwing == tempSwing &&
      other.quietFrom == quietFrom &&
      other.quietTo == quietTo;

  @override
  int get hashCode =>
      Object.hash(severe, daily, rain, tempSwing, quietFrom, quietTo);
}
