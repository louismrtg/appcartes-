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
                <data android:scheme="mescartes" android:host="christmas" />
            </intent-filter>`;

    manifest = manifest.replace('</activity>', `${deepLinkFilter}\n        </activity>`);
  } else if (!manifest.includes('android:host="christmas"')) {
    manifest = manifest.replace(
      '<data android:scheme="mescartes" android:host="card" />',
      '<data android:scheme="mescartes" android:host="card" />\n                <data android:scheme="mescartes" android:host="christmas" />'
    );
  }

  // Nettoyer d'eventuels anciens receivers de widgets avant re-injection propre (4 widgets)
  manifest = manifest.replace(
    /\s*<receiver[\s\S]*?(?:MesCartesQuickWidgetProvider|MesCartesBarcodeWidgetProvider|MesCartesMiniWidgetProvider|MesCartesListWidgetProvider)[\s\S]*?<\/receiver>/g,
    ''
  );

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
                <action android:name="com.famille.mescartes.ACTION_NEXT_BARCODE_CARD" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/mes_cartes_barcode_widget_info" />
        </receiver>

        <receiver
            android:name=".MesCartesMiniWidgetProvider"
            android:exported="true"
            android:label="@string/widget_mini_name">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/mes_cartes_mini_widget_info" />
        </receiver>

        <receiver
            android:name=".MesCartesListWidgetProvider"
            android:exported="true"
            android:label="@string/widget_list_name">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/mes_cartes_list_widget_info" />
        </receiver>`;

  manifest = manifest.replace('</application>', `${receiversBlock}\n    </application>`);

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
  console.log('AndroidManifest.xml mis a jour avec permissions, MLKit, deep-link et 4 Widgets.');
}

