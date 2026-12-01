package com.famille.mescartes;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.nfc.NfcAdapter;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "WalletLauncher")
public class WalletLauncherPlugin extends Plugin {

    private static final String[] WALLET_PACKAGES = new String[] {
        "com.google.android.apps.walletnfcrel",
        "com.google.android.apps.nbu.paisa.user"
    };

    @PluginMethod
    public void openGoogleWallet(PluginCall call) {
        Context context = getContext();
        JSObject res = new JSObject();

        NfcAdapter nfcAdapter = NfcAdapter.getDefaultAdapter(context);
        if (nfcAdapter != null && !nfcAdapter.isEnabled()) {
            try {
                Intent nfcIntent = new Intent(Settings.ACTION_NFC_SETTINGS);
                nfcIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(nfcIntent);
                res.put("status", "nfc-disabled");
                call.resolve(res);
                return;
            } catch (Exception ignored) {
                // Poursuit vers l'ouverture de Google Wallet
            }
        }

        PackageManager pm = context.getPackageManager();
        for (String pkg : WALLET_PACKAGES) {
            Intent launch = pm.getLaunchIntentForPackage(pkg);
            if (launch != null) {
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(launch);
                res.put("status", "opened");
                call.resolve(res);
                return;
            }
        }

        res.put("status", "not-installed");
        call.resolve(res);
    }
}
