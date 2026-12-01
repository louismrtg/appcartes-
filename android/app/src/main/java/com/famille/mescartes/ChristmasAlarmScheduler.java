package com.famille.mescartes;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import java.util.Calendar;

public class ChristmasAlarmScheduler {

    private static final int REQUEST_CODE = 2512;

    public static void scheduleIfNeeded(Context context) {
        scheduleNext(context, false);
    }

    public static void scheduleForNextYear(Context context) {
        scheduleNext(context, true);
    }

    private static void scheduleNext(Context context, boolean forceNextYear) {
        try {
            AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (alarmManager == null) return;

            Calendar now = Calendar.getInstance();
            Calendar target = Calendar.getInstance();
            target.set(Calendar.MONTH, Calendar.DECEMBER);
            target.set(Calendar.DAY_OF_MONTH, 25);
            target.set(Calendar.HOUR_OF_DAY, 9);
            target.set(Calendar.MINUTE, 0);
            target.set(Calendar.SECOND, 0);
            target.set(Calendar.MILLISECOND, 0);

            if (forceNextYear || !target.after(now)) {
                target.add(Calendar.YEAR, 1);
            }

            Intent intent = new Intent(context, ChristmasNotificationReceiver.class);
            PendingIntent pendingIntent = PendingIntent.getBroadcast(
                context,
                REQUEST_CODE,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );

            alarmManager.setAndAllowWhileIdle(
                AlarmManager.RTC_WAKEUP,
                target.getTimeInMillis(),
                pendingIntent
            );
        } catch (Exception ignored) {
            // Non bloquant
        }
    }
}