function patchStringsXml() {
  const stringsPath = path.join(ANDROID_MAIN, 'res', 'values', 'strings.xml');
  if (!fs.existsSync(stringsPath)) return;

  let stringsXml = fs.readFileSync(stringsPath, 'utf8');
  stringsXml = stringsXml.replace(
    /\s*<string name="widget_(?:name|description|quick_name|quick_description|barcode_name|barcode_description|mini_name|mini_description|list_name|list_description)">[\s\S]*?<\/string>/g,
    ''
  );

  stringsXml = stringsXml.replace(
    '</resources>',
    `    <string name="widget_quick_name">Porte-Cartes Rapide</string>
    <string name="widget_quick_description">3 cartes favorites en acces direct avec leurs couleurs.</string>
    <string name="widget_barcode_name">Carte Caisse Directe</string>
    <string name="widget_barcode_description">Code-barres grand format aux couleurs de la carte.</string>
    <string name="widget_mini_name">Mini Carte Express</string>
    <string name="widget_mini_description">Tuile compacte 2x2 pour ouvrir votre carte principale.</string>
    <string name="widget_list_name">Liste Express</string>
    <string name="widget_list_description">Liste epuree de vos 4 cartes les plus utilisees.</string>
</resources>`
  );
  fs.writeFileSync(stringsPath, stringsXml, 'utf8');
  console.log('res/values/strings.xml mis a jour (4 widgets).');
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
  const valuesDir = path.join(ANDROID_MAIN, 'res', 'values');
  const valuesNightDir = path.join(ANDROID_MAIN, 'res', 'values-night');
  const javaDir = path.join(ANDROID_MAIN, 'java', 'com', 'famille', 'mescartes');

  ensureDir(drawableDir);
  ensureDir(layoutDir);
  ensureDir(xmlDir);
  ensureDir(valuesDir);
  ensureDir(valuesNightDir);
  ensureDir(javaDir);

  // Nettoyage des anciens fichiers v1/v2 obsoletes
  removeIfExists(path.join(javaDir, 'MesCartesWidgetProvider.java'));
  removeIfExists(path.join(layoutDir, 'widget_mes_cartes.xml'));
  removeIfExists(path.join(xmlDir, 'mes_cartes_widget_info.xml'));
  removeIfExists(path.join(drawableDir, 'widget_bg.xml'));
  removeIfExists(path.join(drawableDir, 'widget_pill_btn.xml'));
  removeIfExists(path.join(drawableDir, 'widget_card_pill.xml'));

  // Couleurs adaptatives Clair / Sombre (alignees sur #F3F1EC / #111113)
  fs.writeFileSync(
    path.join(valuesDir, 'colors.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="widget_surface">#F3F1EC</color>
    <color name="widget_surface_stroke">#DDD7CC</color>
    <color name="widget_item_bg">#FFFFFF</color>
    <color name="widget_item_stroke">#E7E2D8</color>
    <color name="widget_chip_bg">#E6E1D6</color>
    <color name="widget_text_primary">#111113</color>
    <color name="widget_text_secondary">#64748B</color>
</resources>
`,
    'utf8'
  );

  fs.writeFileSync(
    path.join(valuesNightDir, 'colors.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="widget_surface">#16171B</color>
    <color name="widget_surface_stroke">#282A33</color>
    <color name="widget_item_bg">#202229</color>
    <color name="widget_item_stroke">#2D303B</color>
    <color name="widget_chip_bg">#262933</color>
    <color name="widget_text_primary">#F4F4F6</color>
    <color name="widget_text_secondary">#9CA3AF</color>
</resources>
`,
    'utf8'
  );

  // Drawables Material You adaptatifs
  fs.writeFileSync(
    path.join(drawableDir, 'widget_surface_bg.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="@color/widget_surface" />
    <corners android:radius="26dp" />
    <stroke android:width="1dp" android:color="@color/widget_surface_stroke" />
</shape>
`,
    'utf8'
  );

  fs.writeFileSync(
    path.join(drawableDir, 'widget_chip_bg.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="@color/widget_chip_bg" />
    <corners android:radius="50dp" />
</shape>
`,
    'utf8'
  );

  fs.writeFileSync(
    path.join(drawableDir, 'widget_list_row_bg.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="@color/widget_item_bg" />
    <corners android:radius="16dp" />
    <stroke android:width="1dp" android:color="@color/widget_item_stroke" />
</shape>
`,
    'utf8'
  );

  fs.writeFileSync(
    path.join(drawableDir, 'widget_white_box.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#FFFFFF" />
    <corners android:radius="18dp" />
</shape>
`,
    'utf8'
  );

  fs.writeFileSync(
    path.join(drawableDir, 'widget_fallback_card_bg.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <gradient
        android:angle="315"
        android:startColor="#1E293B"
        android:endColor="#0F172A"
        android:type="linear" />
    <corners android:radius="26dp" />
</shape>
`,
    'utf8'
  );

  // Provider Info XMLs (avec previewLayout Android 12+)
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
    android:previewLayout="@layout/widget_quick_cards"
    android:resizeMode="horizontal|vertical"
    android:widgetCategory="home_screen"
    android:description="@string/widget_quick_description" />
`,
    'utf8'
  );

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
    android:previewLayout="@layout/widget_barcode_direct"
    android:resizeMode="horizontal|vertical"
    android:widgetCategory="home_screen"
    android:description="@string/widget_barcode_description" />
`,
    'utf8'
  );

  fs.writeFileSync(
    path.join(xmlDir, 'mes_cartes_mini_widget_info.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="110dp"
    android:minHeight="110dp"
    android:targetCellWidth="2"
    android:targetCellHeight="2"
    android:updatePeriodMillis="1800000"
    android:initialLayout="@layout/widget_mini_card"
    android:previewLayout="@layout/widget_mini_card"
    android:resizeMode="horizontal|vertical"
    android:widgetCategory="home_screen"
    android:description="@string/widget_mini_description" />
`,
    'utf8'
  );

  fs.writeFileSync(
    path.join(xmlDir, 'mes_cartes_list_widget_info.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="210dp"
    android:minHeight="180dp"
    android:targetCellWidth="4"
    android:targetCellHeight="3"
    android:updatePeriodMillis="1800000"
    android:initialLayout="@layout/widget_list_cards"
    android:previewLayout="@layout/widget_list_cards"
    android:resizeMode="horizontal|vertical"
    android:widgetCategory="home_screen"
    android:description="@string/widget_list_description" />
`,
    'utf8'
  );

  // Layout Widget 1 : Porte-Cartes Rapide (4x2 adaptatif)
  fs.writeFileSync(
    path.join(layoutDir, 'widget_quick_cards.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/quick_widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/widget_surface_bg"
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
            android:textColor="@color/widget_text_primary"
            android:textSize="14sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/quick_open_wallet"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:background="@drawable/widget_chip_bg"
            android:paddingLeft="11dp"
            android:paddingRight="11dp"
            android:paddingTop="4dp"
            android:paddingBottom="4dp"
            android:text="Ouvrir"
            android:textColor="@color/widget_text_primary"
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
                android:background="@drawable/widget_fallback_card_bg"
                android:contentDescription="Carte 1"
                android:scaleType="centerCrop" />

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
                    android:text="E.Leclerc"
                    android:textColor="#FFFFFF"
                    android:textSize="13sp"
                    android:textStyle="bold" />

                <TextView
                    android:id="@+id/quick_slot_1_sub"
                    android:layout_width="match_parent"
                    android:layout_height="wrap_content"
                    android:ellipsize="end"
                    android:maxLines="1"
                    android:text="Fidelite"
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
                android:background="@drawable/widget_fallback_card_bg"
                android:contentDescription="Carte 2"
                android:scaleType="centerCrop" />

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
                    android:text="Carrefour"
                    android:textColor="#FFFFFF"
                    android:textSize="13sp"
                    android:textStyle="bold" />

                <TextView
                    android:id="@+id/quick_slot_2_sub"
                    android:layout_width="match_parent"
                    android:layout_height="wrap_content"
                    android:ellipsize="end"
                    android:maxLines="1"
                    android:text="Fidelite"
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
                android:background="@drawable/widget_fallback_card_bg"
                android:contentDescription="Carte 3"
                android:scaleType="centerCrop" />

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
                    android:text="Decathlon"
                    android:textColor="#FFFFFF"
                    android:textSize="13sp"
                    android:textStyle="bold" />

                <TextView
                    android:id="@+id/quick_slot_3_sub"
                    android:layout_width="match_parent"
                    android:layout_height="wrap_content"
                    android:ellipsize="end"
                    android:maxLines="1"
                    android:text="Fidelite"
                    android:textColor="#D9FFFFFF"
                    android:textSize="10sp" />
            </LinearLayout>
        </FrameLayout>
    </LinearLayout>
</LinearLayout>
`,
    'utf8'
  );

  // Layout Widget 2 : Carte Caisse Directe (4x2 plein fond couleur carte + bouton bascule)
  fs.writeFileSync(
    path.join(layoutDir, 'widget_barcode_direct.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/barcode_widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent">

    <ImageView
        android:id="@+id/barcode_widget_bg"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:background="@drawable/widget_fallback_card_bg"
        android:contentDescription="Fond carte"
        android:scaleType="fitXY" />

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:orientation="vertical"
        android:padding="12dp">

        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:gravity="center_vertical"
            android:orientation="horizontal"
            android:paddingBottom="8dp">

            <ImageView
                android:id="@+id/barcode_widget_badge"
                android:layout_width="28dp"
                android:layout_height="28dp"
                android:layout_marginEnd="10dp"
                android:contentDescription="Monogramme" />

            <LinearLayout
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_weight="1"
                android:orientation="vertical">

                <TextView
                    android:id="@+id/barcode_widget_title"
                    android:layout_width="match_parent"
                    android:layout_height="wrap_content"
                    android:ellipsize="end"
                    android:maxLines="1"
                    android:text="Carte Principale"
                    android:textColor="#FFFFFF"
                    android:textSize="14sp"
                    android:textStyle="bold" />

                <TextView
                    android:id="@+id/barcode_widget_brand"
                    android:layout_width="match_parent"
                    android:layout_height="wrap_content"
                    android:ellipsize="end"
                    android:maxLines="1"
                    android:text="Mes Cartes"
                    android:textColor="#D9FFFFFF"
                    android:textSize="11sp" />
            </LinearLayout>

            <TextView
                android:id="@+id/barcode_widget_next"
                android:layout_width="32dp"
                android:layout_height="28dp"
                android:background="@drawable/widget_white_box"
                android:gravity="center"
                android:text="›"
                android:textColor="#111113"
                android:textSize="16sp"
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
                android:layout_marginTop="4dp"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="Appuyez pour ouvrir"
                android:textColor="#111113"
                android:textSize="12sp"
                android:textStyle="bold"
                android:typeface="monospace" />
        </LinearLayout>
    </LinearLayout>
</FrameLayout>
`,
    'utf8'
  );

  // Layout Widget 3 : Mini Carte Express (2x2 compact)
  fs.writeFileSync(
    path.join(layoutDir, 'widget_mini_card.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/mini_widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent">

    <ImageView
        android:id="@+id/mini_widget_bg"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:background="@drawable/widget_fallback_card_bg"
        android:contentDescription="Mini carte"
        android:scaleType="centerCrop" />

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:gravity="bottom|start"
        android:orientation="vertical"
        android:padding="14dp">

        <TextView
            android:id="@+id/mini_widget_title"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:ellipsize="end"
            android:maxLines="2"
            android:text="Ma Carte"
            android:textColor="#FFFFFF"
            android:textSize="15sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/mini_widget_sub"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="2dp"
            android:ellipsize="end"
            android:maxLines="1"
            android:text="Acces caisse"
            android:textColor="#D9FFFFFF"
            android:textSize="11sp" />
    </LinearLayout>
</FrameLayout>
`,
    'utf8'
  );

  // Layout Widget 4 : Liste Express (4x3 adaptatif, 4 cartes)
  fs.writeFileSync(
    path.join(layoutDir, 'widget_list_cards.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/list_widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/widget_surface_bg"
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
            android:textColor="@color/widget_text_primary"
            android:textSize="14sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/list_open_wallet"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:background="@drawable/widget_chip_bg"
            android:paddingLeft="11dp"
            android:paddingRight="11dp"
            android:paddingTop="4dp"
            android:paddingBottom="4dp"
            android:text="Tout voir"
            android:textColor="@color/widget_text_primary"
            android:textSize="11sp"
            android:textStyle="bold" />
    </LinearLayout>

    <LinearLayout
        android:id="@+id/list_row_1"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_marginBottom="6dp"
        android:layout_weight="1"
        android:background="@drawable/widget_list_row_bg"
        android:gravity="center_vertical"
        android:orientation="horizontal"
        android:paddingLeft="10dp"
        android:paddingRight="12dp">

        <ImageView
            android:id="@+id/list_row_1_badge"
            android:layout_width="30dp"
            android:layout_height="30dp"
            android:layout_marginEnd="10dp"
            android:contentDescription="Logo 1" />

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:orientation="vertical">

            <TextView
                android:id="@+id/list_row_1_title"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="E.Leclerc"
                android:textColor="@color/widget_text_primary"
                android:textSize="13sp"
                android:textStyle="bold" />

            <TextView
                android:id="@+id/list_row_1_sub"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="Supermarchés"
                android:textColor="@color/widget_text_secondary"
                android:textSize="11sp" />
        </LinearLayout>

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="›"
            android:textColor="@color/widget_text_secondary"
            android:textSize="16sp"
            android:textStyle="bold" />
    </LinearLayout>

    <LinearLayout
        android:id="@+id/list_row_2"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_marginBottom="6dp"
        android:layout_weight="1"
        android:background="@drawable/widget_list_row_bg"
        android:gravity="center_vertical"
        android:orientation="horizontal"
        android:paddingLeft="10dp"
        android:paddingRight="12dp">

        <ImageView
            android:id="@+id/list_row_2_badge"
            android:layout_width="30dp"
            android:layout_height="30dp"
            android:layout_marginEnd="10dp"
            android:contentDescription="Logo 2" />

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:orientation="vertical">

            <TextView
                android:id="@+id/list_row_2_title"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="Carrefour"
                android:textColor="@color/widget_text_primary"
                android:textSize="13sp"
                android:textStyle="bold" />

            <TextView
                android:id="@+id/list_row_2_sub"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="Supermarchés"
                android:textColor="@color/widget_text_secondary"
                android:textSize="11sp" />
        </LinearLayout>

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="›"
            android:textColor="@color/widget_text_secondary"
            android:textSize="16sp"
            android:textStyle="bold" />
    </LinearLayout>

    <LinearLayout
        android:id="@+id/list_row_3"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_marginBottom="6dp"
        android:layout_weight="1"
        android:background="@drawable/widget_list_row_bg"
        android:gravity="center_vertical"
        android:orientation="horizontal"
        android:paddingLeft="10dp"
        android:paddingRight="12dp">

        <ImageView
            android:id="@+id/list_row_3_badge"
            android:layout_width="30dp"
            android:layout_height="30dp"
            android:layout_marginEnd="10dp"
            android:contentDescription="Logo 3" />

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:orientation="vertical">

            <TextView
                android:id="@+id/list_row_3_title"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="Decathlon"
                android:textColor="@color/widget_text_primary"
                android:textSize="13sp"
                android:textStyle="bold" />

            <TextView
                android:id="@+id/list_row_3_sub"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="Sport"
                android:textColor="@color/widget_text_secondary"
                android:textSize="11sp" />
        </LinearLayout>

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="›"
            android:textColor="@color/widget_text_secondary"
            android:textSize="16sp"
            android:textStyle="bold" />
    </LinearLayout>

    <LinearLayout
        android:id="@+id/list_row_4"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:background="@drawable/widget_list_row_bg"
        android:gravity="center_vertical"
        android:orientation="horizontal"
        android:paddingLeft="10dp"
        android:paddingRight="12dp">

        <ImageView
            android:id="@+id/list_row_4_badge"
            android:layout_width="30dp"
            android:layout_height="30dp"
            android:layout_marginEnd="10dp"
            android:contentDescription="Logo 4" />

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:orientation="vertical">

            <TextView
                android:id="@+id/list_row_4_title"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="Leroy Merlin"
                android:textColor="@color/widget_text_primary"
                android:textSize="13sp"
                android:textStyle="bold" />

            <TextView
                android:id="@+id/list_row_4_sub"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="Bricolage"
                android:textColor="@color/widget_text_secondary"
                android:textSize="11sp" />
        </LinearLayout>

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="›"
            android:textColor="@color/widget_text_secondary"
            android:textSize="16sp"
            android:textStyle="bold" />
    </LinearLayout>
</LinearLayout>
`,
    'utf8'
  );

  // Helper Java partage : rendu haute definition des cartes, monogrammes et codes
  fs.writeFileSync(
    path.join(javaDir, 'WidgetCardArt.java'),
    `package com.famille.mescartes;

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
        String cleaned = name.trim().replaceAll("[^\\\\p{L}\\\\p{N}]+", " ").trim();
        if (cleaned.isEmpty()) return "MC";
        String[] parts = cleaned.split("\\\\s+");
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
        if (trimmed.length() == 13 && trimmed.matches("\\\\d+")) {
            return trimmed.substring(0, 1) + " " + trimmed.substring(1, 7) + " " + trimmed.substring(7);
        }
        if (trimmed.length() >= 8 && trimmed.matches("\\\\d+")) {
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
`,
    'utf8'
  );

  // Widget 1 Provider : Porte-Cartes Rapide (4x2)
  fs.writeFileSync(
    path.join(javaDir, 'MesCartesQuickWidgetProvider.java'),
    `package com.famille.mescartes;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

public class MesCartesQuickWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    public static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_quick_cards);

        Intent openAppIntent = WidgetCardArt.buildOpenAppIntent(context);
        views.setOnClickPendingIntent(
            R.id.quick_open_wallet,
            WidgetCardArt.activityPendingIntent(context, 1000 + appWidgetId, openAppIntent)
        );

        JSONArray cards = WidgetCardArt.loadCards(context);
        int[] slotIds = { R.id.quick_slot_1, R.id.quick_slot_2, R.id.quick_slot_3 };
        int[] bgIds = { R.id.quick_slot_1_bg, R.id.quick_slot_2_bg, R.id.quick_slot_3_bg };
        int[] titleIds = { R.id.quick_slot_1_title, R.id.quick_slot_2_title, R.id.quick_slot_3_title };
        int[] subIds = { R.id.quick_slot_1_sub, R.id.quick_slot_2_sub, R.id.quick_slot_3_sub };

        for (int i = 0; i < 3; i++) {
            JSONObject card = cards.optJSONObject(i);
            if (card != null) {
                String cardId = card.optString("id", "");
                String brandName = card.optString("brandName", "Carte");
                String customName = card.optString("customName", brandName);
                String primaryHex = card.optString("primaryColor", "#1E293B");
                String secondaryHex = card.optString("secondaryColor", "");

                views.setViewVisibility(slotIds[i], View.VISIBLE);
                views.setTextViewText(titleIds[i], customName);
                views.setTextViewText(subIds[i], brandName);
                views.setImageViewBitmap(
                    bgIds[i],
                    WidgetCardArt.drawCardTile(primaryHex, secondaryHex, brandName, 260, 290, 38f, false)
                );

                Intent cardIntent = WidgetCardArt.buildCardIntent(context, cardId);
                views.setOnClickPendingIntent(
                    slotIds[i],
                    WidgetCardArt.activityPendingIntent(context, 2000 + (appWidgetId * 10) + i, cardIntent)
                );
            } else if (cards.length() == 0 && i == 0) {
                views.setViewVisibility(slotIds[i], View.VISIBLE);
                views.setTextViewText(titleIds[i], "Ajouter une carte");
                views.setTextViewText(subIds[i], "Ouvrir Mes Cartes");
                views.setImageViewBitmap(
                    bgIds[i],
                    WidgetCardArt.drawCardTile("#1E293B", "#0F172A", "Mes Cartes", 260, 290, 38f, false)
                );
                views.setOnClickPendingIntent(
                    slotIds[i],
                    WidgetCardArt.activityPendingIntent(context, 3000 + appWidgetId, openAppIntent)
                );
            } else {
                views.setViewVisibility(slotIds[i], View.GONE);
            }
        }

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }
}
`,
    'utf8'
  );

  // Widget 2 Provider : Carte Caisse Directe (4x2 aux couleurs de l'enseigne + bouton suivant)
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
`,
    'utf8'
  );

  // Widget 3 Provider : Mini Carte Express (2x2)
  fs.writeFileSync(
    path.join(javaDir, 'MesCartesMiniWidgetProvider.java'),
    `package com.famille.mescartes;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

public class MesCartesMiniWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    public static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_mini_card);
        JSONArray cards = WidgetCardArt.loadCards(context);
        JSONObject main = WidgetCardArt.pickMainCard(cards, 0);

        if (main != null) {
            String cardId = main.optString("id", "");
            String brandName = main.optString("brandName", "Mes Cartes");
            String customName = main.optString("customName", brandName);
            String primaryHex = main.optString("primaryColor", "#1E293B");
            String secondaryHex = main.optString("secondaryColor", "");

            views.setImageViewBitmap(
                R.id.mini_widget_bg,
                WidgetCardArt.drawCardTile(primaryHex, secondaryHex, brandName, 360, 360, 52f, true)
            );
            views.setTextViewText(R.id.mini_widget_title, customName);
            views.setTextViewText(R.id.mini_widget_sub, brandName);
            views.setOnClickPendingIntent(
                R.id.mini_widget_root,
                WidgetCardArt.activityPendingIntent(
                    context,
                    7000 + appWidgetId,
                    WidgetCardArt.buildCardIntent(context, cardId)
                )
            );
        } else {
            views.setImageViewBitmap(
                R.id.mini_widget_bg,
                WidgetCardArt.drawCardTile("#1E293B", "#0F172A", "Mes Cartes", 360, 360, 52f, true)
            );
            views.setTextViewText(R.id.mini_widget_title, "Mes Cartes");
            views.setTextViewText(R.id.mini_widget_sub, "Appuyer pour ouvrir");
            views.setOnClickPendingIntent(
                R.id.mini_widget_root,
                WidgetCardArt.activityPendingIntent(
                    context,
                    7500 + appWidgetId,
                    WidgetCardArt.buildOpenAppIntent(context)
                )
            );
        }

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }
}
`,
    'utf8'
  );

  // Widget 4 Provider : Liste Express (4x3 adaptatif, 4 cartes)
  fs.writeFileSync(
    path.join(javaDir, 'MesCartesListWidgetProvider.java'),
    `package com.famille.mescartes;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

public class MesCartesListWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    public static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_list_cards);
        Intent openAppIntent = WidgetCardArt.buildOpenAppIntent(context);
        views.setOnClickPendingIntent(
            R.id.list_open_wallet,
            WidgetCardArt.activityPendingIntent(context, 8000 + appWidgetId, openAppIntent)
        );

        JSONArray cards = WidgetCardArt.loadCards(context);
        int[] rowIds = { R.id.list_row_1, R.id.list_row_2, R.id.list_row_3, R.id.list_row_4 };
        int[] badgeIds = { R.id.list_row_1_badge, R.id.list_row_2_badge, R.id.list_row_3_badge, R.id.list_row_4_badge };
        int[] titleIds = { R.id.list_row_1_title, R.id.list_row_2_title, R.id.list_row_3_title, R.id.list_row_4_title };
        int[] subIds = { R.id.list_row_1_sub, R.id.list_row_2_sub, R.id.list_row_3_sub, R.id.list_row_4_sub };

        for (int i = 0; i < 4; i++) {
            JSONObject card = cards.optJSONObject(i);
            if (card != null) {
                String cardId = card.optString("id", "");
                String brandName = card.optString("brandName", "Carte");
                String customName = card.optString("customName", brandName);
                String primaryHex = card.optString("primaryColor", "#1E293B");
                String secondaryHex = card.optString("secondaryColor", "");

                views.setViewVisibility(rowIds[i], View.VISIBLE);
                views.setImageViewBitmap(
                    badgeIds[i],
                    WidgetCardArt.drawMonogramBadge(primaryHex, secondaryHex, brandName, false)
                );
                views.setTextViewText(titleIds[i], customName);
                views.setTextViewText(subIds[i], brandName);
                views.setOnClickPendingIntent(
                    rowIds[i],
                    WidgetCardArt.activityPendingIntent(
                        context,
                        8100 + (appWidgetId * 10) + i,
                        WidgetCardArt.buildCardIntent(context, cardId)
                    )
                );
            } else if (cards.length() == 0 && i == 0) {
                views.setViewVisibility(rowIds[i], View.VISIBLE);
                views.setImageViewBitmap(
                    badgeIds[i],
                    WidgetCardArt.drawMonogramBadge("#1E293B", "#0F172A", "MC", false)
                );
                views.setTextViewText(titleIds[i], "Ajouter une carte");
                views.setTextViewText(subIds[i], "Touchez pour ouvrir le portefeuille");
                views.setOnClickPendingIntent(
                    rowIds[i],
                    WidgetCardArt.activityPendingIntent(context, 8500 + appWidgetId, openAppIntent)
                );
            } else {
                views.setViewVisibility(rowIds[i], View.GONE);
            }
        }

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }
}
`,
    'utf8'
  );

  // Plugin Capacitor natif : rafraichit les 4 widgets et permet de tester la notification de Noel
  fs.writeFileSync(
    path.join(javaDir, 'WidgetBridgePlugin.java'),
    `package com.famille.mescartes;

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
