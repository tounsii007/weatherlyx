package com.weatherlyx.widget

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.widget.RemoteViews
import es.antonborri.home_widget.HomeWidgetPlugin

/**
 * WeatherlyX home-screen widget (Android).
 *
 * Reads the key/value payload that the Flutter side writes via
 * `package:home_widget` (see lib/core/home_widget/home_widget_service.dart) and
 * paints a small current-conditions tile.
 *
 * Resource ids are resolved at runtime with `getIdentifier(...)` instead of a
 * compile-time `R` import, so this template compiles regardless of the host
 * app's final `applicationId` / package (it's copied into the app module by
 * tools/apply_native_widgets.sh).
 */
class WeatherlyXWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray,
    ) {
        val data = HomeWidgetPlugin.getData(context)
        val pkg = context.packageName
        fun layout(name: String) = context.resources.getIdentifier(name, "layout", pkg)
        fun id(name: String) = context.resources.getIdentifier(name, "id", pkg)

        val place = data.getString("place", "—")
        val temp = (data.getString("tempDisplay", "—") ?: "—") + (data.getString("tempUnit", "") ?: "")
        val cond = prettyCondition(data.getString("condition", ""))
        val hi = data.getString("highDisplay", "—")
        val lo = data.getString("lowDisplay", "—")

        for (widgetId in appWidgetIds) {
            val views = RemoteViews(pkg, layout("weatherlyx_widget")).apply {
                setTextViewText(id("w_place"), place)
                setTextViewText(id("w_temp"), temp)
                setTextViewText(id("w_cond"), cond)
                setTextViewText(id("w_hilo"), "H:$hi   L:$lo")
            }
            appWidgetManager.updateAppWidget(widgetId, views)
        }
    }

    private fun prettyCondition(code: String?): String =
        (code ?: "").replace('-', ' ').replaceFirstChar { it.uppercase() }
}
