import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import {
  ArrowUpDown,
  Check,
  Clock,
  CreditCard,
  FolderPlus,
  LayoutGrid,
  List,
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
import { getAccent } from './utils/accentTheme';
import { LoyaltyCardItem } from './components/LoyaltyCardItem';
import { BrandLogo } from './components/BrandLogo';

const NavigationDrawer = lazy(() =>
  import('./components/NavigationDrawer').then((m) => ({ default: m.NavigationDrawer }))
);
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

function getTimeGreeting(userName?: string): string {
  const hour = new Date().getHours();
  const base = hour >= 5 && hour < 18 ? 'Bonjour' : 'Bonsoir';
  const cleanName = userName?.trim();
  return cleanName ? `${base} ${cleanName}` : base;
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
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<LoyaltyCard | null>(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);

  // Sélection multiple (appui long)
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [bulkCategoryOpen, setBulkCategoryOpen] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  const [appLocked, setAppLocked] = useState(false);
  const [unlockedPrivateFolders, setUnlockedPrivateFolders] = useState<Record<string, boolean>>({});
  const [pendingPrivateFolderId, setPendingPrivateFolderId] = useState<string | null>(null);
  const [availableUpdate, setAvailableUpdate] = useState<AvailableUpdate | null>(null);

  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const backgroundTimestampRef = useRef<number | null>(null);
  const addModalBackRef = useRef<(() => boolean) | null>(null);
  const checkoutBackRef = useRef<(() => boolean) | null>(null);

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

  // Verrouillage automatique après 30 secondes en arrière-plan
  useEffect(() => {
    const handleBackground = () => {
      backgroundTimestampRef.current = Date.now();
    };

    const handleForeground = async () => {
      const leftAt = backgroundTimestampRef.current;
      backgroundTimestampRef.current = null;
      if (!leftAt) return;
      if (Date.now() - leftAt >= 30_000) {
        setUnlockedPrivateFolders({});
        if (settings.lockOnStartup && settings.lockScope === 'app') {
          const hasSecurity = await canLockDevice(settings);
          if (hasSecurity) {
            setAppLocked(true);
          }
        }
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
  }, [settings, canLockDevice]);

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

  // Deep-links depuis les Widgets Android (mescartes://card/<id>)
  useEffect(() => {
    if (loading) return;
    return WidgetService.subscribeDeepLinks((cardId) => {
      const target = cards.find((c) => c.id === cardId);
      if (target) {
        setCheckoutCard(target);
      }
    });
  }, [loading, cards]);

  useEffect(() => {
    if (!loading) {
      WidgetService.syncPinnedCards(cards);
    }
  }, [cards, loading]);

  // Vérification silencieuse d'une mise à jour GitHub (OTA instantanée ou APK) au lancement
  useEffect(() => {
    if (loading || appLocked) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const result = await UpdateService.checkForUpdate();
      if (cancelled) return;
      if (
        result.status === 'available' &&
        !UpdateService.isDismissedForSession(result.update.version)
      ) {
        setAvailableUpdate(result.update);
      }
    }, 1200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [loading, appLocked]);

  const folderMap = useMemo(() => {
    const map: Record<string, CardFolder> = {};
    folders.forEach((f) => {
      map[f.id] = f;
    });
    return map;
  }, [folders]);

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

      if (activeFilter === 'all' && hasLockedPrivateFolder && !q) {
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
    if (mode === 'default') return filtered;

    return [...filtered].sort((a, b) => {
      if (mode === 'recent') {
        return (b.lastUsedAt || 0) - (a.lastUsedAt || 0);
      }
      if (mode === 'most_used') {
        return (b.usageCount || 0) - (a.usageCount || 0);
      }
      return (a.customName || a.brandName).localeCompare(b.customName || b.brandName, 'fr');
    });
  }, [cards, folderMap, activeFilter, searchQuery, unlockedPrivateFolders, settings.sortMode]);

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
      const updated = await StorageService.incrementCardUsage(card.id);
      if (updated) {
        setCards((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        setCheckoutCard(updated);
      } else {
        setCheckoutCard(card);
      }
    },
    [settings.hapticIntensity]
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

  // Glissement tactile gauche -> droite fiable pour ouvrir le tiroir latéral
  const handleTouchStart = (e: React.TouchEvent) => {
    if (
      drawerOpen ||
      selectionMode ||
      checkoutCard ||
      addModalOpen ||
      settingsModalOpen ||
      bulkCategoryOpen ||
      e.touches.length !== 1
    ) {
      swipeStartRef.current = null;
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-horizontal-scroll="true"]')) {
      swipeStartRef.current = null;
      return;
    }
    const t = e.touches[0];
    swipeStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!swipeStartRef.current || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - swipeStartRef.current.x;
    const dy = Math.abs(t.clientY - swipeStartRef.current.y);

    // Si l'utilisateur défile verticalement, annule la détection de swipe latéral
    if (dy > 28 && dy > Math.abs(dx)) {
      swipeStartRef.current = null;
      return;
    }

    const fromLeftZone = swipeStartRef.current.x <= 120;
    const threshold = fromLeftZone ? 50 : 80;
    if (dx > threshold && dx > dy * 1.65) {
      swipeStartRef.current = null;
      HapticService.tap(settings.hapticIntensity);
      setDrawerOpen(true);
    }
  };

  const handleTouchEnd = () => {
    swipeStartRef.current = null;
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

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#0D0E12] text-slate-900 dark:text-white flex items-center justify-center">
        <div className="w-12 h-12 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center animate-pulse">
          <CreditCard className="w-6 h-6" strokeWidth={1.75} />
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative min-h-screen bg-[#F7F8FA] dark:bg-[#0D0E12] text-slate-900 dark:text-slate-50 flex flex-col transition-colors duration-200"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* En-tête sobre */}
      <header className="relative z-10 max-w-3xl w-full mx-auto px-5 pt-4 pb-2 safe-top">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight truncate">
              {headerInfo.title}
            </h1>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400 hc-muted mt-0.5">
              {headerInfo.subtitle}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 pt-1">
            {selectionMode ? (
              <button
                type="button"
                onClick={handleSelectAllVisible}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold shadow-sm active:scale-95 transition-transform ${accent.primaryBtn}`}
              >
                <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                Tout cocher
              </button>
            ) : (
              activeFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => handleSelectFilter('all')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white dark:bg-[#16181F] hc-surface border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 shadow-sm active:scale-95 transition-transform"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={2} />
                  Toutes
                </button>
              )
            )}
          </div>
        </div>

        {/* Barre rapide de catégories sur l'accueil */}
        {settings.showCategoryBar !== false && !selectionMode && cards.length > 0 && (
          <div
            data-horizontal-scroll="true"
            className="mt-3 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
          >
            <button
              type="button"
              onClick={() => handleSelectFilter('all')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap transition-colors shrink-0 ${
                isFilterActive('all')
                  ? accent.activePill
                  : 'bg-white dark:bg-[#16181F] hc-surface text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-800'
              }`}
            >
              Toutes
            </button>

            {favoritesCount > 0 && (
              <button
                type="button"
                onClick={() => handleSelectFilter('favorites')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap inline-flex items-center gap-1.5 transition-colors shrink-0 ${
                  isFilterActive('favorites')
                    ? accent.activePill
                    : 'bg-white dark:bg-[#16181F] hc-surface text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-800'
                }`}
              >
                <Star className="w-3 h-3" strokeWidth={2} />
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
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap inline-flex items-center gap-1.5 transition-colors shrink-0 ${
                      active
                        ? accent.activePill
                        : 'bg-white dark:bg-[#16181F] hc-surface text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-800'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: active ? 'currentColor' : folder.color }}
                    />
                    {folder.name}
                  </button>
                );
              })}
          </div>
        )}
      </header>

      {/* Portefeuille */}
      <main className="relative z-10 flex-1 max-w-3xl w-full mx-auto px-5 pt-2 pb-28 space-y-5">
        {/* Bandeau discret d'expiration proche */}
        {expiringSoonCards.length > 0 && !selectionMode && !searchQuery.trim() && (
          <button
            type="button"
            onClick={() => handleOpenCardCheckout(expiringSoonCards[0])}
            className="w-full p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 flex items-center justify-between gap-3 text-left active:scale-[0.99] transition-transform"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold text-amber-800 dark:text-amber-200 truncate">
                {expiringSoonCards.length === 1
                  ? `${expiringSoonCards[0].customName || expiringSoonCards[0].brandName} arrive à expiration`
                  : `${expiringSoonCards.length} cartes arrivent à expiration`}
              </p>
              <p className="text-[11px] text-amber-700/90 dark:text-amber-300/80 truncate">
                Appuyez pour vérifier ou utiliser le solde
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-amber-500 text-white text-[11px] font-bold shrink-0">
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
              className="space-y-2"
            >
              <div className="flex items-center gap-2 px-0.5">
                <Clock className="w-3.5 h-3.5 text-slate-400 hc-muted" strokeWidth={2} />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 hc-muted">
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
                    className="flex-1 min-w-[120px] p-3 rounded-2xl bg-white dark:bg-[#16181F] hc-surface border border-slate-200/80 dark:border-slate-800/80 shadow-sm flex items-center gap-2.5 text-left transition-transform duration-150 active:scale-[0.97]"
                  >
                    <BrandLogo brandName={card.brandName} domain={card.domain} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                        {card.customName || card.brandName}
                      </p>
                      <span
                        className="inline-block mt-1 w-6 h-1 rounded-full"
                        style={{ backgroundColor: card.primaryColor }}
                      />
                    </div>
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
            className="mt-6 p-8 rounded-3xl bg-white dark:bg-[#16181F] hc-surface border border-slate-200/80 dark:border-slate-800/80 text-center shadow-sm"
          >
            <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center">
              <CreditCard className="w-7 h-7" strokeWidth={1.75} />
            </div>

            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {searchQuery ? 'Aucun résultat' : 'Aucune carte ici'}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 hc-muted mt-1 max-w-xs mx-auto leading-relaxed">
              {searchQuery
                ? 'Essayez un autre nom de magasin ou un numéro.'
                : 'Ajoutez une carte pour l’afficher rapidement en caisse.'}
            </p>
            {!searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setEditingCard(null);
                  setAddModalOpen(true);
                }}
                className={`mt-5 inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl font-bold text-sm shadow-sm active:scale-95 transition-transform ${accent.primaryBtn}`}
              >
                <Plus className="w-4 h-4" strokeWidth={2.2} />
                Ajouter une carte
              </button>
            )}
          </motion.div>
        ) : (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 hc-muted">
                {recentCards.length > 0 ? 'Toutes les cartes' : 'Cartes'}
              </h2>

              {!selectionMode && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCycleLayoutMode}
                    className="w-8 h-7 rounded-lg bg-white dark:bg-[#16181F] hc-surface border border-slate-200/80 dark:border-slate-800/80 text-slate-600 dark:text-slate-300 flex items-center justify-center active:scale-95 transition-transform"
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
                      className="inline-flex items-center gap-1 px-2.5 h-7 rounded-lg bg-white dark:bg-[#16181F] hc-surface border border-slate-200/80 dark:border-slate-800/80 text-[11px] font-semibold text-slate-600 dark:text-slate-300 active:scale-95 transition-transform"
                    >
                      <ArrowUpDown className="w-3 h-3" strokeWidth={2} />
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

      {/* Barre inférieure pleine largeur */}
      <div className="fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#12141A]/95 hc-surface backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800/80 shadow-sheet safe-bottom">
        {selectionMode ? (
          <div className="max-w-3xl mx-auto px-3.5 pt-2.5 pb-1 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedCardIds([]);
                setConfirmBulkDelete(false);
              }}
              className="h-12 px-3.5 rounded-2xl bg-[#F7F8FA] dark:bg-[#1B1E27] border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
            >
              <X className="w-4 h-4" strokeWidth={2} />
              Annuler
            </button>

            <button
              type="button"
              onClick={() => setBulkCategoryOpen(true)}
              className={`flex-1 h-12 px-3 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-transform ${accent.primaryBtn}`}
            >
              <FolderPlus className="w-4 h-4" strokeWidth={2} />
              Catégories
            </button>

            <button
              type="button"
              onClick={handleBulkDelete}
              className={`h-12 px-4 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 shrink-0 active:scale-95 transition-colors ${
                confirmBulkDelete
                  ? 'bg-rose-600 text-white'
                  : 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60'
              }`}
            >
              <Trash2 className="w-4 h-4" strokeWidth={2} />
              {confirmBulkDelete
                ? `Confirmer (${selectedCardIds.length})`
                : `Supprimer (${selectedCardIds.length})`}
            </button>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto px-3.5 pt-2.5 pb-1 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                HapticService.tap(settings.hapticIntensity);
                setDrawerOpen(true);
              }}
              className="w-12 h-12 rounded-2xl bg-[#F7F8FA] dark:bg-[#1B1E27] border border-slate-200/80 dark:border-slate-800 flex items-center justify-center text-slate-800 dark:text-slate-100 shrink-0 active:scale-95 transition-transform"
              aria-label="Ouvrir le menu et les catégories"
            >
              <Menu className="w-5 h-5" strokeWidth={1.9} />
            </button>

            <div className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 text-slate-400 hc-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.9}
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher..."
                className={`w-full h-12 pl-10 pr-9 rounded-2xl bg-[#F7F8FA] dark:bg-[#1B1E27] border border-slate-200/80 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 ${accent.ring}`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="w-7 h-7 rounded-full bg-slate-200/80 dark:bg-slate-700 flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-600 dark:text-slate-200"
                  aria-label="Effacer la recherche"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={2} />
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
              className={`h-12 px-4 sm:px-5 rounded-2xl font-bold text-sm shadow-sm flex items-center justify-center gap-1.5 shrink-0 active:scale-95 transition-transform ${accent.primaryBtn}`}
            >
              <Plus className="w-4 h-4" strokeWidth={2.25} />
              <span>Ajouter</span>
            </button>
          </div>
        )}
      </div>

      {/* Tiroir de navigation gauche */}
      <Suspense fallback={null}>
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
      </Suspense>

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
