import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import {
  ArrowUpDown,
  Bell,
  Check,
  ChevronRight,
  Clock,
  CreditCard,
  Download,
  FolderPlus,
  LayoutGrid,
  List,
  MapPin,
  Menu,
  Plus,
  Rows3,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppSettings,
  CardFolder,
  CardLayoutMode,
  DrawerFilter,
  LoyaltyCard,
  SortMode,
  getCardFolderIds,
} from './types';
import { DEFAULT_SETTINGS, StorageService } from './services/StorageService';
import { WidgetService } from './services/WidgetService';
import { HapticService } from './services/HapticService';
import { BiometricService } from './services/BiometricService';
import { BrightnessService } from './services/BrightnessService';
import { OrientationService } from './services/OrientationService';
import { AvailableUpdate, UpdateService } from './services/UpdateService';
import { LocationService, NearbyStoreMatch } from './services/LocationService';
import { WebPushService } from './services/WebPushService';
import { getAccent } from './utils/accentTheme';
import { LoyaltyCardItem } from './components/LoyaltyCardItem';
import { BrandLogo } from './components/BrandLogo';
import { FolderIcon } from './components/FolderIcon';
import { ChristmasGiftBanner } from './components/ChristmasGiftBanner';
import { NavigationDrawer } from './components/NavigationDrawer';

