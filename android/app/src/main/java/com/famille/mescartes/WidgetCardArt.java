package com.famille.mescartes;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;

public class WidgetCardArt {

    public static final String PREFS_NAME = "CapacitorStorage";
    public static final String WIDGET_PAYLOAD_KEY = "mescartes_widget_payload";

    public static JSONArray loadCards(Context context) {
        try {
            String raw = context
                .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getString(WIDGET_PAYLOAD_KEY, "[]");
            return new JSONArray(raw);
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    public static int parseColorSafe(String hex, int fallback) {
        if (hex == null || hex.trim().isEmpty()) return fallback;
        try {
            return Color.parseColor(hex.trim());
        } catch (IllegalArgumentException e) {
            return fallback;
        }
    }

    public static int resolveSecondaryColor(String secondaryHex, int primaryColor) {
        if (secondaryHex != null && !secondaryHex.trim().isEmpty()) {
            try {
                return Color.parseColor(secondaryHex.trim());
            } catch (IllegalArgumentException ignored) {
                // Utilise l'assombrissement ci-dessous
            }
        }
        return Color.rgb(
            Math.max(0, (int) (Color.red(primaryColor) * 0.56)),
            Math.max(0, (int) (Color.green(primaryColor) * 0.56)),
            Math.max(0, (int) (Color.blue(primaryColor) * 0.56))
        );
    }

    public static String extractInitials(String name) {
        if (name == null) return "MC";
        String cleaned = name.trim().replaceAll("[^\\p{L}\\p{N}]+", " ").trim();
        if (cleaned.isEmpty()) return "MC";
        String[] parts = cleaned.split("\\s+");
        if (parts.length == 1) {
            String p = parts[0].toUpperCase();
            return p.length() >= 2 ? p.substring(0, 2) : p;
        }
        String first = parts[0].substring(0, 1).toUpperCase();
        String second = parts[1].substring(0, 1).toUpperCase();
        return first + second;
    }

    public static String formatBarcodeLabel(String raw) {
        if (raw == null) return "";
        String trimmed = raw.trim();
        if (trimmed.length() == 13 && trimmed.matches("\\d+")) {
            return trimmed.substring(0, 1) + " " + trimmed.substring(1, 7) + " " + trimmed.substring(7);
        }
        if (trimmed.length() >= 8 && trimmed.matches("\\d+")) {
            return trimmed.replaceAll("(.{4})(?=.)", "$1 ");
        }
        return trimmed;
    }

    public static Intent buildCardIntent(Context context, String cardId) {
        Intent intent = new Intent(
            Intent.ACTION_VIEW,
            Uri.parse("mescartes://card/" + Uri.encode(cardId)),
            context,
            MainActivity.class
        );
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return intent;
    }

    public static Intent buildOpenAppIntent(Context context) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return intent;
    }

    public static PendingIntent activityPendingIntent(Context context, int requestCode, Intent intent) {
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(context, requestCode, intent, flags);
    }

    public static Bitmap drawCardTile(
        String primaryHex,
        String secondaryHex,
        String brandName,
        int width,
        int height,
        float radius,
        boolean showBarcodeGlyph
    ) {
        int c1 = parseColorSafe(primaryHex, Color.parseColor("#1E293B"));
        int c2 = resolveSecondaryColor(secondaryHex, c1);

        Bitmap bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        RectF rect = new RectF(1.5f, 1.5f, width - 1.5f, height - 1.5f);

        Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        bgPaint.setShader(new LinearGradient(0, 0, width, height, c1, c2, Shader.TileMode.CLAMP));
        canvas.drawRoundRect(rect, radius, radius, bgPaint);

        Paint sheen = new Paint(Paint.ANTI_ALIAS_FLAG);
        sheen.setColor(Color.argb(26, 255, 255, 255));
        canvas.drawCircle(width * 0.88f, height * 0.08f, width * 0.38f, sheen);

        Paint border = new Paint(Paint.ANTI_ALIAS_FLAG);
        border.setStyle(Paint.Style.STROKE);
        border.setStrokeWidth(2f);
        border.setColor(Color.argb(56, 255, 255, 255));
        canvas.drawRoundRect(rect, radius, radius, border);

        // Pastille monogramme blanche en haut a gauche
        float pad = Math.round(width * 0.09f);
        float badgeSize = Math.max(46f, Math.round(width * 0.27f));
        float badgeRadius = Math.round(badgeSize * 0.28f);
        RectF badgeRect = new RectF(pad, pad, pad + badgeSize, pad + badgeSize);

        Paint badgeBg = new Paint(Paint.ANTI_ALIAS_FLAG);
        badgeBg.setColor(Color.argb(245, 255, 255, 255));
        canvas.drawRoundRect(badgeRect, badgeRadius, badgeRadius, badgeBg);

        String initials = extractInitials(brandName);
        Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        textPaint.setColor(c1);
        textPaint.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        textPaint.setTextAlign(Paint.Align.CENTER);
        textPaint.setTextSize(badgeSize * 0.44f);
        Paint.FontMetrics fm = textPaint.getFontMetrics();
        float textY = badgeRect.centerY() - (fm.ascent + fm.descent) / 2f;
        canvas.drawText(initials, badgeRect.centerX(), textY, textPaint);

        if (showBarcodeGlyph) {
            Paint barPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            barPaint.setColor(Color.argb(175, 255, 255, 255));
            float bx = width - pad - 44f;
            float by = pad + 8f;
            float bh = 26f;
            float[] widths = { 5f, 3f, 7f, 3f, 5f };
            float[] gaps = { 4f, 5f, 3f, 5f, 0f };
            for (int i = 0; i < widths.length; i++) {
                canvas.drawRoundRect(new RectF(bx, by, bx + widths[i], by + bh), 2f, 2f, barPaint);
                bx += widths[i] + gaps[i];
            }
        }

        return bmp;
    }

    public static Bitmap drawFullCardBackground(
        String primaryHex,
        String secondaryHex,
        int width,
        int height,
        float radius
    ) {
        int c1 = parseColorSafe(primaryHex, Color.parseColor("#1E293B"));
        int c2 = resolveSecondaryColor(secondaryHex, c1);

        Bitmap bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        RectF rect = new RectF(1.5f, 1.5f, width - 1.5f, height - 1.5f);

        Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        bgPaint.setShader(new LinearGradient(0, 0, width, height, c1, c2, Shader.TileMode.CLAMP));
        canvas.drawRoundRect(rect, radius, radius, bgPaint);

        Paint sheen = new Paint(Paint.ANTI_ALIAS_FLAG);
        sheen.setColor(Color.argb(24, 255, 255, 255));
        canvas.drawCircle(width * 0.90f, height * 0.08f, width * 0.24f, sheen);

        Paint border = new Paint(Paint.ANTI_ALIAS_FLAG);
        border.setStyle(Paint.Style.STROKE);
        border.setStrokeWidth(2f);
        border.setColor(Color.argb(56, 255, 255, 255));
        canvas.drawRoundRect(rect, radius, radius, border);

        return bmp;
    }

    public static Bitmap drawMonogramBadge(
        String primaryHex,
        String secondaryHex,
        String brandName,
        boolean whiteSurface
    ) {
        int size = 96;
        int c1 = parseColorSafe(primaryHex, Color.parseColor("#1E293B"));
        int c2 = resolveSecondaryColor(secondaryHex, c1);

        Bitmap bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        RectF rect = new RectF(2f, 2f, size - 2f, size - 2f);
        float radius = 26f;

        Paint bg = new Paint(Paint.ANTI_ALIAS_FLAG);
        if (whiteSurface) {
            bg.setColor(Color.argb(245, 255, 255, 255));
        } else {
            bg.setShader(new LinearGradient(0, 0, size, size, c1, c2, Shader.TileMode.CLAMP));
        }
        canvas.drawRoundRect(rect, radius, radius, bg);

        Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        textPaint.setColor(whiteSurface ? c1 : Color.WHITE);
        textPaint.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        textPaint.setTextAlign(Paint.Align.CENTER);
        textPaint.setTextSize(38f);
        Paint.FontMetrics fm = textPaint.getFontMetrics();
        float textY = rect.centerY() - (fm.ascent + fm.descent) / 2f;
        canvas.drawText(extractInitials(brandName), rect.centerX(), textY, textPaint);

        return bmp;
    }

    public static JSONObject pickMainCard(JSONArray cards, int offset) {
        if (cards == null || cards.length() == 0) return null;
        if (offset > 0 && cards.length() > 1) {
            return cards.optJSONObject(offset % cards.length());
        }
        for (int i = 0; i < cards.length(); i++) {
            JSONObject candidate = cards.optJSONObject(i);
            if (candidate != null && candidate.optBoolean("isMainWidgetCard", false)) {
                return candidate;
            }
        }
        return cards.optJSONObject(0);
    }
}
