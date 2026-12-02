package com.famille.mescartes;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

public class MesCartesQuickWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    public static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_quick_cards);

        Intent openAppIntent = WidgetCardArt.buildOpenAppIntent(context);
        views.setOnClickPendingIntent(
            R.id.quick_open_wallet,
            WidgetCardArt.activityPendingIntent(context, 1000 + appWidgetId, openAppIntent)
        );

        JSONArray cards = WidgetCardArt.loadCards(context);
        int[] slotIds = { R.id.quick_slot_1, R.id.quick_slot_2, R.id.quick_slot_3 };
        int[] bgIds = { R.id.quick_slot_1_bg, R.id.quick_slot_2_bg, R.id.quick_slot_3_bg };
        int[] titleIds = { R.id.quick_slot_1_title, R.id.quick_slot_2_title, R.id.quick_slot_3_title };
        int[] subIds = { R.id.quick_slot_1_sub, R.id.quick_slot_2_sub, R.id.quick_slot_3_sub };

        for (int i = 0; i < 3; i++) {
            JSONObject card = cards.optJSONObject(i);
            if (card != null) {
                String cardId = card.optString("id", "");
                String brandName = card.optString("brandName", "Carte");
                String customName = card.optString("customName", brandName);
                String primaryHex = card.optString("primaryColor", "#1E293B");
                String secondaryHex = card.optString("secondaryColor", "");

                views.setViewVisibility(slotIds[i], View.VISIBLE);
                views.setTextViewText(titleIds[i], customName);
                views.setTextViewText(subIds[i], brandName);
                views.setImageViewBitmap(
                    bgIds[i],
                    WidgetCardArt.drawCardTile(primaryHex, secondaryHex, brandName, 260, 290, 38f, false)
                );

                Intent cardIntent = WidgetCardArt.buildCardIntent(context, cardId);
                views.setOnClickPendingIntent(
                    slotIds[i],
                    WidgetCardArt.activityPendingIntent(context, 2000 + (appWidgetId * 10) + i, cardIntent)
                );
            } else if (cards.length() == 0 && i == 0) {
                views.setViewVisibility(slotIds[i], View.VISIBLE);
                views.setTextViewText(titleIds[i], "Ajouter une carte");
                views.setTextViewText(subIds[i], "Ouvrir Mes Cartes");
                views.setImageViewBitmap(
                    bgIds[i],
                    WidgetCardArt.drawCardTile("#1E293B", "#0F172A", "Mes Cartes", 260, 290, 38f, false)
                );
                views.setOnClickPendingIntent(
                    slotIds[i],
                    WidgetCardArt.activityPendingIntent(context, 3000 + appWidgetId, openAppIntent)
                );
            } else {
                views.setViewVisibility(slotIds[i], View.GONE);
            }
        }

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }
}
