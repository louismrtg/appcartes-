package com.famille.mescartes;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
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
}
