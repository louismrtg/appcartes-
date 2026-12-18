import React, { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  Contrast,
  Download,
  ExternalLink,
  Fingerprint,
  KeyRound,
  LayoutGrid,
  Loader2,
  Lock,
  MapPin,
  Moon,
  Palette,
  RefreshCw,
  RotateCw,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Star,
  Sun,
  Trash2,
  Type,
  Upload,
  User,
  Vibrate,
  X,
  Zap,
} from 'lucide-react';
import {
  APP_VERSION,
  AppSettings,
  CardLayoutMode,
  CheckoutOrientation,
  GITHUB_REPO,
  HapticIntensity,
  LockScope,
  LoyaltyCard,
  ThemePreference,
} from '../types';
import { ACCENT_LIST, getAccent } from '../utils/accentTheme';
import { BiometricService } from '../services/BiometricService';
import { HapticService } from '../services/HapticService';
import { StorageService } from '../services/StorageService';
import { LocationService } from '../services/LocationService';
import { AvailableUpdate, UpdateService } from '../services/UpdateService';
import { WebPushPermission, WebPushService } from '../services/WebPushService';
import { SecurityLockModal } from './SecurityLockModal';
import { BrandLogo } from './BrandLogo';
import { ToggleSwitch } from './ToggleSwitch';

interface SettingsModalProps {
  settings: AppSettings;
  cards: LoyaltyCard[];
  onUpdateSettings: (next: AppSettings) => Promise<void>;
  onToggleWidgetPin: (card: LoyaltyCard) => Promise<void>;
  onSetMainWidgetCard: (cardId: string) => Promise<void>;
  onUpdateFound?: (update: AvailableUpdate) => void;
  onDataImported: () => Promise<void>;
  onClose: () => void;
}