const CardCheckoutModal = lazy(() =>
  import('./components/CardCheckoutModal').then((m) => ({ default: m.CardCheckoutModal }))
);
const AddCardModal = lazy(() =>
  import('./components/AddCardModal').then((m) => ({ default: m.AddCardModal }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const BulkCategoryModal = lazy(() =>
  import('./components/BulkCategoryModal').then((m) => ({ default: m.BulkCategoryModal }))
);
const SecurityLockModal = lazy(() =>
  import('./components/SecurityLockModal').then((m) => ({ default: m.SecurityLockModal }))
);
const UpdatePromptModal = lazy(() =>
  import('./components/UpdatePromptModal').then((m) => ({ default: m.UpdatePromptModal }))
);

const SORT_LABELS: Record<SortMode, string> = {
  default: 'Favoris',
  recent: 'Récentes',
  most_used: 'Fréquentes',
  alpha: 'A – Z',
};

const SORT_ORDER: SortMode[] = ['default', 'recent', 'most_used', 'alpha'];
const LAYOUT_ORDER: CardLayoutMode[] = ['cards', 'grid', 'compact'];

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function hasChristmasQueryParam(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return (
    params.get('noel') === '1' ||
    params.get('previewChristmas') === '1' ||
    params.get('openChristmas') === '1'
  );
}

function getTimeGreeting(userName?: string): string {
  const hour = new Date().getHours();
  const base = hour >= 5 && hour < 18 ? 'Bonjour' : 'Bonsoir';
  const cleanName = userName?.trim();
  return cleanName ? `${base} ${cleanName}` : base;
}

function getFormattedToday(): string {
  try {
    const raw = new Intl.DateTimeFormat('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date());
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  } catch {
    return '';
  }
}

export function App() {
  const [loading, setLoading] = useState(true);
  const [cards, setCards] = useState<LoyaltyCard[]>([]);
  const [folders, setFolders] = useState<CardFolder[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  const [activeFilter, setActiveFilter] = useState<DrawerFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [checkoutCard, setCheckoutCard] = useState<LoyaltyCard | null>(null);
  const [addModalOpen, setAddModalOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('action') === 'add';
  });
  const [editingCard, setEditingCard] = useState<LoyaltyCard | null>(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);

  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [bulkCategoryOpen, setBulkCategoryOpen] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  const [appLocked, setAppLocked] = useState(false);
  const [unlockedPrivateFolders, setUnlockedPrivateFolders] = useState<Record<string, boolean>>({});
  const [pendingPrivateFolderId, setPendingPrivateFolderId] = useState<string | null>(null);
  const [availableUpdate, setAvailableUpdate] = useState<AvailableUpdate | null>(null);
  const [nearbyMatches, setNearbyMatches] = useState<NearbyStoreMatch[]>([]);
  const [dismissedNearbyIds, setDismissedNearbyIds] = useState<string[]>([]);
  const [previewChristmas, setPreviewChristmas] = useState<boolean>(() => hasChristmasQueryParam());
  const [christmasModalForced, setChristmasModalForced] = useState<boolean>(() =>
    hasChristmasQueryParam()
  );
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [webPushNeeded, setWebPushNeeded] = useState(false);
  const [webPushBusy, setWebPushBusy] = useState(false);
  const [pwaBannerDismissed, setPwaBannerDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mescartes_pwa_banner_dismissed') === '1';
    } catch {
      return false;
    }
  });

  const backgroundTimestampRef = useRef<number | null>(null);
  const lastStoreDetectRef = useRef<number>(0);
  const lastUpdateCheckRef = useRef<number>(0);
  const otaAutoApplyingRef = useRef<boolean>(false);
  const activeUiBusyRef = useRef<boolean>(false);
  const appLockedRef = useRef<boolean>(false);
  const addModalBackRef = useRef<(() => boolean) | null>(null);
  const checkoutBackRef = useRef<(() => boolean) | null>(null);
  const christmasBackRef = useRef<(() => boolean) | null>(null);

  activeUiBusyRef.current = Boolean(
    checkoutCard || addModalOpen || settingsModalOpen || christmasModalForced
  );
  appLockedRef.current = appLocked;

  const selectionMode = selectedCardIds.length > 0;
  const accent = useMemo(() => getAccent(settings.accentColor), [settings.accentColor]);
  const layoutMode: CardLayoutMode = settings.cardLayout || 'cards';

  const reloadDatabase = useCallback(async () => {
    const data = await StorageService.initialize();
    setCards(data.cards);
    setFolders(data.folders);
    setSettings(data.settings);
    await WidgetService.syncPinnedCards(data.cards);
    return data;
  }, []);

  const canLockDevice = useCallback(async (cfg: AppSettings): Promise<boolean> => {
    if (cfg.pinHash) return true;
    if (cfg.biometricEnabled) {
      const bio = await BiometricService.checkAvailability();
      return bio.available;
    }
    return false;
  }, []);

  useEffect(() => {
    let mounted = true;
    reloadDatabase().then(async (data) => {
      if (!mounted) return;
      if (data.settings.lockOnStartup && data.settings.lockScope === 'app') {
        const hasSecurity = await canLockDevice(data.settings);
        if (mounted && hasSecurity) {
          setAppLocked(true);
        }
      }
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [reloadDatabase, canLockDevice]);

  // Verrouillage global en Paysage si activé dans les paramètres
  useEffect(() => {
    if (loading || checkoutCard) return;
    if (settings.lockAppLandscape) {
      OrientationService.lockLandscape();
    } else {
      OrientationService.restorePortrait(false);
    }
  }, [loading, settings.lockAppLandscape, checkoutCard]);

  const runUpdateCheck = useCallback(async (force: boolean) => {
    if (!Capacitor.isNativePlatform()) {
      return;
    }
    const now = Date.now();
    if (!force && now - lastUpdateCheckRef.current < 10 * 60_000) {
      return;
    }
    lastUpdateCheckRef.current = now;

    const result = await UpdateService.checkForUpdate();
    if (result.status !== 'available') return;

    const upd = result.update;
    if (
      upd.updateType === 'ota' &&
      Capacitor.isNativePlatform() &&
      !activeUiBusyRef.current &&
      !otaAutoApplyingRef.current
    ) {
      otaAutoApplyingRef.current = true;
      try {
        const appliedMode = await UpdateService.installUpdate(upd);
        if (appliedMode === 'ota-applied') {
          return;
        }
      } catch {
        // Repli sur la fenetre de proposition
      } finally {
        otaAutoApplyingRef.current = false;
      }
    }

    if (!UpdateService.isDismissedForSession(upd.version)) {
      setAvailableUpdate(upd);
    }
  }, []);

  // Verrouillage automatique après 30 secondes en arrière-plan + vérification OTA au retour
  useEffect(() => {
    const handleBackground = () => {
      backgroundTimestampRef.current = Date.now();
    };

    const handleForeground = async () => {
      const leftAt = backgroundTimestampRef.current;
      backgroundTimestampRef.current = null;
      if (!leftAt) return;
      let lockedNow = appLockedRef.current;
      if (Date.now() - leftAt >= 30_000) {
        setUnlockedPrivateFolders({});
        if (settings.lockOnStartup && settings.lockScope === 'app') {
          const hasSecurity = await canLockDevice(settings);
          if (hasSecurity) {
            BrightnessService.restore();
            OrientationService.restorePortrait(settings.lockAppLandscape);
            setCheckoutCard(null);
            setAppLocked(true);
            lockedNow = true;
          }
        }
      }
      if (!lockedNow) {
        runUpdateCheck(false);
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        handleBackground();
      } else if (document.visibilityState === 'visible') {
        handleForeground();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);

    let appStateHandle: Promise<{ remove: () => Promise<void> }> | null = null;
    if (Capacitor.isNativePlatform()) {
      appStateHandle = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) {
          handleBackground();
        } else {
          handleForeground();
        }
      });
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (appStateHandle) {
        appStateHandle.then((h) => h.remove()).catch(() => {});
      }
    };
  }, [settings, canLockDevice, runUpdateCheck]);

  // Gestion unifiée du bouton Retour Android (et Échap sur desktop) sur toute l'application
  const handleBackActionRef = useRef<() => void>(() => {});
  handleBackActionRef.current = () => {
    if (appLocked) {
      if (Capacitor.isNativePlatform()) {
        CapacitorApp.minimizeApp().catch(() => {});
      }
      return;
    }
    if (pendingPrivateFolderId) {
      setPendingPrivateFolderId(null);
      return;
    }
    if (christmasBackRef.current && christmasBackRef.current()) {
      return;
    }
    if (checkoutCard) {
      if (checkoutBackRef.current && checkoutBackRef.current()) {
        return;
      }
      BrightnessService.restore();
      OrientationService.restorePortrait(settings.lockAppLandscape);
      setCheckoutCard(null);
      return;
    }
    if (bulkCategoryOpen) {
      setBulkCategoryOpen(false);
      return;
    }
    if (settingsModalOpen) {
      setSettingsModalOpen(false);
      return;
    }
    if (addModalOpen) {
      if (addModalBackRef.current && addModalBackRef.current()) {
        return;
      }
      setAddModalOpen(false);
      setEditingCard(null);
      return;
    }
    if (availableUpdate) {
      UpdateService.dismissForSession(availableUpdate.version);
      setAvailableUpdate(null);
      return;
    }
    if (drawerOpen) {
      setDrawerOpen(false);
      return;
    }
    if (selectedCardIds.length > 0) {
      setSelectedCardIds([]);
      setConfirmBulkDelete(false);
      return;
    }
    if (searchQuery.trim().length > 0) {
      setSearchQuery('');
      return;
    }
    if (activeFilter !== 'all') {
      setActiveFilter('all');
      return;
    }
    if (Capacitor.isNativePlatform()) {
      CapacitorApp.minimizeApp().catch(() => {});
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleBackActionRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    let backHandle: Promise<{ remove: () => Promise<void> }> | null = null;
    if (Capacitor.isNativePlatform()) {
      backHandle = CapacitorApp.addListener('backButton', () => {
        handleBackActionRef.current();
      });
    }

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (backHandle) {
        backHandle.then((h) => h.remove()).catch(() => {});
      }
    };
  }, []);

  // Thème Clair / Sombre / Système + Options d'accessibilité
  useEffect(() => {
    const applyAppearance = () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const shouldDark =
        settings.theme === 'dark' || (settings.theme === 'auto' && prefersDark);
      document.documentElement.classList.toggle('dark', shouldDark);
      document.documentElement.classList.toggle('accessibility-large', Boolean(settings.largeText));
      document.documentElement.classList.toggle(
        'accessibility-high-contrast',
        Boolean(settings.highContrast)
      );
    };
    applyAppearance();
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', applyAppearance);
    return () => media.removeEventListener('change', applyAppearance);
  }, [settings.theme, settings.largeText, settings.highContrast]);

  useEffect(() => {
    if (loading) return;
    return WidgetService.subscribeDeepLinks(
      (cardId) => {
        const target = cards.find((c) => c.id === cardId);
        if (target) {
          setCheckoutCard(target);
        }
      },
      () => {
        setSettingsModalOpen(false);
        setDrawerOpen(false);
        setAddModalOpen(false);
        setCheckoutCard(null);
        setPreviewChristmas(true);
        setChristmasModalForced(true);
      }
    );
  }, [loading, cards]);

  useEffect(() => {
    if (Capacitor.isNativePlatform() || typeof window === 'undefined') return;

    let cancelled = false;
    WebPushService.registerServiceWorker().then(async (reg) => {
      if (cancelled || !reg) return;
      await WebPushService.syncIfGranted();
      if (cancelled) return;
      if (WebPushService.isSupported() && WebPushService.getPermissionState() !== 'denied') {
        const subscribed = await WebPushService.isSubscribed();
        if (!cancelled && !subscribed) {
          setWebPushNeeded(true);
        }
      }
    });

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredInstallPrompt(null);
    };
    const onSwMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'OPEN_CHRISTMAS') {
        setSettingsModalOpen(false);
        setDrawerOpen(false);
        setAddModalOpen(false);
        setCheckoutCard(null);
        setPreviewChristmas(true);
        setChristmasModalForced(true);
      }
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    navigator.serviceWorker?.addEventListener('message', onSwMessage);

    return () => {
      cancelled = true;
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      navigator.serviceWorker?.removeEventListener('message', onSwMessage);
    };
  }, []);

  useEffect(() => {
    if (!loading) {
      WidgetService.syncPinnedCards(cards);
    }
  }, [cards, loading]);

  // Vérification automatique à chaque lancement (OTA appliquée silencieusement si possible)
  useEffect(() => {
    if (loading || appLocked) return;
    const timer = window.setTimeout(() => {
      runUpdateCheck(true);
    }, 900);

    return () => {
      window.clearTimeout(timer);
    };
  }, [loading, appLocked, runUpdateCheck]);

  const folderMap = useMemo(() => {
    const map: Record<string, CardFolder> = {};
    folders.forEach((f) => {
      map[f.id] = f;
    });
    return map;
  }, [folders]);

  // Détection non bloquante jusqu'à 3 magasins en 3 branches (Local hors-ligne -> OSM Overpass -> Apprentissage au clic)
  const runStoreDetection = useCallback(async () => {
    if (loading || appLocked || settings.autoDetectStore === false) {
      if (settings.autoDetectStore === false) {
        setNearbyMatches([]);
      }
      return;
    }

    const unlockedCards = cards.filter((card) => {
      const hasLockedPrivate = getCardFolderIds(card).some((fid) => {
        const folder = folderMap[fid];
        return folder?.isPrivate && !unlockedPrivateFolders[folder.id];
      });
      return !hasLockedPrivate;
    });

    if (unlockedCards.length === 0) {
      setNearbyMatches([]);
      return;
    }

    lastStoreDetectRef.current = Date.now();
    const matches = await LocationService.detectNearbyStores(unlockedCards, 3);
    setNearbyMatches(matches);
  }, [loading, appLocked, settings.autoDetectStore, cards, folderMap, unlockedPrivateFolders]);

  useEffect(() => {
    let cancelled = false;
    if (loading || appLocked || settings.autoDetectStore === false) {
      if (settings.autoDetectStore === false) {
        setNearbyMatches([]);
      }
      return;
    }

    const unlockedCards = cards.filter((card) => {
      const hasLockedPrivate = getCardFolderIds(card).some((fid) => {
        const folder = folderMap[fid];
        return folder?.isPrivate && !unlockedPrivateFolders[folder.id];
      });
      return !hasLockedPrivate;
    });

    if (unlockedCards.length === 0) {
      setNearbyMatches([]);
      return;
    }

    lastStoreDetectRef.current = Date.now();
    LocationService.detectNearbyStores(unlockedCards, 3).then((matches) => {
      if (!cancelled) {
        setNearbyMatches(matches);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [loading, appLocked, settings.autoDetectStore, cards, folderMap, unlockedPrivateFolders]);

  // Relance silencieuse de la détection au retour d'arrière-plan (après 90 s)
  useEffect(() => {
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastStoreDetectRef.current > 90_000) {
        runStoreDetection();
      }
    };
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => document.removeEventListener('visibilitychange', onFocusOrVisible);
  }, [runStoreDetection]);

  const cardCountsByFolder = useMemo(() => {
    const counts: Record<string, number> = {};
    cards.forEach((c) => {
      getCardFolderIds(c).forEach((fid) => {
        counts[fid] = (counts[fid] || 0) + 1;
      });
    });
    return counts;
  }, [cards]);

  const favoritesCount = useMemo(
    () => cards.filter((c) => c.isFavorite).length,
    [cards]
  );

  const handleSelectFilter = useCallback(
    async (filter: DrawerFilter) => {
      await HapticService.tap(settings.hapticIntensity);
      if (typeof filter === 'object' && filter.type === 'folder') {
        const targetFolder = folderMap[filter.folderId];
        if (
          targetFolder?.isPrivate &&
          !unlockedPrivateFolders[targetFolder.id] &&
          settings.lockOnStartup
        ) {
          const hasSecurity = await canLockDevice(settings);
          if (hasSecurity) {
            setPendingPrivateFolderId(filter.folderId);
            return;
          }
        }
      }
      setActiveFilter(filter);
      setSelectedCardIds([]);
      setConfirmBulkDelete(false);
    },
    [folderMap, settings, unlockedPrivateFolders, canLockDevice]
  );

  const activeNearbyMatches = useMemo(
    () => nearbyMatches.filter((m) => !dismissedNearbyIds.includes(m.card.id)),
    [nearbyMatches, dismissedNearbyIds]
  );

  const visibleCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = cards.filter((card) => {
      const assignedIds = getCardFolderIds(card);
      const assignedFolders = assignedIds
        .map((id) => folderMap[id])
        .filter((f): f is CardFolder => Boolean(f));

      const hasLockedPrivateFolder = assignedFolders.some(
        (f) => f.isPrivate && !unlockedPrivateFolders[f.id]
      );

      if (hasLockedPrivateFolder) {
        return false;
      }

      if (activeFilter === 'favorites' && !card.isFavorite) return false;
      if (typeof activeFilter === 'object' && activeFilter.type === 'folder') {
        if (!assignedIds.includes(activeFilter.folderId)) return false;
      }

      if (q) {
        return (
          card.brandName.toLowerCase().includes(q) ||
          card.customName.toLowerCase().includes(q) ||
          card.barcodeValue.toLowerCase().includes(q) ||
          assignedFolders.some((f) => f.name.toLowerCase().includes(q))
        );
      }
      return true;
    });

    const mode = settings.sortMode || 'default';
    const ordered =
      mode === 'default'
        ? filtered
        : [...filtered].sort((a, b) => {
            if (mode === 'recent') {
              return (b.lastUsedAt || 0) - (a.lastUsedAt || 0);
            }
            if (mode === 'most_used') {
              return (b.usageCount || 0) - (a.usageCount || 0);
            }
            return (a.customName || a.brandName).localeCompare(b.customName || b.brandName, 'fr');
          });

    // Remonte les cartes des magasins détectés en tête de grille (dans l'ordre de proximité)
    if (activeFilter === 'all' && !q && activeNearbyMatches.length > 0) {
      for (let i = activeNearbyMatches.length - 1; i >= 0; i--) {
        const matchId = activeNearbyMatches[i].card.id;
        const idx = ordered.findIndex((c) => c.id === matchId);
        if (idx > 0) {
          const [detectedCard] = ordered.splice(idx, 1);
          ordered.unshift(detectedCard);
        }
      }
    }

    return ordered;
  }, [
    cards,
    folderMap,
    activeFilter,
    searchQuery,
    unlockedPrivateFolders,
    settings.sortMode,
    activeNearbyMatches,
  ]);

  const recentCards = useMemo(() => {
    if (activeFilter !== 'all' || searchQuery.trim() || selectionMode) return [];
    return visibleCards
      .filter((c) => typeof c.lastUsedAt === 'number' && c.lastUsedAt > 0)
      .sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0))
      .slice(0, 3);
  }, [visibleCards, activeFilter, searchQuery, selectionMode]);

  const expiringSoonCards = useMemo(() => {
    const now = Date.now();
    return visibleCards.filter((c) => {
      if (!c.expiryDate) return false;
      const target = new Date(`${c.expiryDate}T23:59:59`).getTime();
      const diffDays = Math.ceil((target - now) / 86_400_000);
      return diffDays <= 15;
    });
  }, [visibleCards]);

  const headerInfo = useMemo(() => {
    if (selectionMode) {
      return {
        title: `${selectedCardIds.length} sélectionnée${selectedCardIds.length > 1 ? 's' : ''}`,
        subtitle: 'Appuyez sur une carte pour cocher ou décocher',
      };
    }
    const count = visibleCards.length;
    const countLabel =
      count === 0 ? 'Aucune carte' : `${count} ${count > 1 ? 'cartes' : 'carte'}`;

    if (activeFilter === 'all') {
      return {
        title: getTimeGreeting(settings.userName),
        subtitle: countLabel,
      };
    }
    if (activeFilter === 'favorites') {
      return { title: 'Favoris', subtitle: countLabel };
    }
    return {
      title: folderMap[activeFilter.folderId]?.name || 'Catégorie',
      subtitle: countLabel,
    };
  }, [
    activeFilter,
    folderMap,
    visibleCards.length,
    selectionMode,
    selectedCardIds.length,
    settings.userName,
  ]);

  const handleOpenCardCheckout = useCallback(
    async (card: LoyaltyCard) => {
      await HapticService.tap(settings.hapticIntensity);
      let targetCard = card;

      // Branche 3 : apprentissage local automatique au clic sur « Ouvrir » ou sur la carte si source OSM
      const osmMatch = nearbyMatches.find(
        (m) => m.source === 'osm' && m.card.id === card.id
      );
      if (osmMatch) {
        const learned = LocationService.addLocationToCard(card, osmMatch.coords, 150);
        await StorageService.saveCard(learned);
        targetCard = learned;
        setCards((prev) => prev.map((c) => (c.id === learned.id ? learned : c)));
        setNearbyMatches((prev) =>
          prev.map((m) =>
            m.card.id === card.id ? { ...m, card: learned, source: 'local' } : m
          )
        );
      }

      const updated = await StorageService.incrementCardUsage(targetCard.id);
      if (updated) {
        setCards((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        setCheckoutCard(updated);
      } else {
        setCheckoutCard(targetCard);
      }
    },
    [settings.hapticIntensity, nearbyMatches]
  );

  const handleCloseCheckout = useCallback(() => {
    setCheckoutCard(null);
  }, []);

  const handleStepCheckoutCard = useCallback(
    (direction: 'prev' | 'next') => {
      if (!checkoutCard || visibleCards.length <= 1) return;
      const idx = visibleCards.findIndex((c) => c.id === checkoutCard.id);
      if (idx === -1) return;
      const nextIdx =
        direction === 'next'
          ? (idx + 1) % visibleCards.length
          : (idx - 1 + visibleCards.length) % visibleCards.length;
      handleOpenCardCheckout(visibleCards[nextIdx]);
    },
    [checkoutCard, visibleCards, handleOpenCardCheckout]
  );

  const handleLongPressCard = useCallback(
    async (card: LoyaltyCard) => {
      await HapticService.tap(settings.hapticIntensity);
      setConfirmBulkDelete(false);
      setSelectedCardIds((prev) => (prev.includes(card.id) ? prev : [...prev, card.id]));
    },
    [settings.hapticIntensity]
  );

  const handleToggleCardSelection = useCallback((card: LoyaltyCard) => {
    setConfirmBulkDelete(false);
    setSelectedCardIds((prev) =>
      prev.includes(card.id) ? prev.filter((id) => id !== card.id) : [...prev, card.id]
    );
  }, []);

  const handleSelectAllVisible = () => {
    setConfirmBulkDelete(false);
    const visibleIds = visibleCards.map((c) => c.id);
    const allSelected = visibleIds.every((id) => selectedCardIds.includes(id));
    setSelectedCardIds(allSelected ? [] : visibleIds);
  };

  const handleBulkDelete = async () => {
    if (!confirmBulkDelete) {
      setConfirmBulkDelete(true);
      return;
    }
    await StorageService.bulkDeleteCards(selectedCardIds);
    await HapticService.tap(settings.hapticIntensity);
    const refreshed = await StorageService.getCards();
    setCards(refreshed);
    setSelectedCardIds([]);
    setConfirmBulkDelete(false);
  };

  const handleBulkApplyFolders = async (addIds: string[], removeIds: string[]) => {
    await StorageService.bulkUpdateCardsFolders(selectedCardIds, addIds, removeIds);
    await HapticService.success(settings.hapticIntensity);
    const refreshed = await StorageService.getCards();
    setCards(refreshed);
    setSelectedCardIds([]);
  };

  const handleSaveCard = async (card: LoyaltyCard) => {
    await StorageService.saveCard(card);
    await HapticService.success(settings.hapticIntensity);
    const refreshed = await StorageService.getCards();
    setCards(refreshed);
    if (checkoutCard?.id === card.id) {
      setCheckoutCard(card);
    }
  };

  const handleDeleteCard = useCallback(
    async (cardId: string) => {
      await StorageService.deleteCard(cardId);
      await HapticService.tap(settings.hapticIntensity);
      setCards((prev) => prev.filter((c) => c.id !== cardId));
      setCheckoutCard(null);
    },
    [settings.hapticIntensity]
  );

  const handleToggleFavorite = useCallback(
    async (card: LoyaltyCard, e?: React.MouseEvent) => {
      e?.stopPropagation();
      await HapticService.tap(settings.hapticIntensity);
      const updated: LoyaltyCard = {
        ...card,
        isFavorite: !card.isFavorite,
        updatedAt: Date.now(),
      };
      await StorageService.saveCard(updated);
      setCards((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setCheckoutCard((cur) => (cur?.id === updated.id ? updated : cur));
    },
    [settings.hapticIntensity]
  );

  const handleToggleWidgetPin = async (card: LoyaltyCard) => {
    await HapticService.tap(settings.hapticIntensity);
    const nextPin = !card.isPinnedWidget;
    const pinnedCount = cards.filter((c) => c.isPinnedWidget).length;
    const updated: LoyaltyCard = {
      ...card,
      isPinnedWidget: nextPin,
      widgetOrder: nextPin ? pinnedCount + 1 : 99,
      updatedAt: Date.now(),
    };
    await StorageService.saveCard(updated);
    setCards((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  };

  const handleSetMainWidgetCard = async (cardId: string) => {
    await HapticService.tap(settings.hapticIntensity);
    const nextCards = cards.map((c) => ({
      ...c,
      isMainWidgetCard: c.id === cardId,
    }));
    for (const c of nextCards) {
      await StorageService.saveCard(c);
    }
    setCards(nextCards);
  };

  const handleSaveFolder = async (folder: CardFolder) => {
    await StorageService.saveFolder(folder);
    setFolders(await StorageService.getFolders());
  };

  const handleReorderFolders = async (ordered: CardFolder[]) => {
    await StorageService.reorderFolders(ordered);
    setFolders(await StorageService.getFolders());
  };

  const handleDeleteFolder = async (folderId: string) => {
    await StorageService.deleteFolder(folderId);
    if (
      typeof activeFilter === 'object' &&
      activeFilter.type === 'folder' &&
      activeFilter.folderId === folderId
    ) {
      setActiveFilter('all');
    }
    const [nextFolders, nextCards] = await Promise.all([
      StorageService.getFolders(),
      StorageService.getCards(),
    ]);
    setFolders(nextFolders);
    setCards(nextCards);
  };

  const handleUpdateSettings = async (next: AppSettings) => {
    setSettings(next);
    await StorageService.saveSettings(next);
  };

  const handleCycleSortMode = async () => {
    const current = settings.sortMode || 'default';
    const nextIdx = (SORT_ORDER.indexOf(current) + 1) % SORT_ORDER.length;
    await handleUpdateSettings({ ...settings, sortMode: SORT_ORDER[nextIdx] });
  };

  const handleCycleLayoutMode = async () => {
    await HapticService.tap(settings.hapticIntensity);
    const nextIdx = (LAYOUT_ORDER.indexOf(layoutMode) + 1) % LAYOUT_ORDER.length;
    await handleUpdateSettings({ ...settings, cardLayout: LAYOUT_ORDER[nextIdx] });
  };

  const isFilterActive = (target: DrawerFilter) => {
    if (typeof target === 'string' && typeof activeFilter === 'string') {
      return target === activeFilter;
    }
    if (
      typeof target === 'object' &&
      typeof activeFilter === 'object' &&
      target.type === 'folder' &&
      activeFilter.type === 'folder'
    ) {
      return target.folderId === activeFilter.folderId;
    }
    return false;
  };

  const todayLabel = useMemo(() => getFormattedToday(), []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F3F1EC] dark:bg-[#111113] text-zinc-900 dark:text-white flex items-center justify-center">
        <div className="w-12 h-12 rounded-2xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 flex items-center justify-center animate-pulse shadow-lg">
          <CreditCard className="w-6 h-6" strokeWidth={2} />
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative min-h-screen bg-[#F3F1EC] dark:bg-[#111113] text-zinc-900 dark:text-zinc-100 flex flex-col transition-colors duration-200"
    >
      {/* En-tête éditorial chaleureux */}
      <header className="relative z-10 max-w-3xl w-full mx-auto px-5 pt-4 pb-2 safe-top">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            {!selectionMode && activeFilter === 'all' && todayLabel && (
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-zinc-500 dark:text-zinc-400 hc-muted mb-0.5">
                {todayLabel}
              </p>
            )}
            <h1 className="text-[26px] sm:text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-white leading-tight truncate">
              {headerInfo.title}
            </h1>
            {selectionMode && (
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 hc-muted mt-0.5">
                {headerInfo.subtitle}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0 pb-0.5">
            {selectionMode ? (
              <button
                type="button"
                onClick={handleSelectAllVisible}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold shadow-sm active:scale-95 transition-transform ${accent.primaryBtn}`}
              >
                <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                Tout cocher
              </button>
            ) : (
              <>
                {activeFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => handleSelectFilter('all')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full surface-card hc-surface text-xs font-bold text-zinc-700 dark:text-zinc-200 active:scale-95 transition-transform"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={2} />
                    Toutes
                  </button>
                )}
                <span className="px-3 py-1.5 rounded-full surface-card hc-surface text-xs font-bold text-zinc-700 dark:text-zinc-200">
                  {headerInfo.subtitle}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Barre rapide de catégories avec icônes duotone */}
        {settings.showCategoryBar !== false && !selectionMode && cards.length > 0 && (
          <div
            data-horizontal-scroll="true"
            className="mt-3.5 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
          >
            <button
              type="button"
              onClick={() => handleSelectFilter('all')}
              className={`px-3.5 py-2 rounded-2xl text-xs font-bold border whitespace-nowrap inline-flex items-center gap-1.5 transition-all shrink-0 active:scale-95 ${
                isFilterActive('all')
                  ? `${accent.activePill} shadow-sm`
                  : 'surface-card hc-surface text-zinc-700 dark:text-zinc-200'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" fill="currentColor" fillOpacity={0.16} strokeWidth={2} />
              Toutes
            </button>

            {favoritesCount > 0 && (
              <button
                type="button"
                onClick={() => handleSelectFilter('favorites')}
                className={`px-3.5 py-2 rounded-2xl text-xs font-bold border whitespace-nowrap inline-flex items-center gap-1.5 transition-all shrink-0 active:scale-95 ${
                  isFilterActive('favorites')
                    ? `${accent.activePill} shadow-sm`
                    : 'surface-card hc-surface text-zinc-700 dark:text-zinc-200'
                }`}
              >
                <Star
                  className={`w-3.5 h-3.5 ${
                    isFilterActive('favorites') ? 'fill-current' : 'text-amber-500 fill-amber-400/30'
                  }`}
                  strokeWidth={2}
                />
                Favoris
              </button>
            )}

            {folders
              .filter((f) => (cardCountsByFolder[f.id] || 0) > 0 || f.isPrivate)
              .map((folder) => {
                const active = isFilterActive({ type: 'folder', folderId: folder.id });
                return (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => handleSelectFilter({ type: 'folder', folderId: folder.id })}
                    className={`px-3.5 py-2 rounded-2xl text-xs font-bold border whitespace-nowrap inline-flex items-center gap-1.5 transition-all shrink-0 active:scale-95 ${
                      active
                        ? `${accent.activePill} shadow-sm`
                        : 'surface-card hc-surface text-zinc-700 dark:text-zinc-200'
                    }`}
                  >
                    <span
                      className="flex items-center justify-center shrink-0"
                      style={{ color: active ? 'currentColor' : folder.color }}
                    >
                      <FolderIcon icon={folder.icon} className="w-3.5 h-3.5" />
                    </span>
                    {folder.name}
                  </button>
                );
              })}
          </div>
        )}
      </header>

      {/* Portefeuille */}
      <main className="relative z-10 flex-1 max-w-3xl w-full mx-auto px-5 pt-2 pb-32 space-y-5">
        {!selectionMode &&
          !searchQuery.trim() &&
          activeFilter === 'all' &&
          activeNearbyMatches.length > 0 && (() => {
            const primary = activeNearbyMatches[0];
            const secondary = activeNearbyMatches.slice(1);
            const primaryName = primary.card.customName || primary.card.brandName;
            return (
              <div className="space-y-2.5">
                {/* Carte détectée #1 aux couleurs exactes de sa carte, sur 2 lignes complètes */}
                <div
                  className="relative overflow-hidden rounded-[24px] p-4 text-white card-grain card-rim space-y-3"
                  style={{
                    background: `linear-gradient(135deg, ${primary.card.primaryColor} 0%, ${primary.card.secondaryColor} 100%)`,
                    boxShadow: `0 14px 28px -12px ${primary.card.primaryColor}80`,
                  }}
                >
                  <div className="relative z-10 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <BrandLogo
                        brandId={primary.card.brandId}
                        brandName={primary.card.brandName}
                        domain={primary.card.domain}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-white/85">
                          <MapPin className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                          <span>
                            {primary.distanceMeters <= 15
                              ? `Sur place · ${primary.distanceMeters} m`
                              : `À environ ${primary.distanceMeters} m`}
                          </span>
                        </div>
                        <p className="text-base font-extrabold leading-snug text-white mt-0.5 break-words">
                          Vous êtes chez {primaryName}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setDismissedNearbyIds((prev) =>
                          prev.includes(primary.card.id) ? prev : [...prev, primary.card.id]
                        )
                      }
                      className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center text-white/85 shrink-0"
                      aria-label="Masquer ce magasin"
                    >
                      <X className="w-4 h-4" strokeWidth={2} />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenCardCheckout(primary.card)}
                    className="relative z-10 w-full py-2.5 px-4 rounded-2xl bg-white/95 hover:bg-white text-zinc-900 font-extrabold text-sm shadow-sm active:scale-[0.98] transition-transform"
                  >
                    Ouvrir {primaryName}
                  </button>
                </div>

                {/* Autres magasins à proximité (jusqu'à 3 au total), chacun dans la couleur de sa carte */}
                {secondary.length > 0 && (
                  <div className="space-y-2">
                    <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 hc-muted">
                      Autres magasins à proximité
                    </p>
                    <div className="space-y-2">
                      {secondary.map((match) => {
                        const matchName = match.card.customName || match.card.brandName;
                        return (
                          <div
                            key={`nearby-${match.card.id}`}
                            role="button"
                            tabIndex={0}
                            onClick={() => handleOpenCardCheckout(match.card)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleOpenCardCheckout(match.card);
                              }
                            }}
                            className="relative overflow-hidden rounded-[20px] p-3.5 text-white card-grain card-rim flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition-transform"
                            style={{
                              background: `linear-gradient(135deg, ${match.card.primaryColor} 0%, ${match.card.secondaryColor} 100%)`,
                              boxShadow: `0 10px 20px -12px ${match.card.primaryColor}80`,
                            }}
                          >
                            <div className="relative z-10 flex items-center gap-3 min-w-0 flex-1">
                              <BrandLogo
                                brandId={match.card.brandId}
                                brandName={match.card.brandName}
                                domain={match.card.domain}
                                size="sm"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-[11px] font-semibold text-white/85 flex items-center gap-1">
                                  <MapPin className="w-3 h-3 shrink-0" strokeWidth={2.2} />
                                  <span>À environ {match.distanceMeters} m</span>
                                </p>
                                <p className="text-sm font-extrabold text-white leading-snug break-words">
                                  {matchName}
                                </p>
                              </div>
                            </div>

                            <div className="relative z-10 flex items-center gap-1.5 shrink-0">
                              <span className="px-3.5 py-2 rounded-xl bg-white/95 text-zinc-900 text-xs font-extrabold shadow-xs">
                                Ouvrir
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDismissedNearbyIds((prev) =>
                                    prev.includes(match.card.id) ? prev : [...prev, match.card.id]
                                  );
                                }}
                                className="w-7 h-7 rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center text-white/85"
                                aria-label={`Masquer ${matchName}`}
                              >
                                <X className="w-3.5 h-3.5" strokeWidth={2} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

        {!Capacitor.isNativePlatform() &&
          !selectionMode &&
          !searchQuery.trim() &&
          activeFilter === 'all' &&
          !pwaBannerDismissed &&
          (deferredInstallPrompt || webPushNeeded) && (
            <div className="p-3.5 rounded-[22px] surface-card hc-surface space-y-2.5">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 flex items-center justify-center shrink-0">
                    {deferredInstallPrompt ? (
                      <Download className="w-4 h-4" strokeWidth={2.2} />
                    ) : (
                      <Bell className="w-4 h-4" strokeWidth={2.2} />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-zinc-900 dark:text-white leading-snug">
                      {deferredInstallPrompt
                        ? 'Installer Mes Cartes sur l’écran d’accueil'
                        : 'Activer les notifications'}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 hc-muted mt-0.5 leading-snug">
                      {deferredInstallPrompt && webPushNeeded
                        ? 'Accès plein écran hors-ligne en caisse et réception des messages sur ce téléphone.'
                        : deferredInstallPrompt
                          ? 'Accès direct en plein écran, utilisable hors-ligne en magasin.'
                          : 'Pour recevoir les rappels et messages importants directement sur ce téléphone.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPwaBannerDismissed(true);
                    try {
                      localStorage.setItem('mescartes_pwa_banner_dismissed', '1');
                    } catch {
                    }
                  }}
                  className="w-7 h-7 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-500 shrink-0"
                  aria-label="Masquer"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={2} />
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {deferredInstallPrompt && (
                  <button
                    type="button"
                    onClick={async () => {
                      const promptEvent = deferredInstallPrompt;
                      setDeferredInstallPrompt(null);
                      await promptEvent.prompt();
                      await promptEvent.userChoice.catch(() => {});
                    }}
                    className={`flex-1 min-w-[160px] py-2.5 px-3.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition-transform ${accent.primaryBtn}`}
                  >
                    <Download className="w-3.5 h-3.5" strokeWidth={2.2} />
                    Installer l’application
                  </button>
                )}

                {webPushNeeded && (
                  <button
                    type="button"
                    disabled={webPushBusy}
                    onClick={async () => {
                      setWebPushBusy(true);
                      const res = await WebPushService.subscribe();
                      setWebPushBusy(false);
                      if (res.ok || WebPushService.getPermissionState() === 'denied') {
                        setWebPushNeeded(false);
                      }
                    }}
                    className={`flex-1 min-w-[160px] py-2.5 px-3.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-50 active:scale-[0.98] transition-transform ${
                      deferredInstallPrompt
                        ? 'bg-[#F3F1EC] dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white'
                        : accent.primaryBtn
                    }`}
                  >
                    <Bell className="w-3.5 h-3.5" strokeWidth={2.2} />
                    {webPushBusy ? 'Activation...' : 'Activer les notifications'}
                  </button>
                )}
              </div>
            </div>
          )}

        <ChristmasGiftBanner
          accentColor={settings.accentColor}
          forcePreview={previewChristmas}
          forceOpenModal={christmasModalForced}
          hideInlineBanner={selectionMode || searchQuery.trim().length > 0 || activeFilter !== 'all'}
          onClosePreview={() => {
            setPreviewChristmas(false);
            setChristmasModalForced(false);
            if (typeof window !== 'undefined' && window.location.search) {
              window.history.replaceState({}, '', window.location.pathname);
            }
          }}
          onModalClosed={() => {
            setChristmasModalForced(false);
            if (typeof window !== 'undefined' && window.location.search) {
              window.history.replaceState({}, '', window.location.pathname);
            }
            if (previewChristmas && (selectionMode || searchQuery.trim().length > 0 || activeFilter !== 'all')) {
              setPreviewChristmas(false);
            }
          }}
          registerBackHandler={(fn) => {
            christmasBackRef.current = fn;
          }}
        />

        {/* Bandeau discret d'expiration proche */}
        {expiringSoonCards.length > 0 && !selectionMode && !searchQuery.trim() && (
          <button
            type="button"
            onClick={() => handleOpenCardCheckout(expiringSoonCards[0])}
            className="w-full p-3.5 rounded-[20px] bg-amber-50 dark:bg-amber-950/35 border border-amber-300/70 dark:border-amber-800/60 flex items-center justify-between gap-3 text-left shadow-sm active:scale-[0.99] transition-transform"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold text-amber-900 dark:text-amber-200 truncate">
                {expiringSoonCards.length === 1
                  ? `${expiringSoonCards[0].customName || expiringSoonCards[0].brandName} arrive à expiration`
                  : `${expiringSoonCards.length} cartes arrivent à expiration`}
              </p>
              <p className="text-[11px] text-amber-700 dark:text-amber-300/80 truncate mt-0.5">
                Appuyez pour vérifier ou utiliser le solde
              </p>
            </div>
            <span className="px-3 py-1.5 rounded-xl bg-amber-500 text-white text-[11px] font-bold shrink-0 shadow-sm">
              Voir
            </span>
          </button>
        )}

        {/* Section Récemment ouvertes */}
        <AnimatePresence>
          {recentCards.length > 0 && (
            <motion.section
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18 }}
              className="space-y-2.5"
            >
              <div className="flex items-center gap-1.5 px-1">
                <Clock className="w-3.5 h-3.5 text-zinc-400 hc-muted" strokeWidth={2.2} />
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 hc-muted">
                  Récemment ouvertes
                </h2>
              </div>

              <div
                data-horizontal-scroll="true"
                className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1"
              >
                {recentCards.map((card) => (
                  <button
                    key={`recent-${card.id}`}
                    type="button"
                    onClick={() => handleOpenCardCheckout(card)}
                    className="relative flex-1 min-w-[140px] p-3 rounded-[20px] surface-card hc-surface flex items-center gap-2.5 text-left overflow-hidden transition-transform duration-150 active:scale-[0.97]"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 top-0 h-1"
                      style={{
                        background: `linear-gradient(90deg, ${card.primaryColor}, ${card.secondaryColor})`,
                      }}
                    />
                    <BrandLogo brandId={card.brandId} brandName={card.brandName} domain={card.domain} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-white truncate">
                        {card.customName || card.brandName}
                      </p>
                      <p className="text-[10px] font-medium text-zinc-400 dark:text-zinc-500 truncate">
                        Ouvrir
                      </p>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" strokeWidth={2.2} />
                  </button>
                ))}
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Liste / Grille principale */}
        {visibleCards.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="mt-6 p-8 rounded-[28px] surface-card hc-surface text-center"
          >
            <div
              className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-[#F3F1EC] dark:bg-[#111113] border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-300"
              aria-hidden="true"
            >
              <CreditCard className="w-6 h-6" strokeWidth={1.8} />
            </div>

            <h2 className="text-lg font-extrabold text-zinc-900 dark:text-white">
              {searchQuery ? 'Aucun résultat' : 'Aucune carte ici'}
            </h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 hc-muted mt-1 max-w-xs mx-auto leading-relaxed">
              {searchQuery
                ? 'Essayez un autre nom de magasin ou un numéro.'
                : 'Ajoutez votre première carte de fidélité pour l’avoir sous la main en caisse.'}
            </p>
            {!searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setEditingCard(null);
                  setAddModalOpen(true);
                }}
                className={`mt-5 inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl font-bold text-sm shadow-md active:scale-95 transition-transform ${accent.primaryBtn}`}
              >
                <Plus className="w-4 h-4" strokeWidth={2.4} />
                Ajouter une carte
              </button>
            )}
          </motion.div>
        ) : (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2 px-1">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 hc-muted">
                {recentCards.length > 0 ? 'Toutes les cartes' : 'Vos cartes'}
              </h2>

              {!selectionMode && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCycleLayoutMode}
                    className="w-8 h-8 rounded-xl surface-card hc-surface text-zinc-600 dark:text-zinc-300 flex items-center justify-center active:scale-95 transition-transform"
                    aria-label="Changer la disposition des cartes"
                    title="Disposition (Cartes / Grille / Liste)"
                  >
                    {layoutMode === 'cards' ? (
                      <Rows3 className="w-3.5 h-3.5" strokeWidth={2} />
                    ) : layoutMode === 'grid' ? (
                      <LayoutGrid className="w-3.5 h-3.5" strokeWidth={2} />
                    ) : (
                      <List className="w-3.5 h-3.5" strokeWidth={2} />
                    )}
                  </button>

                  {visibleCards.length >= 2 && (
                    <button
                      type="button"
                      onClick={handleCycleSortMode}
                      className="inline-flex items-center gap-1 px-2.5 h-8 rounded-xl surface-card hc-surface text-[11px] font-bold text-zinc-600 dark:text-zinc-300 active:scale-95 transition-transform"
                    >
                      <ArrowUpDown className="w-3 h-3" strokeWidth={2.2} />
                      {SORT_LABELS[settings.sortMode || 'default']}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div
              className={
                layoutMode === 'compact'
                  ? 'flex flex-col gap-2.5'
                  : layoutMode === 'grid'
                    ? 'grid grid-cols-2 sm:grid-cols-3 gap-3'
                    : 'grid grid-cols-1 sm:grid-cols-2 gap-4'
              }
            >
              {visibleCards.map((card, index) => {
                const folderNames = getCardFolderIds(card)
                  .map((id) => folderMap[id]?.name)
                  .filter((n): n is string => Boolean(n));
                return (
                  <LoyaltyCardItem
                    key={card.id}
                    card={card}
                    folderNames={folderNames}
                    index={index}
                    layoutMode={layoutMode}
                    highContrast={settings.highContrast}
                    largeText={settings.largeText}
                    selectionMode={selectionMode}
                    isSelected={selectedCardIds.includes(card.id)}
                    onOpen={handleOpenCardCheckout}
                    onLongPress={handleLongPressCard}
                    onToggleSelect={handleToggleCardSelection}
                    onToggleFavorite={handleToggleFavorite}
                  />
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* Dock inférieur flottant pleine largeur */}
      <div className="fixed bottom-0 inset-x-0 z-30 pointer-events-none safe-bottom">
        <div className="max-w-3xl mx-auto px-3 pb-2 pt-1">
          <div className="pointer-events-auto rounded-[24px] dock-surface hc-surface backdrop-blur-xl p-2">
            {selectionMode ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCardIds([]);
                    setConfirmBulkDelete(false);
                  }}
                  className="h-11 px-3.5 rounded-[16px] bg-[#F3F1EC] dark:bg-[#111113] text-zinc-700 dark:text-zinc-200 text-xs font-bold flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
                >
                  <X className="w-4 h-4" strokeWidth={2.2} />
                  Annuler
                </button>

                <button
                  type="button"
                  onClick={() => setBulkCategoryOpen(true)}
                  className={`flex-1 h-11 px-3 rounded-[16px] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-transform ${accent.primaryBtn}`}
                >
                  <FolderPlus className="w-4 h-4" strokeWidth={2} />
                  Catégories
                </button>

                <button
                  type="button"
                  onClick={handleBulkDelete}
                  className={`h-11 px-3.5 rounded-[16px] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 shrink-0 active:scale-95 transition-colors ${
                    confirmBulkDelete
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-200/80 dark:border-rose-800/60'
                  }`}
                >
                  <Trash2 className="w-4 h-4" strokeWidth={2} />
                  {confirmBulkDelete
                    ? `Valider (${selectedCardIds.length})`
                    : `Suppr. (${selectedCardIds.length})`}
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    HapticService.tap(settings.hapticIntensity);
                    setDrawerOpen(true);
                  }}
                  className="w-11 h-11 rounded-[16px] bg-[#F3F1EC] dark:bg-[#111113] flex items-center justify-center text-zinc-800 dark:text-zinc-100 shrink-0 active:scale-95 transition-transform"
                  aria-label="Ouvrir le menu et les catégories"
                >
                  <Menu className="w-5 h-5" strokeWidth={2} />
                </button>

                <div className="relative flex-1 min-w-0">
                  <Search
                    className="w-4 h-4 text-zinc-400 hc-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    strokeWidth={2}
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Rechercher..."
                    className={`w-full h-11 pl-10 pr-8 rounded-[16px] bg-[#F3F1EC] dark:bg-[#111113] text-sm font-semibold text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 ${accent.ring}`}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="w-6 h-6 rounded-full bg-zinc-300/80 dark:bg-zinc-700 flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-700 dark:text-zinc-200"
                      aria-label="Effacer la recherche"
                    >
                      <X className="w-3.5 h-3.5" strokeWidth={2.2} />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    HapticService.tap(settings.hapticIntensity);
                    setEditingCard(null);
                    setAddModalOpen(true);
                  }}
                  className={`h-11 px-4 sm:px-5 rounded-[16px] font-bold text-sm shadow-sm flex items-center justify-center gap-1.5 shrink-0 active:scale-95 transition-transform ${accent.primaryBtn}`}
                >
                  <Plus className="w-4 h-4" strokeWidth={2.4} />
                  <span>Ajouter</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tiroir de navigation gauche (toujours monté pour ouverture instantanée) */}
      <NavigationDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        folders={folders}
        activeFilter={activeFilter}
        onSelectFilter={handleSelectFilter}
        totalCardsCount={cards.length}
        favoritesCount={favoritesCount}
        accentColor={settings.accentColor}
        userName={settings.userName}
        cardCountsByFolder={cardCountsByFolder}
        onSaveFolder={handleSaveFolder}
        onReorderFolders={handleReorderFolders}
        onDeleteFolder={handleDeleteFolder}
        onOpenSettings={() => setSettingsModalOpen(true)}
      />

      {/* Mode Caisse */}
      <Suspense fallback={null}>
        <AnimatePresence>
          {checkoutCard && (
            <CardCheckoutModal
              card={checkoutCard}
              folders={getCardFolderIds(checkoutCard)
                .map((id) => folderMap[id])
                .filter((f): f is CardFolder => Boolean(f))}
              settings={settings}
              hasMultipleCards={visibleCards.length > 1}
              onStepCard={handleStepCheckoutCard}
              registerBackHandler={(fn) => {
                checkoutBackRef.current = fn;
              }}
              onClose={handleCloseCheckout}
              onEdit={(card) => {
                setCheckoutCard(null);
                setEditingCard(card);
                setAddModalOpen(true);
              }}
              onQuickSave={handleSaveCard}
              onDelete={handleDeleteCard}
              onToggleFavorite={(card) => handleToggleFavorite(card)}
            />
          )}
        </AnimatePresence>
      </Suspense>

      {/* Ajout / Édition de carte */}
      <Suspense fallback={null}>
        <AnimatePresence>
          {addModalOpen && (
            <AddCardModal
              folders={folders}
              editingCard={editingCard}
              defaultFolderId={
                typeof activeFilter === 'object' && activeFilter.type === 'folder'
                  ? activeFilter.folderId
                  : undefined
              }
              registerBackHandler={(fn) => {
                addModalBackRef.current = fn;
              }}
              onSave={handleSaveCard}
              onCreateFolder={handleSaveFolder}
              onClose={() => {
                setAddModalOpen(false);
                setEditingCard(null);
              }}
            />
          )}
        </AnimatePresence>
      </Suspense>

      {/* Catégories en lot (Mode Sélection) */}
      <Suspense fallback={null}>
        <AnimatePresence>
          {bulkCategoryOpen && selectionMode && (
            <BulkCategoryModal
              selectedCards={cards.filter((c) => selectedCardIds.includes(c.id))}
              folders={folders}
              onApply={handleBulkApplyFolders}
              onCreateFolder={handleSaveFolder}
              onClose={() => setBulkCategoryOpen(false)}
            />
          )}
        </AnimatePresence>
      </Suspense>

      {/* Paramètres */}
      <Suspense fallback={null}>
        <AnimatePresence>
          {settingsModalOpen && (
            <SettingsModal
              settings={settings}
              cards={cards}
              onUpdateSettings={handleUpdateSettings}
              onToggleWidgetPin={handleToggleWidgetPin}
              onSetMainWidgetCard={handleSetMainWidgetCard}
              onUpdateFound={(upd) => {
                setSettingsModalOpen(false);
                setAvailableUpdate(upd);
              }}
              onDataImported={async () => {
                await reloadDatabase();
              }}
              onClose={() => setSettingsModalOpen(false)}
            />
          )}
        </AnimatePresence>
      </Suspense>

      {/* Écran de verrouillage global */}
      <Suspense fallback={null}>
        <AnimatePresence>
          {appLocked && (
            <SecurityLockModal
              mode="unlock-app"
              settings={settings}
              onPinConfigured={async (hash, salt, length, recoveryHash, recoverySalt) => {
                await handleUpdateSettings({
                  ...settings,
                  pinHash: hash,
                  pinSalt: salt,
                  pinLength: length,
                  recoveryCodeHash: recoveryHash,
                  recoveryCodeSalt: recoverySalt,
                  lockOnStartup: true,
                });
              }}
              onUnlock={() => setAppLocked(false)}
            />
          )}
        </AnimatePresence>
      </Suspense>

      {/* Verrouillage dossier privé */}
      <Suspense fallback={null}>
        <AnimatePresence>
          {pendingPrivateFolderId && (
            <SecurityLockModal
              mode="unlock-private"
              settings={settings}
              onCancel={() => setPendingPrivateFolderId(null)}
              onPinConfigured={async (hash, salt, length, recoveryHash, recoverySalt) => {
                await handleUpdateSettings({
                  ...settings,
                  pinHash: hash,
                  pinSalt: salt,
                  pinLength: length,
                  recoveryCodeHash: recoveryHash,
                  recoveryCodeSalt: recoverySalt,
                  lockOnStartup: true,
                });
              }}
              onUnlock={() => {
                setUnlockedPrivateFolders((prev) => ({
                  ...prev,
                  [pendingPrivateFolderId]: true,
                }));
                setActiveFilter({ type: 'folder', folderId: pendingPrivateFolderId });
                setPendingPrivateFolderId(null);
              }}
            />
          )}
        </AnimatePresence>
      </Suspense>

      {/* Pop-up de mise à jour GitHub (OTA instantanée ou APK) */}
      <Suspense fallback={null}>
        <AnimatePresence>
          {availableUpdate && (
            <UpdatePromptModal
              update={availableUpdate}
              accentColor={settings.accentColor}
              onDismiss={() => {
                UpdateService.dismissForSession(availableUpdate.version);
                setAvailableUpdate(null);
              }}
            />
          )}
        </AnimatePresence>
      </Suspense>
    </div>
  );
}

export default App;
