package com.famille.mescartes;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;

public class ChristmasNotificationReceiver extends BroadcastReceiver {

    private static final String CHANNEL_ID = "christmas_gift";
    private static final int NOTIFICATION_ID = 251209;

    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            if (!ChristmasNotificationReceiver.showNotificationNow(context)) {
                ChristmasAlarmScheduler.scheduleForNextYear(context);
                return;
            }
        } finally {
            ChristmasAlarmScheduler.scheduleForNextYear(context);
        }
    }

    public static boolean showNotificationNow(Context context) {
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return false;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Message de Noël",
                NotificationManager.IMPORTANCE_DEFAULT
            );
            channel.setDescription("Notification spéciale du 25 décembre");
            nm.createNotificationChannel(channel);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            return false;
        }

        Intent openIntent = new Intent(
            Intent.ACTION_VIEW,
            Uri.parse("mescartes://christmas"),
            context,
            MainActivity.class
        );
        openIntent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
            | Intent.FLAG_ACTIVITY_CLEAR_TOP
            | Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        PendingIntent contentIntent = PendingIntent.getActivity(
            context,
            NOTIFICATION_ID,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_qs_tile_cards)
            .setContentTitle("Joyeux Noël Papa")
            .setContentText("Un petit mot de Louis t'attend.")
            .setStyle(new NotificationCompat.BigTextStyle().bigText(
                "Un petit mot de Louis t'attend. Appuie ici pour l'ouvrir."
            ))
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true)
            .setContentIntent(contentIntent);

        nm.notify(NOTIFICATION_ID, builder.build());
        return true;
    }
}