const IconBadge: React.FC<{ bg: string; children: React.ReactNode }> = ({ bg, children }) => (
  <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${bg}`}>
    {children}
  </span>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  cards,
  onUpdateSettings,
  onToggleWidgetPin,
  onSetMainWidgetCard,
  onUpdateFound,
  onDataImported,
  onClose,
}) => {
  const [biometryInfo, setBiometryInfo] = useState('Vérification...');
  const [biometryAvailable, setBiometryAvailable] = useState(false);
  const [locationPerm, setLocationPerm] = useState<'granted' | 'prompt' | 'denied'>('prompt');
  const [showPinSetup, setShowPinSetup] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [locationsPanelOpen, setLocationsPanelOpen] = useState(false);
  const [confirmPurgeLocations, setConfirmPurgeLocations] = useState(false);
  const [autoBackupInfo, setAutoBackupInfo] = useState<{
    updatedAt: number;
    cardsCount: number;
  } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<{
    message: string;
    downloadUrl?: string;
  } | null>(null);
  const [pushPerm, setPushPerm] = useState<WebPushPermission>(() =>
    WebPushService.getPermissionState()
  );
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    setUpdateStatus(null);
    try {
      const result = await UpdateService.checkForUpdate();
      if (result.status === 'available') {
        if (onUpdateFound) {
          onUpdateFound(result.update);
          return;
        }
        setUpdateStatus({
          message: `Nouvelle mise à jour v${result.update.version} disponible.`,
          downloadUrl: result.update.apkUrl,
        });
        return;
      }
      if (result.status === 'up-to-date') {
        setUpdateStatus({
          message: `Vous utilisez déjà la dernière version (v${APP_VERSION}).`,
        });
        return;
      }
      if (result.status === 'offline') {
        setUpdateStatus({
          message: 'Aucune connexion internet détectée.',
        });
        return;
      }
      setUpdateStatus({
        message: 'Vérification directe indisponible. Ouvrez GitHub Releases ci-dessous.',
        downloadUrl: `https://github.com/${GITHUB_REPO}/releases`,
      });
    } finally {
      setCheckingUpdate(false);
    }
  };

  useEffect(() => {
    BiometricService.checkAvailability().then((info) => {
      setBiometryAvailable(info.available);
      setBiometryInfo(info.label);
    });
    StorageService.getAutoBackupInfo().then(setAutoBackupInfo);
    LocationService.checkPermissionStatus().then(setLocationPerm);
    if (!Capacitor.isNativePlatform() && WebPushService.isSupported()) {
      setPushPerm(WebPushService.getPermissionState());
      WebPushService.isSubscribed().then(setPushSubscribed);
    }
  }, []);

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3200);
  };

  const toggleSetting = async (key: keyof AppSettings, value: boolean) => {
    if (key === 'lockOnStartup' && value && !settings.pinHash && !biometryAvailable) {
      setShowPinSetup(true);
      return;
    }
    await onUpdateSettings({ ...settings, [key]: value });
  };

  const handleExport = async () => {
    try {
      const res = await StorageService.exportBackup();
      showToast(
        res.shared
          ? 'Sauvegarde prête à être partagée.'
          : `Sauvegarde téléchargée (${res.fileName}).`
      );
    } catch {
      showToast('Erreur lors de l’export de la sauvegarde.');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = await StorageService.importBackup(text);
      await onDataImported();
      StorageService.getAutoBackupInfo().then(setAutoBackupInfo);
      showToast(`${result.cardsCount} carte(s) et ${result.foldersCount} dossier(s) importés.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Fichier invalide.');
    } finally {
      e.target.value = '';
    }
  };

  const accent = getAccent(settings.accentColor);
  const pinnedCardsCount = cards.filter((c) => c.isPinnedWidget).length;
  const mainWidgetCardId =
    cards.find((c) => c.isMainWidgetCard)?.id ||
    cards.find((c) => c.isPinnedWidget)?.id ||
    cards.find((c) => c.isFavorite)?.id ||
    cards[0]?.id;

  const cardsWithLocations = cards.filter(
    (c) => Array.isArray(c.locations) && c.locations.length > 0
  );
  const totalSavedLocations = cardsWithLocations.reduce(
    (sum, c) => sum + (c.locations?.length || 0),
    0
  );

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center"
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 30, stiffness: 320 }}
        className="w-full sm:max-w-xl h-[92dvh] sm:h-auto sm:max-h-[90dvh] bg-[#F3F1EC] dark:bg-[#111113] rounded-t-[28px] sm:rounded-[28px] shadow-2xl flex flex-col overflow-hidden safe-bottom"
      >
        <div className="px-5 pt-5 pb-3.5 bg-white dark:bg-[#1B1C20] border-b border-zinc-200/70 dark:border-zinc-800/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <IconBadge bg="bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200">
              <SlidersHorizontal className="w-4 h-4" strokeWidth={2} />
            </IconBadge>
            <h2 className="text-lg font-extrabold tracking-tight text-zinc-900 dark:text-white">
              Paramètres
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-500 active:scale-95 transition-transform"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" strokeWidth={2} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-6">
          {feedback && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-sm font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={2} />
              {feedback}
            </div>
          )}

          {/* Personnalisation essentielle */}
          <section className="space-y-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 hc-muted px-1.5">
              Personnalisation
            </h3>

            <div className="rounded-[22px] surface-card hc-surface divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
              <div className="p-4 space-y-2.5">
                <label className="flex items-center gap-3 text-sm font-bold text-zinc-900 dark:text-white">
                  <IconBadge bg="bg-blue-500/12 text-blue-600 dark:text-blue-400">
                    <User className="w-4 h-4" fill="currentColor" fillOpacity={0.18} strokeWidth={2} />
                  </IconBadge>
                  Prénom à l’accueil (optionnel)
                </label>
                <input
                  type="text"
                  value={settings.userName || ''}
                  onChange={(e) => onUpdateSettings({ ...settings, userName: e.target.value })}
                  placeholder="Ex: Papa, Louis..."
                  maxLength={24}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F1EC] dark:bg-[#111113] border border-zinc-200/80 dark:border-zinc-800 text-sm font-semibold text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="p-4 space-y-3">
                <div className="flex items-center gap-3 text-sm font-bold text-zinc-900 dark:text-white">
                  <IconBadge bg="bg-rose-500/12 text-rose-600 dark:text-rose-400">
                    <Palette className="w-4 h-4" fill="currentColor" fillOpacity={0.18} strokeWidth={2} />
                  </IconBadge>
                  Couleur d’accent
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {ACCENT_LIST.map((pal) => {
                    const selected = (settings.accentColor || 'slate') === pal.id;
                    return (
                      <button
                        key={pal.id}
                        type="button"
                        onClick={() => onUpdateSettings({ ...settings, accentColor: pal.id })}
                        className={`py-2 px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-all active:scale-95 ${
                          selected
                            ? `${accent.primaryBtn} border-transparent shadow-sm`
                            : 'bg-[#F3F1EC] dark:bg-[#111113] text-zinc-700 dark:text-zinc-300 border-zinc-200/70 dark:border-zinc-800'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full shrink-0 border border-white/60"
                          style={{ backgroundColor: pal.swatch }}
                        />
                        <span>{pal.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* Apparence & Lisibilité */}
          <section className="space-y-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 hc-muted px-1.5">
              Apparence &amp; Lisibilité
            </h3>

            <div className="rounded-[22px] surface-card hc-surface divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
              <div className="p-4 space-y-3">
                <div className="flex items-center gap-3 text-sm font-bold text-zinc-900 dark:text-white">
                  <IconBadge bg="bg-zinc-500/12 text-zinc-700 dark:text-zinc-300">
                    <Moon className="w-4 h-4" fill="currentColor" fillOpacity={0.18} strokeWidth={2} />
                  </IconBadge>
                  Thème
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'light', label: 'Clair' },
                      { id: 'dark', label: 'Sombre' },
                      { id: 'auto', label: 'Système' },
                    ] as { id: ThemePreference; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, theme: item.id })}
                      className={`py-2.5 rounded-xl text-xs font-bold transition-all active:scale-95 ${
                        settings.theme === item.id
                          ? `${accent.primaryBtn} shadow-sm`
                          : 'bg-[#F3F1EC] dark:bg-[#111113] text-zinc-600 dark:text-zinc-300 border border-zinc-200/70 dark:border-zinc-800'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between p-4 gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <IconBadge bg="bg-teal-500/12 text-teal-600 dark:text-teal-400">
                    <Type className="w-4 h-4" strokeWidth={2.2} />
                  </IconBadge>
                  <div className="min-w-0">
                    <span className="block font-bold text-sm text-zinc-900 dark:text-white">
                      Texte agrandi
                    </span>
                    <span className="block text-xs text-zinc-500 dark:text-zinc-400 hc-muted">
                      Agrandit textes, boutons et numéros
                    </span>
                  </div>
                </div>
                <ToggleSwitch
                  checked={settings.largeText}
                  onChange={(v) => toggleSetting('largeText', v)}
                  accentColor={settings.accentColor}
                  label="Texte agrandi"
                />
              </div>

              <div className="flex items-center justify-between p-4 gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <IconBadge bg="bg-zinc-900/10 dark:bg-white/10 text-zinc-800 dark:text-zinc-100">
                    <Contrast className="w-4 h-4" strokeWidth={2} />
                  </IconBadge>
                  <div className="min-w-0">
                    <span className="block font-bold text-sm text-zinc-900 dark:text-white">
                      Contraste élevé
                    </span>
                    <span className="block text-xs text-zinc-500 dark:text-zinc-400 hc-muted">
                      Contours plus nets et contraste renforcé
                    </span>
                  </div>
                </div>
                <ToggleSwitch
                  checked={settings.highContrast}
                  onChange={(v) => toggleSetting('highContrast', v)}
                  accentColor={settings.accentColor}
                  label="Contraste élevé"
                />
              </div>
            </div>
          </section>

          {/* Sécurité Biométrique & PIN */}
          <section className="space-y-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 hc-muted px-1.5">
              Sécurité &amp; Biométrie
            </h3>

            <div className="rounded-[22px] surface-card hc-surface divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
              <div className="flex items-center justify-between p-4 gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <IconBadge bg="bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                    <Lock className="w-4 h-4" fill="currentColor" fillOpacity={0.18} strokeWidth={2} />
                  </IconBadge>
                  <div className="min-w-0">
                    <span className="block font-bold text-sm text-zinc-900 dark:text-white">
                      Verrouillage activé
                    </span>
                    <span className="block text-xs text-zinc-500 dark:text-zinc-400 hc-muted">
                      À l’ouverture et après 30 s en arrière-plan
                    </span>
                  </div>
                </div>
                <ToggleSwitch
                  checked={settings.lockOnStartup}
                  onChange={(v) => toggleSetting('lockOnStartup', v)}
                  accentColor={settings.accentColor}
                  label="Verrouillage activé"
                />
              </div>

              <div className="flex items-center justify-between p-4 gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <IconBadge bg="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    <Fingerprint className="w-4 h-4" strokeWidth={2} />
                  </IconBadge>
                  <div className="min-w-0">
                    <span className="block font-bold text-sm text-zinc-900 dark:text-white">
                      Biométrie Android ({biometryInfo})
                    </span>
                    <span className="block text-xs text-zinc-500 dark:text-zinc-400 hc-muted">
                      Empreinte, visage ou code du téléphone
                    </span>
                  </div>
                </div>
                <ToggleSwitch
                  checked={settings.biometricEnabled}
                  onChange={(v) => toggleSetting('biometricEnabled', v)}
                  accentColor={settings.accentColor}
                  label="Biométrie Android"
                />
              </div>

              <div className="p-4 space-y-3">
                <div className="flex items-center gap-3 text-sm font-bold text-zinc-900 dark:text-white">
                  <IconBadge bg="bg-slate-500/12 text-slate-600 dark:text-slate-300">
                    <Shield className="w-4 h-4" fill="currentColor" fillOpacity={0.18} strokeWidth={2} />
                  </IconBadge>
                  Portée du verrouillage
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'app', label: 'Toute l’application' },
                      { id: 'private_folders', label: 'Dossiers privés' },
                    ] as { id: LockScope; label: string }[]
                  ).map((scope) => (
                    <button
                      key={scope.id}
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, lockScope: scope.id })}
                      className={`py-2.5 px-2 rounded-xl text-xs font-bold transition-all active:scale-95 ${
                        settings.lockScope === scope.id
                          ? `${accent.primaryBtn} shadow-sm`
                          : 'bg-[#F3F1EC] dark:bg-[#111113] text-zinc-600 dark:text-zinc-300 border border-zinc-200/70 dark:border-zinc-800'
                      }`}
                    >
                      {scope.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 space-y-2.5">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPinSetup(true)}
                    className={`flex-1 py-3 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition-transform ${accent.primaryBtn}`}
                  >
                    <KeyRound className="w-3.5 h-3.5" strokeWidth={2} />
                    {settings.pinHash ? 'Modifier le code PIN' : 'Définir un code PIN (4 ou 6 chiffres)'}
                  </button>
                  {settings.pinHash && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          pinHash: null,
                          pinSalt: null,
                          recoveryCodeHash: null,
                          recoveryCodeSalt: null,
                        })
                      }
                      className="py-3 px-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/35 text-rose-600 dark:text-rose-400 text-xs font-bold"
                    >
                      Retirer
                    </button>
                  )}
                </div>

                {settings.pinHash && (
                  <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    {settings.recoveryCodeHash
                      ? 'Code de secours à 8 caractères configuré (anti-oubli actif).'
                      : 'Modifiez votre code PIN pour générer un code de secours à 8 caractères.'}
                  </p>
                )}
              </div>
            </div>
          </section>

          {Capacitor.isNativePlatform() && (
            <section className="space-y-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 hc-muted px-1.5">
                Widgets &amp; Accès rapide
              </h3>

            <div className="p-4 rounded-[22px] surface-card hc-surface space-y-4">
              <div className="flex items-start gap-3">
                <IconBadge bg="bg-blue-500/12 text-blue-600 dark:text-blue-400">
                  <Smartphone className="w-4 h-4" strokeWidth={2} />
                </IconBadge>
                <div className="space-y-1 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  <p>
                    Appuyez longuement sur l’écran d’accueil du téléphone, choisissez{' '}
                    <strong className="text-zinc-900 dark:text-white">Widgets</strong> puis{' '}
                    <strong className="text-zinc-900 dark:text-white">Mes Cartes</strong> (4 formats : Porte-Cartes Rapide, Carte Caisse Directe, Mini Carte 2×2 et Liste Express).
                  </p>
                  <p className="text-zinc-500 dark:text-zinc-400">
                    Astuce : vous pouvez aussi ajouter la tuile{' '}
                    <strong className="text-zinc-800 dark:text-zinc-200">Mes Cartes</strong> dans le volet rapide Wi-Fi / Bluetooth.
                  </p>
                </div>
              </div>

              {cards.length === 0 ? (
                <p className="text-xs text-zinc-400">
                  Ajoutez une carte pour la placer sur vos widgets.
                </p>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                    Cartes pour « Accès Rapide » ({Math.min(pinnedCardsCount, 3)} / 3 affichées) et étoile pour « Carte Directe » :
                  </p>
                  {cards.map((card) => {
                    const isMain = card.id === mainWidgetCardId;
                    return (
                      <div
                        key={card.id}
                        className="p-2.5 rounded-2xl bg-[#F3F1EC] dark:bg-[#111113] flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <BrandLogo brandId={card.brandId} brandName={card.brandName} domain={card.domain} size="sm" />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                              {card.customName}
                            </p>
                            <p className="text-[11px] text-zinc-500 truncate">{card.brandName}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onSetMainWidgetCard(card.id)}
                            title="Carte principale du Widget Code-barres"
                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-colors ${
                              isMain
                                ? 'bg-amber-500 text-white shadow-sm'
                                : 'bg-white dark:bg-[#1B1C20] text-zinc-500 border border-zinc-200 dark:border-zinc-800'
                            }`}
                          >
                            <Star
                              strokeWidth={2}
                              className={`w-3 h-3 ${isMain ? 'fill-white' : ''}`}
                            />
                            Directe
                          </button>

                          <button
                            type="button"
                            onClick={() => onToggleWidgetPin(card)}
                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-colors ${
                              card.isPinnedWidget
                                ? `${accent.primaryBtn} shadow-sm`
                                : 'bg-white dark:bg-[#1B1C20] text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800'
                            }`}
                          >
                            {card.isPinnedWidget && <Check className="w-3 h-3" strokeWidth={2.5} />}
                            {card.isPinnedWidget ? 'Épinglée' : 'Épingler'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
          )}

          {!Capacitor.isNativePlatform() && pushPerm !== 'unsupported' && (
            <section className="space-y-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 hc-muted px-1.5">
                Notifications
              </h3>
              <div className="p-4 rounded-[22px] surface-card hc-surface flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <IconBadge bg="bg-amber-500/15 text-amber-600 dark:text-amber-400">
                    <Bell className="w-4 h-4" strokeWidth={2} />
                  </IconBadge>
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-zinc-900 dark:text-white">
                      Notifications de l’application
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 hc-muted leading-snug">
                      {pushSubscribed
                        ? 'Activées sur cet appareil'
                        : pushPerm === 'denied'
                          ? 'Bloquées dans Chrome — réautorisez-les dans les paramètres du site'
                          : 'Recevoir les rappels et messages importants sur ce téléphone'}
                    </p>
                  </div>
                </div>
                {pushSubscribed ? (
                  <span className="px-3 py-1.5 rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-xs font-bold shrink-0">
                    Actif
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={pushBusy || pushPerm === 'denied'}
                    onClick={async () => {
                      setPushBusy(true);
                      const res = await WebPushService.subscribe();
                      setPushPerm(WebPushService.getPermissionState());
                      setPushSubscribed(res.ok || (await WebPushService.isSubscribed()));
                      setPushBusy(false);
                      showToast(
                        res.ok
                          ? 'Notifications activées sur cet appareil.'
                          : res.reason === 'denied'
                            ? 'Notifications bloquées dans les réglages du navigateur.'
                            : 'Impossible d’activer les notifications pour le moment.'
                      );
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 disabled:opacity-50 active:scale-95 transition-transform ${accent.primaryBtn}`}
                  >
                    {pushBusy ? 'Activation...' : 'Activer'}
                  </button>
                )}
              </div>
            </section>
          )}

          <section className="space-y-2">
            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              className="w-full p-4 rounded-[22px] surface-card hc-surface flex items-center justify-between gap-3 text-left active:scale-[0.99] transition-transform"
              aria-expanded={advancedOpen}
            >
              <div className="flex items-center gap-3">
                <IconBadge bg="bg-zinc-500/12 text-zinc-700 dark:text-zinc-300">
                  <SlidersHorizontal className="w-4 h-4" strokeWidth={2} />
                </IconBadge>
                <div>
                  <span className="block font-bold text-sm text-zinc-900 dark:text-white">
                    Réglages avancés
                  </span>
                  <span className="block text-xs text-zinc-500 dark:text-zinc-400 hc-muted">
                    Affichage, caisse, vibrations, sauvegarde et mises à jour
                  </span>
                </div>
              </div>
              <ChevronDown
                className={`w-5 h-5 text-zinc-400 transition-transform duration-200 ${
                  advancedOpen ? 'rotate-180' : ''
                }`}
                strokeWidth={2}
              />
            </button>

            <AnimatePresence initial={false}>
              {advancedOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden space-y-5 pt-2"
                >
                  {/* Affichage accueil */}
                  <div className="rounded-[22px] surface-card hc-surface divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
                    <div className="p-4 space-y-3">
                      <div className="flex items-center gap-3 text-sm font-bold text-zinc-900 dark:text-white">
                        <IconBadge bg="bg-indigo-500/12 text-indigo-600 dark:text-indigo-400">
                          <LayoutGrid className="w-4 h-4" fill="currentColor" fillOpacity={0.18} strokeWidth={2} />
                        </IconBadge>
                        Affichage des cartes
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { id: 'cards', label: 'Cartes' },
                            { id: 'grid', label: 'Grille' },
                            { id: 'compact', label: 'Liste' },
                          ] as { id: CardLayoutMode; label: string }[]
                        ).map((mode) => (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => onUpdateSettings({ ...settings, cardLayout: mode.id })}
                            className={`py-2.5 rounded-xl text-xs font-bold transition-all active:scale-95 ${
                              (settings.cardLayout || 'cards') === mode.id
                                ? `${accent.primaryBtn} shadow-sm`
                                : 'bg-[#F3F1EC] dark:bg-[#111113] text-zinc-600 dark:text-zinc-300 border border-zinc-200/70 dark:border-zinc-800'
                            }`}
                          >
                            {mode.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between p-4 gap-3">
                      <div className="min-w-0">
                        <span className="block font-bold text-sm text-zinc-900 dark:text-white">
                          Barre des catégories sur l’accueil
                        </span>
                        <span className="block text-xs text-zinc-500 dark:text-zinc-400 hc-muted">
                          Filtrer les dossiers en un appui sous le titre
                        </span>
                      </div>
                      <ToggleSwitch
                        checked={settings.showCategoryBar !== false}
                        onChange={(v) => toggleSetting('showCategoryBar', v)}
                        accentColor={settings.accentColor}
                        label="Afficher la barre des catégories"
                      />
                    </div>
                  </div>

                  {/* Mode Caisse, Orientation & Vibrations */}
                  <div className="rounded-[22px] surface-card hc-surface divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
                    {Capacitor.isNativePlatform() && (
                      <div className="flex items-center justify-between p-4 gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <IconBadge bg="bg-amber-500/15 text-amber-600 dark:text-amber-400">
                            <Sun className="w-4 h-4" fill="currentColor" fillOpacity={0.2} strokeWidth={2} />
                          </IconBadge>
                          <div className="min-w-0">
                            <span className="block font-bold text-sm text-zinc-900 dark:text-white">
                              Luminosité 100 % automatique
                            </span>
                            <span className="block text-xs text-zinc-500 dark:text-zinc-400 hc-muted">
                              Restaure le niveau d’origine à la fermeture
                            </span>
                          </div>
                        </div>
                        <ToggleSwitch
                          checked={settings.autoMaxBrightness}
                          onChange={(v) => toggleSetting('autoMaxBrightness', v)}
                          accentColor={settings.accentColor}
                          label="Luminosité 100 %"
                        />
                      </div>
                    )}

                    <div className="p-4 space-y-3">
                      <div className="flex items-center gap-3">
                        <IconBadge bg="bg-sky-500/15 text-sky-600 dark:text-sky-400">
                          <RotateCw className="w-4 h-4" strokeWidth={2} />
                        </IconBadge>
                        <div>
                          <span className="block font-bold text-sm text-zinc-900 dark:text-white">
                            Orientation à l’ouverture d’une carte
                          </span>
                          <span className="block text-xs text-zinc-500 dark:text-zinc-400 hc-muted">
                            Modifiable en un appui dans la carte affichée
                          </span>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            { id: 'landscape', label: 'Paysage (défaut)' },
                            { id: 'portrait', label: 'Portrait' },
                          ] as { id: CheckoutOrientation; label: string }[]
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              onUpdateSettings({
                                ...settings,
                                defaultCheckoutOrientation: opt.id,
                                autoLandscape: opt.id === 'landscape',
                              })
                            }
                            className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all active:scale-95 ${
                              (settings.defaultCheckoutOrientation || 'landscape') === opt.id
                                ? `${accent.primaryBtn} shadow-sm`
                                : 'bg-[#F3F1EC] dark:bg-[#111113] text-zinc-600 dark:text-zinc-300 border border-zinc-200/70 dark:border-zinc-800'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between p-4 gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <IconBadge bg="bg-blue-500/12 text-blue-600 dark:text-blue-400">
                          <Smartphone className="w-4 h-4" strokeWidth={2} />
                        </IconBadge>
                        <div className="min-w-0">
                          <span className="block font-bold text-sm text-zinc-900 dark:text-white">
                            Bloquer toute l’app en Paysage
                          </span>
                          <span className="block text-xs text-zinc-500 dark:text-zinc-400 hc-muted">
                            Maintient l’écran entier à l’horizontale
                          </span>
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={settings.lockAppLandscape}
                        onChange={(v) => toggleSetting('lockAppLandscape', v)}
                        accentColor={settings.accentColor}
                        label="Bloquer toute l'application en Paysage"
                      />
                    </div>

                    <div className="flex items-center justify-between p-4 gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <IconBadge bg="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                          <Zap className="w-4 h-4" fill="currentColor" fillOpacity={0.2} strokeWidth={2} />
                        </IconBadge>
                        <div className="min-w-0">
                          <span className="block font-bold text-sm text-zinc-900 dark:text-white">
                            Empêcher la mise en veille
                          </span>
                          <span className="block text-xs text-zinc-500 dark:text-zinc-400 hc-muted">
                            Garde l’écran allumé pendant le passage en caisse
                          </span>
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={settings.keepAwake}
                        onChange={(v) => toggleSetting('keepAwake', v)}
                        accentColor={settings.accentColor}
                        label="Empêcher la mise en veille"
                      />
                    </div>

                    <div className="p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <IconBadge bg="bg-sky-500/15 text-sky-600 dark:text-sky-400">
                            <MapPin className="w-4 h-4" strokeWidth={2} />
                          </IconBadge>
                          <div className="min-w-0">
                            <span className="block font-bold text-sm text-zinc-900 dark:text-white">
                              Détection auto du magasin
                            </span>
                            <span className="block text-xs text-zinc-500 dark:text-zinc-400 hc-muted">
                              Local hors-ligne + OpenStreetMap en ligne
                            </span>
                          </div>
                        </div>
                        <ToggleSwitch
                          checked={settings.autoDetectStore !== false}
                          onChange={(v) => toggleSetting('autoDetectStore', v)}
                          accentColor={settings.accentColor}
                          label="Détection automatique du magasin"
                        />
                      </div>

                      {settings.autoDetectStore !== false && locationPerm !== 'granted' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await LocationService.requestLocationPermission();
                            setLocationPerm(ok ? 'granted' : 'denied');
                            showToast(
                              ok
                                ? 'Localisation autorisée pour détecter vos magasins.'
                                : 'Autorisez la localisation dans les réglages du téléphone.'
                            );
                          }}
                          className="w-full py-2.5 px-3 rounded-xl bg-[#F3F1EC] dark:bg-[#111113] border border-zinc-200/80 dark:border-zinc-800 text-xs font-bold text-zinc-800 dark:text-zinc-100 active:scale-[0.99] transition-transform"
                        >
                          Autoriser la localisation pour le démarrage
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setConfirmPurgeLocations(false);
                          setLocationsPanelOpen((v) => !v);
                        }}
                        aria-expanded={locationsPanelOpen}
                        className="w-full py-2.5 px-3 rounded-xl bg-[#F3F1EC] dark:bg-[#111113] border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between text-xs font-bold text-zinc-700 dark:text-zinc-200 active:scale-[0.99] transition-transform"
                      >
                        <span>Lieux mémorisés ({totalSavedLocations})</span>
                        <ChevronDown
                          className={`w-4 h-4 text-zinc-400 transition-transform duration-200 ${
                            locationsPanelOpen ? 'rotate-180' : ''
                          }`}
                          strokeWidth={2}
                        />
                      </button>

                      {locationsPanelOpen && (
                        <div className="p-3 rounded-2xl bg-[#F3F1EC] dark:bg-[#111113] border border-zinc-200/70 dark:border-zinc-800 space-y-2.5">
                          {totalSavedLocations === 0 ? (
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              Aucun lieu enregistré sur cet appareil.
                            </p>
                          ) : (
                            <>
                              <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                                {cardsWithLocations.map((card) =>
                                  card.locations!.map((loc, idx) => (
                                    <div
                                      key={`${card.id}-loc-${idx}`}
                                      className="p-2 rounded-xl bg-white dark:bg-[#1B1C20] border border-zinc-200/70 dark:border-zinc-800 flex items-center justify-between gap-2"
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <BrandLogo
                                          brandId={card.brandId}
                                          brandName={card.brandName}
                                          domain={card.domain}
                                          size="sm"
                                        />
                                        <div className="min-w-0">
                                          <p className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                                            {card.customName || card.brandName}
                                          </p>
                                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                            {loc.label ? `${loc.label} · ` : ''}
                                            {loc.lat.toFixed(4)}, {loc.lng.toFixed(4)}
                                          </p>
                                        </div>
                                      </div>

                                      <button
                                        type="button"
                                        onClick={async () => {
                                          await StorageService.removeCardLocation(card.id, idx);
                                          await onDataImported();
                                          StorageService.getAutoBackupInfo().then(setAutoBackupInfo);
                                          showToast('Position supprimée.');
                                        }}
                                        className="w-8 h-8 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0"
                                        aria-label={`Supprimer ce lieu pour ${card.customName || card.brandName}`}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
                                      </button>
                                    </div>
                                  ))
                                )}
                              </div>

                              {!confirmPurgeLocations ? (
                                <button
                                  type="button"
                                  onClick={() => setConfirmPurgeLocations(true)}
                                  className="w-full py-2.5 px-3 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
                                  Purger toutes les localisations
                                </button>
                              ) : (
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setConfirmPurgeLocations(false)}
                                    className="flex-1 py-2.5 px-3 rounded-xl bg-white dark:bg-[#1B1C20] border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200"
                                  >
                                    Annuler
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await StorageService.clearAllCardLocations();
                                      await onDataImported();
                                      StorageService.getAutoBackupInfo().then(setAutoBackupInfo);
                                      setConfirmPurgeLocations(false);
                                      setLocationsPanelOpen(false);
                                      showToast('Toutes les localisations ont été effacées.');
                                    }}
                                    className="flex-1 py-2.5 px-3 rounded-xl bg-rose-600 text-white text-xs font-bold"
                                  >
                                    Confirmer la purge ({totalSavedLocations})
                                  </button>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="p-4 space-y-3">
                      <div className="flex items-center gap-3">
                        <IconBadge bg="bg-purple-500/12 text-purple-600 dark:text-purple-400">
                          <Vibrate className="w-4 h-4" strokeWidth={2} />
                        </IconBadge>
                        <div>
                          <span className="block font-bold text-sm text-zinc-900 dark:text-white">
                            Intensité des vibrations
                          </span>
                          <span className="block text-xs text-zinc-500 dark:text-zinc-400 hc-muted">
                            Appuyez sur un niveau pour le ressentir
                          </span>
                        </div>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {(
                          [
                            { id: 'off', label: 'Aucun' },
                            { id: 'subtle', label: 'Très doux' },
                            { id: 'light', label: 'Doux' },
                            { id: 'medium', label: 'Moyen' },
                          ] as { id: HapticIntensity; label: string }[]
                        ).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={async () => {
                              await HapticService.test(item.id);
                              await onUpdateSettings({
                                ...settings,
                                hapticIntensity: item.id,
                                hapticFeedback: item.id !== 'off',
                              });
                            }}
                            className={`py-2.5 px-1.5 rounded-xl text-[11px] font-bold transition-all active:scale-95 ${
                              (settings.hapticIntensity || 'off') === item.id
                                ? `${accent.primaryBtn} shadow-sm`
                                : 'bg-[#F3F1EC] dark:bg-[#111113] text-zinc-600 dark:text-zinc-300 border border-zinc-200/70 dark:border-zinc-800'
                            }`}
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Sauvegarde automatique Android + Export/Import JSON */}
                  <div className="space-y-2.5">
                    <div className="p-4 rounded-[22px] surface-card hc-surface flex items-start gap-3">
                      <IconBadge bg="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                        <ShieldCheck className="w-4 h-4" strokeWidth={2} />
                      </IconBadge>
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-zinc-900 dark:text-white">
                          Sauvegarde automatique Android
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                          Vos cartes, dossiers et réglages de sécurité sont synchronisés automatiquement avec la sauvegarde Google du téléphone.
                        </p>
                        {autoBackupInfo && (
                          <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mt-1">
                            Miroir prêt : {autoBackupInfo.cardsCount} carte(s) ·{' '}
                            {new Date(autoBackupInfo.updatedAt).toLocaleDateString('fr-FR')}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={handleExport}
                        className="p-4 rounded-[20px] surface-card hc-surface text-left flex items-center gap-3 active:scale-[0.98] transition-transform"
                      >
                        <IconBadge bg="bg-blue-500/12 text-blue-600 dark:text-blue-400">
                          <Download className="w-4 h-4" strokeWidth={2} />
                        </IconBadge>
                        <div>
                          <p className="font-bold text-sm text-zinc-900 dark:text-white">Exporter</p>
                          <p className="text-[11px] text-zinc-500">Fichier .json</p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="p-4 rounded-[20px] surface-card hc-surface text-left flex items-center gap-3 active:scale-[0.98] transition-transform"
                      >
                        <IconBadge bg="bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                          <Upload className="w-4 h-4" strokeWidth={2} />
                        </IconBadge>
                        <div>
                          <p className="font-bold text-sm text-zinc-900 dark:text-white">Importer</p>
                          <p className="text-[11px] text-zinc-500">Restaurer</p>
                        </div>
                      </button>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".json,application/json"
                        onChange={handleImportFile}
                        className="hidden"
                      />
                    </div>
                  </div>

                  {Capacitor.isNativePlatform() ? (
                    <div className="p-4 rounded-[22px] surface-card hc-surface space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-sm text-zinc-900 dark:text-white">
                            Version v{APP_VERSION}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 hc-muted">
                            Mises à jour automatiques au lancement
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={checkingUpdate}
                          onClick={handleCheckUpdate}
                          className={`px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 shadow-sm disabled:opacity-50 active:scale-95 transition-transform ${accent.primaryBtn}`}
                        >
                          {checkingUpdate ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2} />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" strokeWidth={2} />
                          )}
                          Vérifier
                        </button>
                      </div>

                      {updateStatus && (
                        <div className="p-3 rounded-xl bg-[#F3F1EC] dark:bg-[#111113] border border-zinc-200/80 dark:border-zinc-800 space-y-2">
                          <p className="text-xs text-zinc-700 dark:text-zinc-200 leading-relaxed">
                            {updateStatus.message}
                          </p>
                          {updateStatus.downloadUrl && (
                            <a
                              href={updateStatus.downloadUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${accent.primaryBtn}`}
                            >
                              <ExternalLink className="w-3.5 h-3.5" strokeWidth={2} />
                              Ouvrir GitHub Releases
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-4 rounded-[22px] surface-card hc-surface">
                      <p className="font-bold text-sm text-zinc-900 dark:text-white">
                        Version web v{APP_VERSION}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 hc-muted mt-0.5">
                        Mises à jour automatiques à l’ouverture · Mode hors-ligne actif
                      </p>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          <a
            href="https://github.com/louismrtg"
            target="_blank"
            rel="noopener noreferrer"
            className="block text-center text-xs font-medium text-zinc-400 dark:text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 transition-colors hc-muted pb-2"
          >
            Mes Cartes · v{APP_VERSION} · Conçu par Louis Martignon (@louismrtg)
          </a>
        </div>
      </motion.div>

      <AnimatePresence>
        {showPinSetup && (
          <SecurityLockModal
            mode="setup-pin"
            settings={settings}
            onCancel={() => setShowPinSetup(false)}
            onPinConfigured={async (hash, salt, length, recoveryHash, recoverySalt) => {
              await onUpdateSettings({
                ...settings,
                pinHash: hash,
                pinSalt: salt,
                pinLength: length,
                recoveryCodeHash: recoveryHash,
                recoveryCodeSalt: recoverySalt,
                lockOnStartup: true,
              });
              showToast('Code PIN et code de secours enregistrés.');
            }}
            onUnlock={() => setShowPinSetup(false)}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
};
