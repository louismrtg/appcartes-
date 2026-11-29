package com.famille.mescartes;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.plugin.WebView;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

@CapacitorPlugin(name = "ApkUpdater")
public class ApkUpdaterPlugin extends Plugin {

    private HttpURLConnection openFollowingRedirects(String rawUrl) throws Exception {
        String currentUrl = rawUrl;
        HttpURLConnection conn = null;
        for (int hops = 0; hops < 5; hops++) {
            URL url = new URL(currentUrl);
            conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(true);
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(25000);
            conn.setRequestProperty("User-Agent", "MesCartes-Android-Updater");
            int status = conn.getResponseCode();
            if (status == HttpURLConnection.HTTP_MOVED_TEMP
                || status == HttpURLConnection.HTTP_MOVED_PERM
                || status == 307
                || status == 308) {
                String next = conn.getHeaderField("Location");
                conn.disconnect();
                if (next == null || !next.startsWith("https://")) {
                    throw new RuntimeException("Redirection invalide");
                }
                currentUrl = next;
                continue;
            }
            break;
        }
        if (conn == null || conn.getResponseCode() < 200 || conn.getResponseCode() >= 300) {
            if (conn != null) conn.disconnect();
            throw new RuntimeException("Echec HTTP lors du telechargement");
        }
        return conn;
    }

    private void emitProgress(int percent) {
        JSObject evt = new JSObject();
        evt.put("percent", Math.max(0, Math.min(100, percent)));
        notifyListeners("downloadProgress", evt);
    }

    private void deleteRecursive(File target) {
        if (target == null || !target.exists()) return;
        if (target.isDirectory()) {
            File[] children = target.listFiles();
            if (children != null) {
                for (File child : children) {
                    deleteRecursive(child);
                }
            }
        }
        target.delete();
    }

    @PluginMethod
    public void downloadAndApplyOta(PluginCall call) {
        final String rawUrl = call.getString("url", "");
        final String rawVersion = call.getString("version", "latest");
        if (rawUrl == null || !rawUrl.startsWith("https://")) {
            call.reject("URL OTA invalide.");
            return;
        }

        new Thread(() -> {
            HttpURLConnection conn = null;
            File zipFile = null;
            try {
                conn = openFollowingRedirects(rawUrl);
                int totalLength = conn.getContentLength();
                Context context = getContext();
                zipFile = new File(context.getCacheDir(), "mescartes-web-bundle.zip");

                try (
                    InputStream input = new BufferedInputStream(conn.getInputStream());
                    FileOutputStream output = new FileOutputStream(zipFile)
                ) {
                    byte[] buffer = new byte[16384];
                    long downloaded = 0;
                    int lastPercent = -1;
                    int count;
                    while ((count = input.read(buffer)) != -1) {
                        downloaded += count;
                        output.write(buffer, 0, count);
                        if (totalLength > 0) {
                            int percent = (int) ((downloaded * 85L) / totalLength);
                            if (percent != lastPercent) {
                                lastPercent = percent;
                                emitProgress(percent);
                            }
                        }
                    }
                    output.flush();
                }

                emitProgress(88);

                String safeVersion = rawVersion.replaceAll("[^a-zA-Z0-9._-]", "_");
                File bundlesRoot = new File(context.getFilesDir(), "ota_bundles");
                File destDir = new File(bundlesRoot, safeVersion);
                if (destDir.exists()) {
                    deleteRecursive(destDir);
                }
                destDir.mkdirs();

                String canonicalDest = destDir.getCanonicalPath() + File.separator;
                try (ZipInputStream zis = new ZipInputStream(new BufferedInputStream(new FileInputStream(zipFile)))) {
                    ZipEntry entry;
                    byte[] buffer = new byte[16384];
                    while ((entry = zis.getNextEntry()) != null) {
                        String entryName = entry.getName();
                        if (entryName.startsWith("dist/")) {
                            entryName = entryName.substring(5);
                        }
                        if (entryName.isEmpty()) {
                            zis.closeEntry();
                            continue;
                        }
                        File outFile = new File(destDir, entryName);
                        String canonicalOut = outFile.getCanonicalPath();
                        if (!canonicalOut.startsWith(canonicalDest)) {
                            throw new SecurityException("Chemin ZIP invalide");
                        }
                        if (entry.isDirectory()) {
                            outFile.mkdirs();
                        } else {
                            File parent = outFile.getParentFile();
                            if (parent != null && !parent.exists()) {
                                parent.mkdirs();
                            }
                            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                                int len;
                                while ((len = zis.read(buffer)) > 0) {
                                    fos.write(buffer, 0, len);
                                }
                            }
                        }
                        zis.closeEntry();
                    }
                }

                File indexHtml = new File(destDir, "index.html");
                if (!indexHtml.exists()) {
                    deleteRecursive(destDir);
                    throw new RuntimeException("index.html manquant dans le bundle OTA");
                }

                emitProgress(96);

                SharedPreferences prefs = context.getSharedPreferences(
                    WebView.WEBVIEW_PREFS_NAME,
                    Activity.MODE_PRIVATE
                );
                prefs.edit().putString(WebView.CAP_SERVER_PATH, destDir.getAbsolutePath()).apply();

                File[] oldBundles = bundlesRoot.listFiles();
                if (oldBundles != null) {
                    for (File dir : oldBundles) {
                        if (!dir.getAbsolutePath().equals(destDir.getAbsolutePath())) {
                            deleteRecursive(dir);
                        }
                    }
                }

                emitProgress(100);
                final String finalPath = destDir.getAbsolutePath();
                JSObject res = new JSObject();
                res.put("applied", true);

                Activity activity = getActivity();
                if (activity != null) {
                    activity.runOnUiThread(() -> {
                        call.resolve(res);
                        getBridge().setServerBasePath(finalPath);
                    });
                } else {
                    call.resolve(res);
                }
            } catch (Exception err) {
                call.reject("Erreur OTA: " + err.getMessage());
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
                if (zipFile != null && zipFile.exists()) {
                    zipFile.delete();
                }
            }
        }).start();
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        final String rawUrl = call.getString("url", "");
        if (rawUrl == null || !rawUrl.startsWith("https://")) {
            call.reject("URL APK invalide.");
            return;
        }

