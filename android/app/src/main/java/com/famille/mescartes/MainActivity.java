package com.famille.mescartes;

import android.Manifest;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import androidx.core.app.ActivityCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WidgetBridgePlugin.class);
        registerPlugin(ApkUpdaterPlugin.class);
        registerPlugin(WalletLauncherPlugin.class);
        super.onCreate(savedInstanceState);

        ChristmasAlarmScheduler.scheduleIfNeeded(this);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                SharedPreferences prefs = getSharedPreferences("mescartes_native_prefs", MODE_PRIVATE);
                if (!prefs.getBoolean("notif_prompted_v25", false)) {
                    prefs.edit().putBoolean("notif_prompted_v25", true).apply();
                    ActivityCompat.requestPermissions(
                        this,
                        new String[] { Manifest.permission.POST_NOTIFICATIONS },
                        1025
                    );
                }
            }
        }
    }
}
