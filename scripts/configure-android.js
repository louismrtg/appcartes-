#!/usr/bin/env node
/**
 * Script idempotent de configuration Android pour Mes Cartes
 * - Injecte les permissions CAMERA, USE_BIOMETRIC, USE_FINGERPRINT, WAKE_LOCK, VIBRATE
 * - Ajoute les métadonnées ML Kit Barcode Scanner
 * - Configure le deep-link mescartes://card/<id>
 * - Ajoute ZXing core dans app/build.gradle pour le rendu natif de codes-barres en Widget
 * - Génère WidgetBridgePlugin + MainActivity + 2 Widgets natifs compatibles Motorola Launcher :
 *   1) MesCartesQuickWidgetProvider ("Accès Rapide — 3 Cartes")
 *   2) MesCartesBarcodeWidgetProvider ("Carte Favorite Directe" avec code-barres scannable)
 *
 * © Louis Martignon (@louismrtg)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const ANDROID_MAIN = path.join(ROOT_DIR, 'android', 'app', 'src', 'main');
const MANIFEST_PATH = path.join(ANDROID_MAIN, 'AndroidManifest.xml');
const APP_BUILD_GRADLE = path.join(ROOT_DIR, 'android', 'app', 'build.gradle');

if (!fs.existsSync(MANIFEST_PATH)) {
  console.error('AndroidManifest.xml introuvable. Executez d abord "npx cap add android".');
  process.exit(1);
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function removeIfExists(filePath) {
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

function patchAppBuildGradle() {
  if (!fs.existsSync(APP_BUILD_GRADLE)) return;
  const original = fs.readFileSync(APP_BUILD_GRADLE, 'utf8');
  let gradle = original;

  const pkgPath = path.join(ROOT_DIR, 'package.json');
  const pkgVersion = JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version || '1.0.0';
  const [major = 0, minor = 0, patch = 0] = pkgVersion
    .split('.')
    .map((n) => Number.parseInt(n, 10) || 0);
  const versionCode = major * 10000 + minor * 100 + patch;

  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
  gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${pkgVersion}"`);

  const signingAndBuildTypesBlock = `    signingConfigs {
        debug {
            storeFile file(System.getenv("ANDROID_KEYSTORE_PATH") ?: "debug.keystore")
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD") ?: "android"
            keyAlias System.getenv("ANDROID_KEY_ALIAS") ?: "androiddebugkey"
            keyPassword System.getenv("ANDROID_KEY_PASSWORD") ?: "android"
        }
        release {
            def ksPath = System.getenv("RELEASE_KEYSTORE_PATH")
            if (ksPath && file(ksPath).exists()) {
                storeFile file(ksPath)
                storePassword System.getenv("RELEASE_KEYSTORE_PASSWORD")
                keyAlias System.getenv("RELEASE_KEY_ALIAS")
                keyPassword System.getenv("RELEASE_KEY_PASSWORD")
            } else {
                storeFile file("debug.keystore")
                storePassword "android"
                keyAlias "androiddebugkey"
                keyPassword "android"
            }
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            signingConfig signingConfigs.release
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'
        }
    }`;

  if (!gradle.includes('signingConfigs.release')) {
    if (gradle.includes('signingConfigs')) {
      gradle = gradle.replace(
        /    signingConfigs\s*\{[\s\S]*?\r?\n\}/,
        `${signingAndBuildTypesBlock}\n}`
      );
    } else {
      gradle = gradle.replace(
        /    buildTypes\s*\{[\s\S]*?\r?\n\}/,
        `${signingAndBuildTypesBlock}\n}`
      );
    }
  }

  gradle = gradle.replace('if (ksPath) {', 'if (ksPath && file(ksPath).exists()) {');

  if (!gradle.includes('com.google.zxing:core')) {
    gradle = gradle.replace(
      "implementation project(':capacitor-android')",
      "implementation project(':capacitor-android')\n    implementation 'com.google.zxing:core:3.5.3'"
    );
  }

  if (gradle !== original) {
    fs.writeFileSync(APP_BUILD_GRADLE, gradle, 'utf8');
    console.log(`android/app/build.gradle mis a jour (versionCode=${versionCode}, versionName=${pkgVersion}, signingConfigs.debug).`);
  }
}

function patchManifest() {
  let manifest = fs.readFileSync(MANIFEST_PATH, 'utf8');

  // Nettoyer l'ancien receiver v1 si présent
  manifest = manifest.replace(
    /\s*<receiver[\s\S]*?MesCartesWidgetProvider[\s\S]*?<\/receiver>/g,
    ''
  );

  const permissions = [
    '<uses-permission android:name="android.permission.CAMERA" />',
    '<uses-permission android:name="android.permission.USE_BIOMETRIC" />',
    '<uses-permission android:name="android.permission.USE_FINGERPRINT" />',
    '<uses-permission android:name="android.permission.WAKE_LOCK" />',
    '<uses-permission android:name="android.permission.VIBRATE" />',
    '<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />',
    '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
    '<uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />',
    '<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />',
    '<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />',
    '<uses-feature android:name="android.hardware.location.gps" android:required="false" />',
    '<uses-feature android:name="android.hardware.camera" android:required="false" />',
    '<uses-feature android:name="android.hardware.camera.autofocus" android:required="false" />',
  ];

  const missingPermissions = permissions.filter((perm) => {
    const match = perm.match(/android:name="([^"]+)"/);
    return match && !manifest.includes(match[1]);
  });

  if (missingPermissions.length > 0) {
    manifest = manifest.replace(
      '</manifest>',
      `    <!-- Permissions injectees par scripts/configure-android.js -->\n    ${missingPermissions.join('\n    ')}\n</manifest>`
    );
  }

  if (!manifest.includes('com.google.android.apps.walletnfcrel')) {
    manifest = manifest.replace(
      '<application',
      `<queries>\n        <package android:name="com.google.android.apps.walletnfcrel" />\n        <package android:name="com.google.android.apps.nbu.paisa.user" />\n    </queries>\n\n    <application`
    );
  }

  if (!manifest.includes('android:fullBackupContent') && manifest.includes('android:allowBackup="true"')) {
    manifest = manifest.replace(
      'android:allowBackup="true"',
      'android:allowBackup="true"\n        android:fullBackupContent="@xml/backup_rules"\n        android:dataExtractionRules="@xml/data_extraction_rules"'
    );
  }

  if (!manifest.includes('com.google.mlkit.vision.DEPENDENCIES')) {
    manifest = manifest.replace(
      '</application>',
      `        <meta-data\n            android:name="com.google.mlkit.vision.DEPENDENCIES"\n            android:value="barcode_ui" />\n    </application>`
    );
  }

  if (!manifest.includes('android:scheme="mescartes"')) {
    const deepLinkFilter = `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="mescartes" android:host="card" />
            </intent-filter>`;

    manifest = manifest.replace('</activity>', `${deepLinkFilter}\n        </activity>`);
  }

  if (!manifest.includes('MesCartesQuickWidgetProvider')) {
    const receiversBlock = `
        <receiver
            android:name=".MesCartesQuickWidgetProvider"
            android:exported="true"
            android:label="@string/widget_quick_name">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/mes_cartes_quick_widget_info" />
        </receiver>

        <receiver
            android:name=".MesCartesBarcodeWidgetProvider"
            android:exported="true"
            android:label="@string/widget_barcode_name">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/mes_cartes_barcode_widget_info" />
        </receiver>`;

    manifest = manifest.replace('</application>', `${receiversBlock}\n    </application>`);
  }

  if (!manifest.includes('InstallResultReceiver')) {
    const installReceiverBlock = `
        <receiver
            android:name=".InstallResultReceiver"
            android:exported="false" />`;
    manifest = manifest.replace('</application>', `${installReceiverBlock}\n    </application>`);
  }

  if (!manifest.includes('MesCartesTileService')) {
    const tileServiceBlock = `
        <service
            android:name=".MesCartesTileService"
            android:icon="@drawable/ic_qs_tile_cards"
            android:label="Mes Cartes"
            android:permission="android.permission.BIND_QUICK_SETTINGS_TILE"
            android:exported="true">
            <intent-filter>
                <action android:name="android.service.quicksettings.action.QS_TILE" />
            </intent-filter>
        </service>`;
    manifest = manifest.replace('</application>', `${tileServiceBlock}\n    </application>`);
  }

  if (!manifest.includes('ChristmasNotificationReceiver')) {
    const christmasReceiversBlock = `
        <receiver
            android:name=".ChristmasNotificationReceiver"
            android:exported="false" />

        <receiver
            android:name=".ChristmasBootReceiver"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
            </intent-filter>
        </receiver>`;
    manifest = manifest.replace('</application>', `${christmasReceiversBlock}\n    </application>`);
  }

  fs.writeFileSync(MANIFEST_PATH, manifest, 'utf8');
  console.log('AndroidManifest.xml mis a jour avec permissions, MLKit, deep-link et 2 Widgets.');
}

function patchStringsXml() {
  const stringsPath = path.join(ANDROID_MAIN, 'res', 'values', 'strings.xml');
  if (!fs.existsSync(stringsPath)) return;

  let stringsXml = fs.readFileSync(stringsPath, 'utf8');
  // Supprime d'eventuelles anciennes cles v1
  stringsXml = stringsXml.replace(/\s*<string name="widget_name">[\s\S]*?<\/string>/g, '');
  stringsXml = stringsXml.replace(/\s*<string name="widget_description">[\s\S]*?<\/string>/g, '');

  if (!stringsXml.includes('widget_quick_name')) {
    stringsXml = stringsXml.replace(
      '</resources>',
      `    <string name="widget_quick_name">Mes Cartes — Acces Rapide (3 Cartes)</string>
    <string name="widget_quick_description">Acces direct en un appui vers vos 3 cartes favorites.</string>
    <string name="widget_barcode_name">Mes Cartes — Carte Favorite Directe</string>
    <string name="widget_barcode_description">Affiche directement le code-barres de votre carte principale.</string>
</resources>`
    );
  }
  fs.writeFileSync(stringsPath, stringsXml, 'utf8');
  console.log('res/values/strings.xml mis a jour.');
}

function writeAdaptiveIconFiles() {
  const drawableDir = path.join(ANDROID_MAIN, 'res', 'drawable');
  const anydpiDir = path.join(ANDROID_MAIN, 'res', 'mipmap-anydpi-v26');
  ensureDir(drawableDir);
  ensureDir(anydpiDir);

  fs.writeFileSync(
    path.join(drawableDir, 'ic_launcher_background.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <gradient
        android:angle="315"
        android:startColor="#0B1120"
        android:centerColor="#172554"
        android:endColor="#1D4ED8"
        android:type="linear" />
</shape>
`,
    'utf8'
  );

  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
  fs.writeFileSync(path.join(anydpiDir, 'ic_launcher.xml'), adaptiveXml, 'utf8');
  fs.writeFileSync(path.join(anydpiDir, 'ic_launcher_round.xml'), adaptiveXml, 'utf8');
  console.log('Icone adaptative Android mise a jour.');
}

function writeWidgetAndBridgeFiles() {
  const drawableDir = path.join(ANDROID_MAIN, 'res', 'drawable');
  const layoutDir = path.join(ANDROID_MAIN, 'res', 'layout');
  const xmlDir = path.join(ANDROID_MAIN, 'res', 'xml');
  const javaDir = path.join(ANDROID_MAIN, 'java', 'com', 'famille', 'mescartes');

  ensureDir(drawableDir);
  ensureDir(layoutDir);
  ensureDir(xmlDir);
  ensureDir(javaDir);

  // Nettoyage des fichiers v1 s'ils existent
  removeIfExists(path.join(javaDir, 'MesCartesWidgetProvider.java'));
  removeIfExists(path.join(layoutDir, 'widget_mes_cartes.xml'));
  removeIfExists(path.join(xmlDir, 'mes_cartes_widget_info.xml'));

  // Drawables modernes Material You / Wallet
  fs.writeFileSync(
    path.join(drawableDir, 'widget_bg.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <gradient
        android:angle="315"
        android:startColor="#0F172A"
        android:endColor="#1E293B"
        android:type="linear" />
    <corners android:radius="28dp" />
    <stroke android:width="1dp" android:color="#334155" />
</shape>
`,
    'utf8'
  );

  fs.writeFileSync(
    path.join(drawableDir, 'widget_pill_btn.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#26FFFFFF" />
    <corners android:radius="50dp" />
</shape>
`,
    'utf8'
  );

  fs.writeFileSync(
    path.join(drawableDir, 'widget_card_pill.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <gradient
        android:angle="315"
        android:startColor="#2563EB"
        android:endColor="#1E3A8A"
        android:type="linear" />
    <corners android:radius="18dp" />
</shape>
`,
    'utf8'
  );

  fs.writeFileSync(
    path.join(drawableDir, 'widget_white_box.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#FFFFFF" />
    <corners android:radius="20dp" />
</shape>
`,
    'utf8'
  );

  // Info XML Widget 1 (Acces Rapide 3 Cartes)
  fs.writeFileSync(
    path.join(xmlDir, 'mes_cartes_quick_widget_info.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="250dp"
    android:minHeight="110dp"
    android:targetCellWidth="4"
    android:targetCellHeight="2"
    android:updatePeriodMillis="1800000"
    android:initialLayout="@layout/widget_quick_cards"
    android:resizeMode="horizontal|vertical"
    android:widgetCategory="home_screen"
    android:description="@string/widget_quick_description" />
`,
    'utf8'
  );

  // Info XML Widget 2 (Carte Favorite Directe)
  fs.writeFileSync(
    path.join(xmlDir, 'mes_cartes_barcode_widget_info.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="250dp"
    android:minHeight="120dp"
    android:targetCellWidth="4"
    android:targetCellHeight="2"
    android:updatePeriodMillis="1800000"
    android:initialLayout="@layout/widget_barcode_direct"
    android:resizeMode="horizontal|vertical"
    android:widgetCategory="home_screen"
    android:description="@string/widget_barcode_description" />
`,
    'utf8'
  );

  // Layout XML Widget 1 : Cartes arrondies avec degrade rendu par Bitmap (aucun rectangle coupe)
  fs.writeFileSync(
    path.join(layoutDir, 'widget_quick_cards.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/quick_widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/widget_bg"
    android:orientation="vertical"
    android:padding="14dp">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:gravity="center_vertical"
        android:orientation="horizontal"
        android:paddingBottom="10dp">

        <TextView
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:text="Mes Cartes"
            android:textColor="#F8FAFC"
            android:textSize="14sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/quick_open_wallet"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:background="@drawable/widget_pill_btn"
            android:paddingLeft="10dp"
            android:paddingRight="10dp"
            android:paddingTop="4dp"
            android:paddingBottom="4dp"
            android:text="Portefeuille"
            android:textColor="#E2E8F0"
            android:textSize="11sp"
            android:textStyle="bold" />
    </LinearLayout>

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:gravity="center"
        android:orientation="horizontal">

        <FrameLayout
            android:id="@+id/quick_slot_1"
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_marginEnd="8dp"
            android:layout_weight="1">

            <ImageView
                android:id="@+id/quick_slot_1_bg"
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:contentDescription="Fond carte 1"
                android:scaleType="fitXY" />

            <LinearLayout
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:gravity="bottom|start"
                android:orientation="vertical"
                android:padding="10dp">

                <TextView
                    android:id="@+id/quick_slot_1_title"
                    android:layout_width="match_parent"
                    android:layout_height="wrap_content"
                    android:ellipsize="end"
                    android:maxLines="1"
                    android:text="Carte 1"
                    android:textColor="#FFFFFF"
                    android:textSize="13sp"
                    android:textStyle="bold" />

                <TextView
                    android:id="@+id/quick_slot_1_sub"
                    android:layout_width="match_parent"
                    android:layout_height="wrap_content"
                    android:ellipsize="end"
                    android:maxLines="1"
                    android:text="Ouvrir"
                    android:textColor="#D9FFFFFF"
                    android:textSize="10sp" />
            </LinearLayout>
        </FrameLayout>

        <FrameLayout
            android:id="@+id/quick_slot_2"
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_marginEnd="8dp"
            android:layout_weight="1">

            <ImageView
                android:id="@+id/quick_slot_2_bg"
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:contentDescription="Fond carte 2"
                android:scaleType="fitXY" />

            <LinearLayout
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:gravity="bottom|start"
                android:orientation="vertical"
                android:padding="10dp">

                <TextView
                    android:id="@+id/quick_slot_2_title"
                    android:layout_width="match_parent"
                    android:layout_height="wrap_content"
                    android:ellipsize="end"
                    android:maxLines="1"
                    android:text="Carte 2"
                    android:textColor="#FFFFFF"
                    android:textSize="13sp"
                    android:textStyle="bold" />

                <TextView
                    android:id="@+id/quick_slot_2_sub"
                    android:layout_width="match_parent"
                    android:layout_height="wrap_content"
                    android:ellipsize="end"
                    android:maxLines="1"
                    android:text="Ouvrir"
                    android:textColor="#D9FFFFFF"
                    android:textSize="10sp" />
            </LinearLayout>
        </FrameLayout>

        <FrameLayout
            android:id="@+id/quick_slot_3"
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1">

            <ImageView
                android:id="@+id/quick_slot_3_bg"
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:contentDescription="Fond carte 3"
                android:scaleType="fitXY" />

            <LinearLayout
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:gravity="bottom|start"
                android:orientation="vertical"
                android:padding="10dp">

                <TextView
                    android:id="@+id/quick_slot_3_title"
                    android:layout_width="match_parent"
                    android:layout_height="wrap_content"
                    android:ellipsize="end"
                    android:maxLines="1"
                    android:text="Carte 3"
                    android:textColor="#FFFFFF"
                    android:textSize="13sp"
                    android:textStyle="bold" />

                <TextView
                    android:id="@+id/quick_slot_3_sub"
                    android:layout_width="match_parent"
                    android:layout_height="wrap_content"
                    android:ellipsize="end"
                    android:maxLines="1"
                    android:text="Ouvrir"
                    android:textColor="#D9FFFFFF"
                    android:textSize="10sp" />
            </LinearLayout>
        </FrameLayout>
    </LinearLayout>
</LinearLayout>
`,
    'utf8'
  );

  // Layout XML Widget 2 (Carte Favorite Directe avec badge couleur + code-barres plein cadre)
  fs.writeFileSync(
    path.join(layoutDir, 'widget_barcode_direct.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/barcode_widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/widget_bg"
    android:orientation="vertical"
    android:padding="12dp">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:gravity="center_vertical"
        android:orientation="horizontal"
        android:paddingBottom="8dp">

        <ImageView
            android:id="@+id/barcode_widget_accent"
            android:layout_width="14dp"
            android:layout_height="14dp"
            android:layout_marginEnd="8dp"
            android:contentDescription="Couleur carte" />

        <TextView
            android:id="@+id/barcode_widget_title"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:ellipsize="end"
            android:maxLines="1"
            android:text="Carte principale"
            android:textColor="#F8FAFC"
            android:textSize="14sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/barcode_widget_brand"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:background="@drawable/widget_pill_btn"
            android:paddingLeft="9dp"
            android:paddingRight="9dp"
            android:paddingTop="3dp"
            android:paddingBottom="3dp"
            android:text="Mes Cartes"
            android:textColor="#E2E8F0"
            android:textSize="10sp"
            android:textStyle="bold" />
    </LinearLayout>

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:background="@drawable/widget_white_box"
        android:gravity="center"
        android:orientation="vertical"
        android:paddingLeft="12dp"
        android:paddingRight="12dp"
        android:paddingTop="8dp"
        android:paddingBottom="8dp">

        <ImageView
            android:id="@+id/barcode_widget_image"
            android:layout_width="match_parent"
            android:layout_height="0dp"
            android:layout_weight="1"
            android:contentDescription="Code-barres de la carte"
            android:scaleType="fitCenter" />

        <TextView
            android:id="@+id/barcode_widget_number"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="3dp"
            android:ellipsize="end"
            android:maxLines="1"
            android:text="Appuyez pour ouvrir"
            android:textColor="#0F172A"
            android:textSize="12sp"
            android:textStyle="bold"
            android:typeface="monospace" />
    </LinearLayout>
</LinearLayout>
`,
    'utf8'
  );

  // Java Provider 1 : MesCartesQuickWidgetProvider avec rendu Bitmap arrondi degrade
  fs.writeFileSync(
    path.join(javaDir, 'MesCartesQuickWidgetProvider.java'),
    `package com.famille.mescartes;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.net.Uri;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

public class MesCartesQuickWidgetProvider extends AppWidgetProvider {

    private static final String PREFS_NAME = "CapacitorStorage";
    private static final String WIDGET_PAYLOAD_KEY = "mescartes_widget_payload";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    public static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_quick_cards);

        Intent openAppIntent = new Intent(context, MainActivity.class);
        openAppIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        views.setOnClickPendingIntent(
            R.id.quick_open_wallet,
            createPendingIntent(context, 1000 + appWidgetId, openAppIntent)
        );

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String rawJson = prefs.getString(WIDGET_PAYLOAD_KEY, "[]");

        int[] slotIds = { R.id.quick_slot_1, R.id.quick_slot_2, R.id.quick_slot_3 };
        int[] bgIds = { R.id.quick_slot_1_bg, R.id.quick_slot_2_bg, R.id.quick_slot_3_bg };
        int[] titleIds = { R.id.quick_slot_1_title, R.id.quick_slot_2_title, R.id.quick_slot_3_title };
        int[] subIds = { R.id.quick_slot_1_sub, R.id.quick_slot_2_sub, R.id.quick_slot_3_sub };

        try {
            JSONArray cards = new JSONArray(rawJson);
            for (int i = 0; i < 3; i++) {
                if (i < cards.length()) {
                    JSONObject card = cards.getJSONObject(i);
                    String cardId = card.optString("id", "");
                    String brandName = card.optString("brandName", "Carte");
                    String customName = card.optString("customName", brandName);
                    String colorHex = card.optString("primaryColor", "#2563EB");

                    views.setViewVisibility(slotIds[i], View.VISIBLE);
                    views.setTextViewText(titleIds[i], customName);
                    views.setTextViewText(subIds[i], brandName);
                    views.setImageViewBitmap(bgIds[i], drawRoundedCardBitmap(colorHex));

                    Intent cardIntent = new Intent(
                        Intent.ACTION_VIEW,
                        Uri.parse("mescartes://card/" + Uri.encode(cardId)),
                        context,
                        MainActivity.class
                    );
                    cardIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                    views.setOnClickPendingIntent(
                        slotIds[i],
                        createPendingIntent(context, 2000 + (appWidgetId * 10) + i, cardIntent)
                    );
                } else if (cards.length() == 0 && i == 0) {
                    views.setViewVisibility(slotIds[i], View.VISIBLE);
                    views.setTextViewText(titleIds[i], "Ajouter une carte");
                    views.setTextViewText(subIds[i], "Ouvrir le portefeuille");
                    views.setImageViewBitmap(bgIds[i], drawRoundedCardBitmap("#2563EB"));
                    views.setOnClickPendingIntent(
                        slotIds[i],
                        createPendingIntent(context, 3000 + appWidgetId, openAppIntent)
                    );
                } else {
                    views.setViewVisibility(slotIds[i], View.GONE);
                }
            }
        } catch (Exception e) {
            views.setViewVisibility(slotIds[0], View.VISIBLE);
            views.setTextViewText(titleIds[0], "Mes Cartes");
            views.setTextViewText(subIds[0], "Ouvrir");
            views.setImageViewBitmap(bgIds[0], drawRoundedCardBitmap("#2563EB"));
            views.setOnClickPendingIntent(
                slotIds[0],
                createPendingIntent(context, 4000 + appWidgetId, openAppIntent)
            );
            views.setViewVisibility(slotIds[1], View.GONE);
            views.setViewVisibility(slotIds[2], View.GONE);
        }

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    private static Bitmap drawRoundedCardBitmap(String hex) {
        int baseColor;
        try {
            baseColor = Color.parseColor(hex);
        } catch (IllegalArgumentException e) {
            baseColor = Color.parseColor("#2563EB");
        }
        int darkerColor = Color.rgb(
            Math.max(0, (int) (Color.red(baseColor) * 0.58)),
            Math.max(0, (int) (Color.green(baseColor) * 0.58)),
            Math.max(0, (int) (Color.blue(baseColor) * 0.58))
        );

        int w = 360;
        int h = 220;
        float radius = 38f;
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);

        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setShader(new LinearGradient(0, 0, w, h, baseColor, darkerColor, Shader.TileMode.CLAMP));
        RectF rect = new RectF(2f, 2f, w - 2f, h - 2f);
        canvas.drawRoundRect(rect, radius, radius, paint);

        // Reflet subtil en haut a droite
        Paint gloss = new Paint(Paint.ANTI_ALIAS_FLAG);
        gloss.setColor(Color.argb(34, 255, 255, 255));
        canvas.drawCircle(w * 0.85f, h * 0.12f, w * 0.34f, gloss);

        // Bordure legere
        Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
        stroke.setStyle(Paint.Style.STROKE);
        stroke.setStrokeWidth(2.5f);
        stroke.setColor(Color.argb(72, 255, 255, 255));
        canvas.drawRoundRect(rect, radius, radius, stroke);

        return bmp;
    }

    private static PendingIntent createPendingIntent(Context context, int requestCode, Intent intent) {
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(context, requestCode, intent, flags);
    }
}
`,
    'utf8'
  );

  // Java Provider 2 : MesCartesBarcodeWidgetProvider avec pastille couleur + code-barres haute resolution
  fs.writeFileSync(
    path.join(javaDir, 'MesCartesBarcodeWidgetProvider.java'),
    `package com.famille.mescartes;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.net.Uri;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.MultiFormatWriter;
import com.google.zxing.common.BitMatrix;
import org.json.JSONArray;
import org.json.JSONObject;

public class MesCartesBarcodeWidgetProvider extends AppWidgetProvider {

    private static final String PREFS_NAME = "CapacitorStorage";
    private static final String WIDGET_PAYLOAD_KEY = "mescartes_widget_payload";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    public static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_barcode_direct);

        Intent openAppIntent = new Intent(context, MainActivity.class);
        openAppIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String rawJson = prefs.getString(WIDGET_PAYLOAD_KEY, "[]");

        try {
            JSONArray cards = new JSONArray(rawJson);
            JSONObject selected = null;
            for (int i = 0; i < cards.length(); i++) {
                JSONObject candidate = cards.getJSONObject(i);
                if (candidate.optBoolean("isMainWidgetCard", false)) {
                    selected = candidate;
                    break;
                }
            }
            if (selected == null && cards.length() > 0) {
                selected = cards.getJSONObject(0);
            }

            if (selected != null) {
                String cardId = selected.optString("id", "");
                String brandName = selected.optString("brandName", "Mes Cartes");
                String customName = selected.optString("customName", brandName);
                String colorHex = selected.optString("primaryColor", "#2563EB");
                String barcodeValue = selected.optString("barcodeValue", "");
                String formatStr = selected.optString("barcodeFormat", "CODE_128");

                views.setTextViewText(R.id.barcode_widget_title, customName);
                views.setTextViewText(R.id.barcode_widget_brand, brandName);
                views.setTextViewText(R.id.barcode_widget_number, barcodeValue);
                views.setImageViewBitmap(R.id.barcode_widget_accent, drawDotBitmap(colorHex));

                Bitmap bmp = renderBarcodeBitmap(barcodeValue, formatStr);
                if (bmp != null) {
                    views.setViewVisibility(R.id.barcode_widget_image, View.VISIBLE);
                    views.setImageViewBitmap(R.id.barcode_widget_image, bmp);
                } else {
                    views.setViewVisibility(R.id.barcode_widget_image, View.GONE);
                }

                Intent cardIntent = new Intent(
                    Intent.ACTION_VIEW,
                    Uri.parse("mescartes://card/" + Uri.encode(cardId)),
                    context,
                    MainActivity.class
                );
                cardIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                views.setOnClickPendingIntent(
                    R.id.barcode_widget_root,
                    createPendingIntent(context, 5000 + appWidgetId, cardIntent)
                );
            } else {
                views.setTextViewText(R.id.barcode_widget_title, "Carte Favorite Directe");
                views.setTextViewText(R.id.barcode_widget_brand, "Mes Cartes");
                views.setTextViewText(R.id.barcode_widget_number, "Epinglez une carte dans Parametres");
                views.setImageViewBitmap(R.id.barcode_widget_accent, drawDotBitmap("#2563EB"));
                views.setViewVisibility(R.id.barcode_widget_image, View.GONE);
                views.setOnClickPendingIntent(
                    R.id.barcode_widget_root,
                    createPendingIntent(context, 5500 + appWidgetId, openAppIntent)
                );
            }
        } catch (Exception e) {
            views.setTextViewText(R.id.barcode_widget_title, "Mes Cartes");
            views.setTextViewText(R.id.barcode_widget_number, "Appuyez pour ouvrir");
            views.setImageViewBitmap(R.id.barcode_widget_accent, drawDotBitmap("#2563EB"));
            views.setViewVisibility(R.id.barcode_widget_image, View.GONE);
            views.setOnClickPendingIntent(
                R.id.barcode_widget_root,
                createPendingIntent(context, 5800 + appWidgetId, openAppIntent)
            );
        }

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    private static Bitmap drawDotBitmap(String hex) {
        int color;
        try {
            color = Color.parseColor(hex);
        } catch (IllegalArgumentException e) {
            color = Color.parseColor("#2563EB");
        }
        Bitmap bmp = Bitmap.createBitmap(42, 42, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(color);
        canvas.drawCircle(21f, 21f, 18f, p);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(3f);
        p.setColor(Color.argb(140, 255, 255, 255));
        canvas.drawCircle(21f, 21f, 18f, p);
        return bmp;
    }

    private static Bitmap renderBarcodeBitmap(String value, String formatStr) {
        if (value == null || value.trim().isEmpty()) return null;
        BarcodeFormat format = mapFormat(formatStr);
        boolean is2d = format == BarcodeFormat.QR_CODE || format == BarcodeFormat.DATA_MATRIX;
        int width = is2d ? 360 : 800;
        int height = is2d ? 360 : 200;

        MultiFormatWriter writer = new MultiFormatWriter();
        BitMatrix matrix;
        try {
            matrix = writer.encode(value, format, width, height);
        } catch (Exception firstError) {
            try {
                matrix = writer.encode(value, BarcodeFormat.CODE_128, 800, 200);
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

    private static PendingIntent createPendingIntent(Context context, int requestCode, Intent intent) {
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(context, requestCode, intent, flags);
    }
}
`,
    'utf8'
  );

  // Plugin Capacitor natif pour rafraichir instantanement les widgets depuis le code JS
  fs.writeFileSync(
    path.join(javaDir, 'WidgetBridgePlugin.java'),
    `package com.famille.mescartes;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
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

        int[] quickIds = manager.getAppWidgetIds(
            new ComponentName(context, MesCartesQuickWidgetProvider.class)
        );
        for (int id : quickIds) {
            MesCartesQuickWidgetProvider.updateAppWidget(context, manager, id);
        }

        int[] barcodeIds = manager.getAppWidgetIds(
            new ComponentName(context, MesCartesBarcodeWidgetProvider.class)
        );
        for (int id : barcodeIds) {
            MesCartesBarcodeWidgetProvider.updateAppWidget(context, manager, id);
        }

        call.resolve();
    }
}
`,
    'utf8'
  );

  // Recepteur natif PackageInstaller (affiche uniquement la confirmation systeme officielle)
  fs.writeFileSync(
    path.join(javaDir, 'InstallResultReceiver.java'),
    `package com.famille.mescartes;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;

public class InstallResultReceiver extends BroadcastReceiver {

    @Override
    @SuppressWarnings("deprecation")
    public void onReceive(Context context, Intent intent) {
        int status = intent.getIntExtra(
            PackageInstaller.EXTRA_STATUS,
            PackageInstaller.STATUS_FAILURE
        );

        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirmIntent;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                confirmIntent = intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class);
            } else {
                confirmIntent = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            }

            if (confirmIntent != null) {
                confirmIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(confirmIntent);
            }
        }
    }
}
`,
    'utf8'
  );

  // Plugin Capacitor natif pour mises a jour OTA instantanees (web-bundle.zip) et PackageInstaller APK
  fs.writeFileSync(
    path.join(javaDir, 'ApkUpdaterPlugin.java'),
    `package com.famille.mescartes;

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
`,
    'utf8'
  );

  // Icone vectorielle monochrome pour la tuile rapide Android 12-15 et les notifications
  fs.writeFileSync(
    path.join(drawableDir, 'ic_qs_tile_cards.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M20,6H4C2.9,6 2,6.9 2,8v8c0,1.1 0.9,2 2,2h16c1.1,0 2,-0.9 2,-2V8C22,6.9 21.1,6 20,6zM20,16H4v-5h16V16zM20,9H4V8h16V9z" />
</vector>
`,
    'utf8'
  );

  // Regles Android Auto Backup : uniquement CapacitorStorage.xml (parametres + miroir leger sans logos Base64)
  fs.writeFileSync(
    path.join(xmlDir, 'backup_rules.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
    <include domain="sharedpref" path="CapacitorStorage.xml" />
</full-backup-content>
`,
    'utf8'
  );

  fs.writeFileSync(
    path.join(xmlDir, 'data_extraction_rules.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
    <cloud-backup>
        <include domain="sharedpref" path="CapacitorStorage.xml" />
    </cloud-backup>
    <device-transfer>
        <include domain="sharedpref" path="CapacitorStorage.xml" />
    </device-transfer>
</data-extraction-rules>
`,
    'utf8'
  );

  // Tuile rapide dans le volet Wi-Fi / Bluetooth (compatible Android 14/15 API 34+)
  fs.writeFileSync(
    path.join(javaDir, 'MesCartesTileService.java'),
    `package com.famille.mescartes;

import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

public class MesCartesTileService extends TileService {

    @Override
    public void onStartListening() {
        super.onStartListening();
        Tile tile = getQsTile();
        if (tile != null) {
            tile.setLabel("Mes Cartes");
            tile.setState(Tile.STATE_INACTIVE);
            tile.updateTile();
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onClick() {
        super.onClick();
        Intent intent = new Intent(this, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            PendingIntent pendingIntent = PendingIntent.getActivity(
                this,
                0,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            startActivityAndCollapse(pendingIntent);
        } else {
            startActivityAndCollapse(intent);
        }
    }
}
`,
    'utf8'
  );

  // Plugin Capacitor pour verifier le NFC et ouvrir Google Wallet en un appui depuis la caisse
  fs.writeFileSync(
    path.join(javaDir, 'WalletLauncherPlugin.java'),
    `package com.famille.mescartes;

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
`,
    'utf8'
  );

  // Programmateur et recepteurs pour la notification du 25 decembre a 9h00
  fs.writeFileSync(
    path.join(javaDir, 'ChristmasAlarmScheduler.java'),
    `package com.famille.mescartes;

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
`,
    'utf8'
  );

  fs.writeFileSync(
    path.join(javaDir, 'ChristmasNotificationReceiver.java'),
    `package com.famille.mescartes;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;

public class ChristmasNotificationReceiver extends BroadcastReceiver {

    private static final String CHANNEL_ID = "christmas_gift";
    private static final int NOTIFICATION_ID = 251209;

    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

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
                ChristmasAlarmScheduler.scheduleForNextYear(context);
                return;
            }

            Intent openIntent = new Intent(context, MainActivity.class);
            openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent contentIntent = PendingIntent.getActivity(
                context,
                NOTIFICATION_ID,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );

            NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_qs_tile_cards)
                .setContentTitle("Joyeux Noël Papa")
                .setContentText("Un petit mot de Louis vous attend dans Mes Cartes.")
                .setStyle(new NotificationCompat.BigTextStyle().bigText(
                    "Un petit mot de Louis vous attend dans Mes Cartes. Appuyez ici pour l'ouvrir."
                ))
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setAutoCancel(true)
                .setContentIntent(contentIntent);

            nm.notify(NOTIFICATION_ID, builder.build());
        } finally {
            ChristmasAlarmScheduler.scheduleForNextYear(context);
        }
    }
}
`,
    'utf8'
  );

  fs.writeFileSync(
    path.join(javaDir, 'ChristmasBootReceiver.java'),
    `package com.famille.mescartes;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class ChristmasBootReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
            || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            ChristmasAlarmScheduler.scheduleIfNeeded(context);
        }
    }
}
`,
    'utf8'
  );

  // MainActivity enregistre WidgetBridgePlugin, ApkUpdaterPlugin et WalletLauncherPlugin
  fs.writeFileSync(
    path.join(javaDir, 'MainActivity.java'),
    `package com.famille.mescartes;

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
`,
    'utf8'
  );

  console.log('Widgets Android Motorola (Acces Rapide + Carte Favorite Directe) et WidgetBridgePlugin generes.');
}

function patchGradleMinSdkIfNeeded() {
  const variablesGradlePath = path.join(ROOT_DIR, 'android', 'variables.gradle');
  if (!fs.existsSync(variablesGradlePath)) return;

  let content = fs.readFileSync(variablesGradlePath, 'utf8');
  content = content.replace(/minSdkVersion\s*=\s*\d+/, 'minSdkVersion = 24');
  fs.writeFileSync(variablesGradlePath, content, 'utf8');
  console.log('android/variables.gradle configure (minSdkVersion = 24).');
}

function syncVersionManifest() {
  const pkgPath = path.join(ROOT_DIR, 'package.json');
  const typesPath = path.join(ROOT_DIR, 'src', 'types', 'index.ts');
  const versionJsonPath = path.join(ROOT_DIR, 'version.json');
  if (!fs.existsSync(pkgPath) || !fs.existsSync(typesPath)) return;

  const pkgVersion = JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version || '1.0.0';
  const typesContent = fs.readFileSync(typesPath, 'utf8');
  const nativeMatch = typesContent.match(/NATIVE_SHELL_VERSION\s*=\s*(\d+)/);
  const repoMatch = typesContent.match(/GITHUB_REPO\s*=\s*['"]([^'"]+)['"]/);
  const nativeVersion = nativeMatch ? Number.parseInt(nativeMatch[1], 10) : 1;
  const repo = repoMatch ? repoMatch[1] : 'louismrtg/appcartes-';

  let existingNotes =
    'Nouvelle mise à jour disponible avec améliorations et correctifs.';
  if (fs.existsSync(versionJsonPath)) {
    try {
      const existing = JSON.parse(fs.readFileSync(versionJsonPath, 'utf8'));
      if (existing.notes) existingNotes = existing.notes;
    } catch {
      // Ignorer
    }
  }

  const tagName = `v${pkgVersion}`;
  const manifestData = {
    version: pkgVersion,
    tagName,
    nativeVersion,
    notes: existingNotes,
    apkUrl: `https://github.com/${repo}/releases/download/${tagName}/app-release.apk`,
    otaBundleUrl: `https://github.com/${repo}/releases/download/${tagName}/web-bundle.zip`,
    releaseUrl: `https://github.com/${repo}/releases/tag/${tagName}`,
  };

  fs.writeFileSync(versionJsonPath, `${JSON.stringify(manifestData, null, 2)}\n`, 'utf8');
  console.log(`version.json synchronise (version=${pkgVersion}, nativeVersion=${nativeVersion}).`);
}

syncVersionManifest();
patchAppBuildGradle();
patchManifest();
patchStringsXml();
writeAdaptiveIconFiles();
writeWidgetAndBridgeFiles();
patchGradleMinSdkIfNeeded();
console.log('Configuration Android terminee avec succes.');
