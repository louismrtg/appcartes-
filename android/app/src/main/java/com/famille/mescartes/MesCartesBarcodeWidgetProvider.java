package com.famille.mescartes;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.MultiFormatWriter;
import com.google.zxing.common.BitMatrix;
import java.util.EnumMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

public class MesCartesBarcodeWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_NEXT_CARD = "com.famille.mescartes.ACTION_NEXT_BARCODE_CARD";
    private static final String OFFSET_PREFS = "mescartes_widget_offsets";

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (ACTION_NEXT_CARD.equals(intent.getAction())) {
            int widgetId = intent.getIntExtra(
                AppWidgetManager.EXTRA_APPWIDGET_ID,
                AppWidgetManager.INVALID_APPWIDGET_ID
            );
            if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
                SharedPreferences prefs = context.getSharedPreferences(OFFSET_PREFS, Context.MODE_PRIVATE);
                int current = prefs.getInt("idx_" + widgetId, 0);
                prefs.edit().putInt("idx_" + widgetId, current + 1).apply();
                AppWidgetManager manager = AppWidgetManager.getInstance(context);
                updateAppWidget(context, manager, widgetId);
            }
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    public static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_barcode_direct);
        Intent openAppIntent = WidgetCardArt.buildOpenAppIntent(context);
        JSONArray cards = WidgetCardArt.loadCards(context);

        SharedPreferences offsetPrefs = context.getSharedPreferences(OFFSET_PREFS, Context.MODE_PRIVATE);
        int offset = offsetPrefs.getInt("idx_" + appWidgetId, 0);
        JSONObject selected = WidgetCardArt.pickMainCard(cards, offset);

        if (selected != null) {
            String cardId = selected.optString("id", "");
            String brandName = selected.optString("brandName", "Mes Cartes");
            String customName = selected.optString("customName", brandName);
            String primaryHex = selected.optString("primaryColor", "#1E293B");
            String secondaryHex = selected.optString("secondaryColor", "");
            String barcodeValue = selected.optString("barcodeValue", "");
            String formatStr = selected.optString("barcodeFormat", "CODE_128");

            views.setImageViewBitmap(
                R.id.barcode_widget_bg,
                WidgetCardArt.drawFullCardBackground(primaryHex, secondaryHex, 840, 420, 48f)
            );
            views.setImageViewBitmap(
                R.id.barcode_widget_badge,
                WidgetCardArt.drawMonogramBadge(primaryHex, secondaryHex, brandName, true)
            );
            views.setTextViewText(R.id.barcode_widget_title, customName);
            views.setTextViewText(R.id.barcode_widget_brand, brandName);
            views.setTextViewText(
                R.id.barcode_widget_number,
                WidgetCardArt.formatBarcodeLabel(barcodeValue)
            );

            Bitmap bmp = renderBarcodeBitmap(barcodeValue, formatStr);
            if (bmp != null) {
                views.setViewVisibility(R.id.barcode_widget_image, View.VISIBLE);
                views.setImageViewBitmap(R.id.barcode_widget_image, bmp);
            } else {
                views.setViewVisibility(R.id.barcode_widget_image, View.GONE);
            }

            if (cards.length() > 1) {
                views.setViewVisibility(R.id.barcode_widget_next, View.VISIBLE);
                Intent nextIntent = new Intent(context, MesCartesBarcodeWidgetProvider.class);
                nextIntent.setAction(ACTION_NEXT_CARD);
                nextIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
                int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    flags |= PendingIntent.FLAG_IMMUTABLE;
                }
                views.setOnClickPendingIntent(
                    R.id.barcode_widget_next,
                    PendingIntent.getBroadcast(context, 6000 + appWidgetId, nextIntent, flags)
                );
            } else {
                views.setViewVisibility(R.id.barcode_widget_next, View.GONE);
            }

            views.setOnClickPendingIntent(
                R.id.barcode_widget_root,
                WidgetCardArt.activityPendingIntent(
                    context,
                    5000 + appWidgetId,
                    WidgetCardArt.buildCardIntent(context, cardId)
                )
            );
        } else {
            views.setImageViewBitmap(
                R.id.barcode_widget_bg,
                WidgetCardArt.drawFullCardBackground("#1E293B", "#0F172A", 840, 420, 48f)
            );
            views.setImageViewBitmap(
                R.id.barcode_widget_badge,
                WidgetCardArt.drawMonogramBadge("#1E293B", "#0F172A", "MC", true)
            );
            views.setTextViewText(R.id.barcode_widget_title, "Carte Caisse Directe");
            views.setTextViewText(R.id.barcode_widget_brand, "Mes Cartes");
            views.setTextViewText(R.id.barcode_widget_number, "Ajoutez ou epinglez une carte");
            views.setViewVisibility(R.id.barcode_widget_image, View.GONE);
            views.setViewVisibility(R.id.barcode_widget_next, View.GONE);
            views.setOnClickPendingIntent(
                R.id.barcode_widget_root,
                WidgetCardArt.activityPendingIntent(context, 5500 + appWidgetId, openAppIntent)
            );
        }

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    private static Bitmap renderBarcodeBitmap(String value, String formatStr) {
        if (value == null || value.trim().isEmpty()) return null;
        BarcodeFormat format = mapFormat(formatStr);
        boolean is2d = format == BarcodeFormat.QR_CODE || format == BarcodeFormat.DATA_MATRIX;
        int width = is2d ? 360 : 820;
        int height = is2d ? 360 : 190;

        Map<EncodeHintType, Object> hints = new EnumMap<>(EncodeHintType.class);
        hints.put(EncodeHintType.MARGIN, 1);

        MultiFormatWriter writer = new MultiFormatWriter();
        BitMatrix matrix;
        try {
            matrix = writer.encode(value, format, width, height, hints);
        } catch (Exception firstError) {
            try {
                matrix = writer.encode(value, BarcodeFormat.CODE_128, 820, 190, hints);
            } catch (Exception secondError) {
                return null;
            }
        }

        int w = matrix.getWidth();
        int h = matrix.getHeight();
        int[] pixels = new int[w * h];
        for (int y = 0; y < h; y++) {
            int offset = y * w;
            for (int x = 0; x < w; x++) {
                pixels[offset + x] = matrix.get(x, y) ? Color.BLACK : Color.WHITE;
            }
        }
        Bitmap bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        bitmap.setPixels(pixels, 0, w, 0, 0, w, h);
        return bitmap;
    }

    private static BarcodeFormat mapFormat(String formatStr) {
        if (formatStr == null) return BarcodeFormat.CODE_128;
        switch (formatStr) {
            case "EAN_13":
                return BarcodeFormat.EAN_13;
            case "EAN_8":
                return BarcodeFormat.EAN_8;
            case "CODE_39":
                return BarcodeFormat.CODE_39;
            case "QR_CODE":
                return BarcodeFormat.QR_CODE;
            case "DATA_MATRIX":
                return BarcodeFormat.DATA_MATRIX;
            case "ITF":
                return BarcodeFormat.ITF;
            case "UPC_A":
                return BarcodeFormat.UPC_A;
            default:
                return BarcodeFormat.CODE_128;
        }
    }
}
