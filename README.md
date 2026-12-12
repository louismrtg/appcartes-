# Mes Cartes

<p align="left">
  <img src="public/icon.svg" alt="Mes Cartes" width="72" />
</p>

Portefeuille Android de cartes de fidélité 100 % hors-ligne : sans compte, sans publicité et sans suivi. Toutes les cartes restent stockées localement sur votre téléphone.

## Téléchargement (Android)

Version actuelle : **`v2.7.3`** (Android 7.0+, cible Android 16 / API 36)

- **[Télécharger la dernière version (`app-release.apk`)](https://github.com/louismrtg/appcartes-/releases/latest/download/app-release.apk)**
- **[Voir la dernière release (`APK` & `AAB`)](https://github.com/louismrtg/appcartes-/releases/latest)**

Installation sur Android :

1. Téléchargez **`app-release.apk`** depuis le lien ci-dessus.
2. Ouvrez le fichier téléchargé et autorisez l'installation depuis votre navigateur si Android le demande.
3. Lancez **Mes Cartes**.

Les correctifs et évolutions de l'interface se mettent à jour automatiquement au lancement lorsque le téléphone est connecté. Les mises à jour natives sont publiées sur [GitHub Releases](https://github.com/louismrtg/appcartes-/releases).

## En bref

- **Ajout et scan rapides :** appareil photo, image depuis la galerie ou saisie manuelle (EAN-13, EAN-8, Code 128, Code 39, QR Code, DataMatrix, ITF, UPC-A).
- **Passage en caisse :** luminosité automatique à 100 % puis restaurée à la fermeture, maintien de l'écran allumé et mode paysage optionnel.
- **Widgets écran d'accueil :** 4 widgets Android natifs adaptatifs clair/sombre (accès rapide, carte favorite directe avec code-barres, mini et liste).
- **Organisation et sécurité :** dossiers personnalisés, verrouillage par biométrie ou code PIN.
- **Sauvegarde :** export et réimport complet des cartes au format `.json`.
- **Vie privée :** aucune donnée envoyée sur un serveur tiers — voir [PRIVACY.md](./PRIVACY.md).

## Compilation locale

```bash
npm install
npm run dev
```

Synchronisation Web + Android :

```bash
npm run cap:sync
```

Le workflow [`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml) compile automatiquement l'application web, `app-release.apk` (`assembleRelease`) et `app-release.aab` (`bundleRelease`) à chaque push sur `main`.

---

Louis Martignon — [@louismrtg](https://github.com/louismrtg) · [lm.fr.eu.org](https://lm.fr.eu.org)
