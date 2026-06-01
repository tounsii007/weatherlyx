// WeatherlyX home-screen widget (iOS / WidgetKit).
//
// Reads the App Group UserDefaults that `package:home_widget` writes from
// Flutter (see lib/core/home_widget/home_widget_service.dart). The `kind`
// string ("WeatherlyXWidget") MUST match HomeWidgetService.iOSWidgetName, and
// the suite name MUST match HomeWidgetService.appGroupId + the App Group
// entitlement on BOTH the Runner and this extension target.
//
// Add this file to a Widget Extension target in Xcode — see
// native_widgets/README.md (the target itself cannot be scripted reliably).

import WidgetKit
import SwiftUI

private let appGroup = "group.com.weatherlyx.widget"

struct WxEntry: TimelineEntry {
    let date: Date
    let place: String
    let temp: String
    let condition: String
    let hiLo: String
}

struct WxProvider: TimelineProvider {
    func placeholder(in context: Context) -> WxEntry {
        WxEntry(date: Date(), place: "WeatherlyX", temp: "21°C", condition: "Clear", hiLo: "H:24°  L:16°")
    }

    func getSnapshot(in context: Context, completion: @escaping (WxEntry) -> Void) {
        completion(read())
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<WxEntry>) -> Void) {
        // Re-read in 30 min; the Flutter app + background refresh also push
        // updates whenever fresh weather lands.
        let next = Calendar.current.date(byAdding: .minute, value: 30, to: Date()) ?? Date()
        completion(Timeline(entries: [read()], policy: .after(next)))
    }

    private func read() -> WxEntry {
        let d = UserDefaults(suiteName: appGroup)
        let temp = (d?.string(forKey: "tempDisplay") ?? "—") + (d?.string(forKey: "tempUnit") ?? "")
        let hi = d?.string(forKey: "highDisplay") ?? "—"
        let lo = d?.string(forKey: "lowDisplay") ?? "—"
        let cond = (d?.string(forKey: "condition") ?? "")
            .replacingOccurrences(of: "-", with: " ")
            .capitalized
        return WxEntry(
            date: Date(),
            place: d?.string(forKey: "place") ?? "—",
            temp: temp,
            condition: cond.isEmpty ? "—" : cond,
            hiLo: "H:\(hi)  L:\(lo)"
        )
    }
}

struct WeatherlyXWidgetEntryView: View {
    var entry: WxProvider.Entry

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(entry.place)
                .font(.caption)
                .foregroundStyle(.secondary)
                .lineLimit(1)
            Text(entry.temp)
                .font(.system(size: 34, weight: .semibold, design: .rounded))
            Text(entry.condition)
                .font(.caption2)
            Spacer(minLength: 0)
            Text(entry.hiLo)
                .font(.caption2)
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .modifier(WidgetBackground())
    }
}

/// `containerBackground` is iOS 17+; fall back to a plain padding on older OSes
/// so the extension still compiles + renders.
private struct WidgetBackground: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 17.0, *) {
            content.padding().containerBackground(for: .widget) {
                LinearGradient(
                    colors: [Color(red: 0.06, green: 0.09, blue: 0.16),
                             Color(red: 0.11, green: 0.15, blue: 0.23)],
                    startPoint: .topLeading, endPoint: .bottomTrailing
                )
            }
        } else {
            content.padding()
        }
    }
}

@main
struct WeatherlyXWidget: Widget {
    let kind = "WeatherlyXWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: WxProvider()) { entry in
            WeatherlyXWidgetEntryView(entry: entry)
        }
        .configurationDisplayName("WeatherlyX")
        .description("Current conditions at a glance.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}
