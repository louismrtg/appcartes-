package com.famille.mescartes;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

public class MesCartesMiniWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    public static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_mini_card);
        JSONArray cards = WidgetCardArt.loadCards(context);
        JSONObject main = WidgetCardArt.pickMainCard(cards, 0);

        if (main != null) {
            String cardId = main.optString("id", "");
            String brandName = main.optString("brandName", "Mes Cartes");
            String customName = main.optString("customName", brandName);
            String primaryHex = main.optString("primaryColor", "#1E293B");
            String secondaryHex = main.optString("secondaryColor", "");

            views.setImageViewBitmap(
                R.id.mini_widget_bg,
                WidgetCardArt.drawCardTile(primaryHex, secondaryHex, brandName, 360, 360, 52f, true)
            );
            views.setTextViewText(R.id.mini_widget_title, customName);
            views.setTextViewText(R.id.mini_widget_sub, brandName);
            views.setOnClickPendingIntent(
                R.id.mini_widget_root,
                WidgetCardArt.activityPendingIntent(
                    context,
                    7000 + appWidgetId,
                    WidgetCardArt.buildCardIntent(context, cardId)
                )
            );
        } else {
            views.setImageViewBitmap(
                R.id.mini_widget_bg,
                WidgetCardArt.drawCardTile("#1E293B", "#0F172A", "Mes Cartes", 360, 360, 52f, true)
            );
            views.setTextViewText(R.id.mini_widget_title, "Mes Cartes");
            views.setTextViewText(R.id.mini_widget_sub, "Appuyer pour ouvrir");
            views.setOnClickPendingIntent(
                R.id.mini_widget_root,
                WidgetCardArt.activityPendingIntent(
                    context,
                    7500 + appWidgetId,
                    WidgetCardArt.buildOpenAppIntent(context)
                )
            );
        }

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }
}