        final Context context = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            && !context.getPackageManager().canRequestPackageInstalls()) {
            Intent settingsIntent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + context.getPackageName())
            );
            settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(settingsIntent);
            call.reject("PERMISSION_REQUIRED");
            return;
        }

        new Thread(() -> {
            HttpURLConnection conn = null;
            File apkFile = null;
            try {
                conn = openFollowingRedirects(rawUrl);
                int totalLength = conn.getContentLength();
                apkFile = new File(context.getCacheDir(), "mescartes-update.apk");

                try (
                    InputStream input = new BufferedInputStream(conn.getInputStream());
                    FileOutputStream output = new FileOutputStream(apkFile)
                ) {
                    byte[] buffer = new byte[16384];
                    long downloaded = 0;
                    int lastPercent = -1;
                    int count;
                    while ((count = input.read(buffer)) != -1) {
                        downloaded += count;
                        output.write(buffer, 0, count);
                        if (totalLength > 0) {
                            int percent = (int) ((downloaded * 95L) / totalLength);
                            if (percent != lastPercent) {
                                lastPercent = percent;
                                emitProgress(percent);
                            }
                        }
                    }
                    output.flush();
                }

                PackageInstaller packageInstaller = context.getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(
                    PackageInstaller.SessionParams.MODE_FULL_INSTALL
                );
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
                }

                int sessionId = packageInstaller.createSession(params);
                try (PackageInstaller.Session session = packageInstaller.openSession(sessionId)) {
                    try (
                        OutputStream out = session.openWrite("base.apk", 0, apkFile.length());
                        InputStream in = new FileInputStream(apkFile)
                    ) {
                        byte[] buf = new byte[16384];
                        int len;
                        while ((len = in.read(buf)) != -1) {
                            out.write(buf, 0, len);
                        }
                        session.fsync(out);
                    }

                    Intent callbackIntent = new Intent(context, InstallResultReceiver.class);
                    int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        piFlags |= PendingIntent.FLAG_MUTABLE;
                    }
                    PendingIntent pendingIntent = PendingIntent.getBroadcast(
                        context,
                        sessionId,
                        callbackIntent,
                        piFlags
                    );
                    session.commit(pendingIntent.getIntentSender());
                }

                emitProgress(100);
                JSObject res = new JSObject();
                res.put("started", true);
                call.resolve(res);
            } catch (Exception err) {
                call.reject("Erreur installation APK: " + err.getMessage());
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
                if (apkFile != null && apkFile.exists()) {
                    apkFile.delete();
                }
            }
        }).start();
    }
}
