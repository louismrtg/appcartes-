package com.famille.mescartes;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {

    @PluginMethod
    public void refreshWidgets(PluginCall call) {
        Context context = getContext();
        AppWidgetManager manager = AppWidgetManager.getInstance(context);

        for (int id : manager.getAppWidgetIds(new ComponentName(context, MesCartesQuickWidgetProvider.class))) {
            MesCartesQuickWidgetProvider.updateAppWidget(context, manager, id);
        }
        for (int id : manager.getAppWidgetIds(new ComponentName(context, MesCartesBarcodeWidgetProvider.class))) {
            MesCartesBarcodeWidgetProvider.updateAppWidget(context, manager, id);
        }
        for (int id : manager.getAppWidgetIds(new ComponentName(context, MesCartesMiniWidgetProvider.class))) {
            MesCartesMiniWidgetProvider.updateAppWidget(context, manager, id);
        }
        for (int id : manager.getAppWidgetIds(new ComponentName(context, MesCartesListWidgetProvider.class))) {
            MesCartesListWidgetProvider.updateAppWidget(context, manager, id);
        }

        call.resolve();
    }

    @PluginMethod
    public void triggerChristmasPreviewNotification(PluginCall call) {
        boolean sent = ChristmasNotificationReceiver.showNotificationNow(getContext());
        JSObject res = new JSObject();
        res.put("sent", sent);
        if (!sent) {
            res.put("reason", "permission");
        }
        call.resolve(res);
    }
}
