package com.famille.mescartes;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

public class MesCartesListWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    public static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_list_cards);
        Intent openAppIntent = WidgetCardArt.buildOpenAppIntent(context);
        views.setOnClickPendingIntent(
            R.id.list_open_wallet,
            WidgetCardArt.activityPendingIntent(context, 8000 + appWidgetId, openAppIntent)
        );

        JSONArray cards = WidgetCardArt.loadCards(context);
        int[] rowIds = { R.id.list_row_1, R.id.list_row_2, R.id.list_row_3, R.id.list_row_4 };
        int[] badgeIds = { R.id.list_row_1_badge, R.id.list_row_2_badge, R.id.list_row_3_badge, R.id.list_row_4_badge };
        int[] titleIds = { R.id.list_row_1_title, R.id.list_row_2_title, R.id.list_row_3_title, R.id.list_row_4_title };
        int[] subIds = { R.id.list_row_1_sub, R.id.list_row_2_sub, R.id.list_row_3_sub, R.id.list_row_4_sub };

        for (int i = 0; i < 4; i++) {
            JSONObject card = cards.optJSONObject(i);
            if (card != null) {
                String cardId = card.optString("id", "");
                String brandName = card.optString("brandName", "Carte");
                String customName = card.optString("customName", brandName);
                String primaryHex = card.optString("primaryColor", "#1E293B");
                String secondaryHex = card.optString("secondaryColor", "");

                views.setViewVisibility(rowIds[i], View.VISIBLE);
                views.setImageViewBitmap(
                    badgeIds[i],
                    WidgetCardArt.drawMonogramBadge(primaryHex, secondaryHex, brandName, false)
                );
                views.setTextViewText(titleIds[i], customName);
                views.setTextViewText(subIds[i], brandName);
                views.setOnClickPendingIntent(
                    rowIds[i],
                    WidgetCardArt.activityPendingIntent(
                        context,
                        8100 + (appWidgetId * 10) + i,
                        WidgetCardArt.buildCardIntent(context, cardId)
                    )
                );
            } else if (cards.length() == 0 && i == 0) {
                views.setViewVisibility(rowIds[i], View.VISIBLE);
                views.setImageViewBitmap(
                    badgeIds[i],
                    WidgetCardArt.drawMonogramBadge("#1E293B", "#0F172A", "MC", false)
                );
                views.setTextViewText(titleIds[i], "Ajouter une carte");
                views.setTextViewText(subIds[i], "Touchez pour ouvrir le portefeuille");
                views.setOnClickPendingIntent(
                    rowIds[i],
                    WidgetCardArt.activityPendingIntent(context, 8500 + appWidgetId, openAppIntent)
                );
            } else {
                views.setViewVisibility(rowIds[i], View.GONE);
            }
        }

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }
}
