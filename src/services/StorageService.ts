import Dexie, { type Table } from 'dexie';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import {
  AppSettings,
  BackupPayload,
  CachedBrandLogo,
  CardFolder,
  LoyaltyCard,
  getCardFolderIds,
} from '../types';

const SETTINGS_KEY = 'mescartes_settings_v2';
const AUTOBACKUP_KEY = 'mescartes_autobackup_v1';

interface AutoBackupMirror {
  version: number;
  updatedAt: number;
  folders: CardFolder[];
  cards: LoyaltyCard[];
  security?: {
    lockOnStartup: boolean;
    lockScope: AppSettings['lockScope'];
    biometricEnabled: boolean;
    pinLength: 4 | 6;
    pinHash: string | null;
    pinSalt: string | null;
    recoveryCodeHash?: string | null;
    recoveryCodeSalt?: string | null;
  };
}

function stripBase64FromCard(card: LoyaltyCard): LoyaltyCard {
  const cleaned: LoyaltyCard = { ...card };
  if (cleaned.domain && cleaned.domain.startsWith('data:image/')) {
    cleaned.domain = '';
  }
  if (cleaned.notes && cleaned.notes.includes('data:image/')) {
    cleaned.notes = cleaned.notes.replace(/data:image\/[^\s]+/g, '').trim() || undefined;
  }
  if (Array.isArray(cleaned.locations)) {
    cleaned.locations = cleaned.locations
      .filter((loc) => Number.isFinite(loc.lat) && Number.isFinite(loc.lng))
      .map((loc) => ({
        lat: loc.lat,
        lng: loc.lng,
        ...(loc.label ? { label: loc.label.slice(0, 80) } : {}),
      }));
  }
  return cleaned;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'auto',
  accentColor: 'slate',
  userName: '',
  cardLayout: 'cards',
  showCategoryBar: true,
  largeText: false,
  highContrast: false,
  defaultCheckoutOrientation: 'landscape',
  autoLandscape: true,
  forceLandscapeCheckout: true,
  lockAppLandscape: false,
  autoMaxBrightness: true,
  keepAwake: true,
  autoDetectStore: true,
  hapticIntensity: 'off',
  hapticFeedback: false,
  hapticMigrated: true,
  sortMode: 'default',
  lockOnStartup: true,
  lockScope: 'app',
  biometricEnabled: true,
  pinLength: 4,
  pinHash: null,
  pinSalt: null,
  recoveryCodeHash: null,
  recoveryCodeSalt: null,
};

export const DEFAULT_FOLDERS: CardFolder[] = [
  {
    id: 'folder-supermarches',
    name: 'Supermarchés',
    color: '#2563EB',
    icon: 'shopping-cart',
    order: 1,
    createdAt: 1700000000000,
  },
  {
    id: 'folder-bricolage',
    name: 'Bricolage & Maison',
    color: '#16A34A',
    icon: 'hammer',
    order: 2,
    createdAt: 1700000000001,
  },
  {
    id: 'folder-sport',
    name: 'Sport & Loisirs',
    color: '#0284C7',
    icon: 'dumbbell',
    order: 3,
    createdAt: 1700000000002,
  },
  {
    id: 'folder-mode',
    name: 'Mode & Beauté',
    color: '#DB2777',
    icon: 'sparkles',
    order: 4,
    createdAt: 1700000000003,
  },
  {
    id: 'folder-auto',
    name: 'Auto & Services',
    color: '#EA580C',
    icon: 'car',
    order: 5,
    createdAt: 1700000000004,
  },
  {
    id: 'folder-prive',
    name: 'Dossier Privé',
    color: '#4F46E5',
    icon: 'lock',
    isPrivate: true,
    order: 6,
    createdAt: 1700000000005,
  },
];

class MesCartesDatabase extends Dexie {
  cards!: Table<LoyaltyCard, string>;
  folders!: Table<CardFolder, string>;
  logoCache!: Table<CachedBrandLogo, string>;

  constructor() {
    super('MesCartesWalletDB');
    this.version(1).stores({
      cards: 'id, brandId, folderId, isFavorite, isPinnedWidget, updatedAt',
      folders: 'id, order, isPrivate',
      logoCache: 'domain, updatedAt',
    });
  }
}

export const db = new MesCartesDatabase();

class StorageServiceImpl {
  async initialize(): Promise<{
    cards: LoyaltyCard[];
    folders: CardFolder[];
    settings: AppSettings;
  }> {
    let settings = await this.loadSettings();

    const existingCardCount = await db.cards.count();
    const existingFolderCount = await db.folders.count();

    // Restauration transparente depuis le miroir Android Auto Backup (Preferences)
    if (existingCardCount === 0) {
      try {
        const { value } = await Preferences.get({ key: AUTOBACKUP_KEY });
        if (value) {
          const mirror = JSON.parse(value) as Partial<AutoBackupMirror>;
          if (mirror && Array.isArray(mirror.cards) && mirror.cards.length > 0) {
            await db.transaction('rw', db.folders, db.cards, async () => {
              if (Array.isArray(mirror.folders) && mirror.folders.length > 0) {
                await db.folders.bulkPut(mirror.folders);
              }
              await db.cards.bulkPut(mirror.cards!);
            });
          } else if (
            existingFolderCount === 0 &&
            mirror &&
            Array.isArray(mirror.folders) &&
            mirror.folders.length > 0
          ) {
            await db.folders.bulkPut(mirror.folders);
          }

          if (mirror?.security) {
            const nextSettings: AppSettings = {
              ...settings,
              lockOnStartup:
                typeof mirror.security.lockOnStartup === 'boolean'
                  ? mirror.security.lockOnStartup
                  : settings.lockOnStartup,
              lockScope: mirror.security.lockScope || settings.lockScope,
              biometricEnabled:
                typeof mirror.security.biometricEnabled === 'boolean'
                  ? mirror.security.biometricEnabled
                  : settings.biometricEnabled,
              pinLength: mirror.security.pinLength || settings.pinLength,
              pinHash: settings.pinHash ?? mirror.security.pinHash ?? null,
              pinSalt: settings.pinSalt ?? mirror.security.pinSalt ?? null,
              recoveryCodeHash:
                settings.recoveryCodeHash ?? mirror.security.recoveryCodeHash ?? null,
              recoveryCodeSalt:
                settings.recoveryCodeSalt ?? mirror.security.recoveryCodeSalt ?? null,
            };
            settings = nextSettings;
            await Preferences.set({
              key: SETTINGS_KEY,
              value: JSON.stringify(nextSettings),
            });
          }
        }
      } catch {
        // Miroir absent ou illisible : initialisation standard
      }
    }

    const folderCount = await db.folders.count();
    if (folderCount === 0) {
      await db.folders.bulkPut(DEFAULT_FOLDERS);
    }

    const [cards, folders] = await Promise.all([this.getCards(), this.getFolders()]);
    if (cards.length > 0 || folders.length > 0) {
      this.syncAutoBackupMirror(settings).catch(() => {});
    }
    return { cards, folders, settings };
  }

  private async syncAutoBackupMirror(overrideSettings?: AppSettings): Promise<void> {
    const [cards, folders, settings] = await Promise.all([
      this.getCards(),
      this.getFolders(),
      overrideSettings ? Promise.resolve(overrideSettings) : this.loadSettings(),
    ]);

    const payload: AutoBackupMirror = {
      version: 1,
      updatedAt: Date.now(),
      folders: folders.map((f) => ({ ...f })),
      cards: cards.map(stripBase64FromCard),
      security: {
        lockOnStartup: settings.lockOnStartup,
        lockScope: settings.lockScope,
        biometricEnabled: settings.biometricEnabled,
        pinLength: settings.pinLength,
        pinHash: settings.pinHash,
        pinSalt: settings.pinSalt,
        recoveryCodeHash: settings.recoveryCodeHash,
        recoveryCodeSalt: settings.recoveryCodeSalt,
      },
    };

    await Preferences.set({
      key: AUTOBACKUP_KEY,
      value: JSON.stringify(payload),
    });
  }

  async getAutoBackupInfo(): Promise<{ updatedAt: number; cardsCount: number } | null> {
    try {
      const { value } = await Preferences.get({ key: AUTOBACKUP_KEY });
      if (!value) return null;
      const mirror = JSON.parse(value) as Partial<AutoBackupMirror>;
      if (!mirror || !Array.isArray(mirror.cards)) return null;
      return {
        updatedAt: mirror.updatedAt || Date.now(),
        cardsCount: mirror.cards.length,
      };
    } catch {
      return null;
    }
  }

  async loadSettings(): Promise<AppSettings> {
    try {
      const { value } = await Preferences.get({ key: SETTINGS_KEY });
      if (!value) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(value) as Partial<AppSettings>;
      const merged: AppSettings = { ...DEFAULT_SETTINGS, ...parsed };
      let needsSave = false;

      if (parsed.hapticMigrated !== true) {
        merged.hapticFeedback = false;
        merged.hapticIntensity = 'off';
        merged.hapticMigrated = true;
        needsSave = true;
      } else if (!parsed.hapticIntensity) {
        merged.hapticIntensity = parsed.hapticFeedback ? 'subtle' : 'off';
        needsSave = true;
      }

      if (!parsed.defaultCheckoutOrientation) {
        merged.defaultCheckoutOrientation =
          parsed.autoLandscape === false ? 'portrait' : 'landscape';
        needsSave = true;
      }

      if (needsSave) {
        await this.saveSettings(merged);
      }
      return merged;
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    await Preferences.set({
      key: SETTINGS_KEY,
      value: JSON.stringify(settings),
    });
    this.syncAutoBackupMirror(settings).catch(() => {});
  }

  async getCards(): Promise<LoyaltyCard[]> {
    const list = await db.cards.toArray();
    return list.sort((a, b) => {
      if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });
  }

  async saveCard(card: LoyaltyCard): Promise<void> {
    await db.cards.put(card);
    this.syncAutoBackupMirror().catch(() => {});
  }

  async deleteCard(cardId: string): Promise<void> {
    await db.cards.delete(cardId);
    this.syncAutoBackupMirror().catch(() => {});
  }

  async bulkDeleteCards(cardIds: string[]): Promise<void> {
    if (cardIds.length === 0) return;
    await db.cards.bulkDelete(cardIds);
    this.syncAutoBackupMirror().catch(() => {});
  }

  async bulkUpdateCardsFolders(
    cardIds: string[],
    addFolderIds: string[],
    removeFolderIds: string[]
  ): Promise<void> {
    if (cardIds.length === 0) return;
    await db.transaction('rw', db.cards, async () => {
      const targets = (await db.cards.bulkGet(cardIds)).filter(
        (c): c is LoyaltyCard => Boolean(c)
      );
      const now = Date.now();
      const updated = targets.map((card) => {
        const current = new Set(getCardFolderIds(card));
        removeFolderIds.forEach((id) => current.delete(id));
        addFolderIds.forEach((id) => current.add(id));
        const nextIds = Array.from(current);
        return {
          ...card,
          folderId: nextIds[0] || '',
          folderIds: nextIds,
          updatedAt: now,
        };
      });
      await db.cards.bulkPut(updated);
    });
    this.syncAutoBackupMirror().catch(() => {});
  }

  async incrementCardUsage(cardId: string): Promise<LoyaltyCard | undefined> {
    const card = await db.cards.get(cardId);
    if (!card) return undefined;
    const updated: LoyaltyCard = {
      ...card,
      usageCount: (card.usageCount || 0) + 1,
      lastUsedAt: Date.now(),
    };
    await db.cards.put(updated);
    return updated;
  }

  async removeCardLocation(cardId: string, locationIndex: number): Promise<void> {
    const card = await db.cards.get(cardId);
    if (!card || !Array.isArray(card.locations)) return;
    const nextLocations = card.locations.filter((_, idx) => idx !== locationIndex);
    await db.cards.put({
      ...card,
      locations: nextLocations.length > 0 ? nextLocations : undefined,
      updatedAt: Date.now(),
    });
    this.syncAutoBackupMirror().catch(() => {});
  }

  async clearAllCardLocations(): Promise<number> {
    let removedCount = 0;
    await db.transaction('rw', db.cards, async () => {
      const allCards = await db.cards.toArray();
      const now = Date.now();
      const targets = allCards.filter((c) => Array.isArray(c.locations) && c.locations.length > 0);
      if (targets.length === 0) return;
      removedCount = targets.reduce((sum, c) => sum + (c.locations?.length || 0), 0);
      await db.cards.bulkPut(
        targets.map((c) => ({
          ...c,
          locations: undefined,
          updatedAt: now,
        }))
      );
    });
    if (removedCount > 0) {
      this.syncAutoBackupMirror().catch(() => {});
    }
    return removedCount;
  }

  async getFolders(): Promise<CardFolder[]> {
    const list = await db.folders.toArray();
    return list.sort((a, b) => a.order - b.order);
  }

  async saveFolder(folder: CardFolder): Promise<void> {
    await db.folders.put(folder);
    this.syncAutoBackupMirror().catch(() => {});
  }

  async reorderFolders(orderedFolders: CardFolder[]): Promise<void> {
    const updated = orderedFolders.map((folder, index) => ({
      ...folder,
      order: index + 1,
    }));
    await db.folders.bulkPut(updated);
    this.syncAutoBackupMirror().catch(() => {});
  }

  async deleteFolder(folderId: string): Promise<void> {
    const remaining = (await this.getFolders()).filter((f) => f.id !== folderId);
    const fallbackFolderId = remaining[0]?.id || 'folder-supermarches';
    const allCards = await db.cards.toArray();
    const affected = allCards.filter((c) => getCardFolderIds(c).includes(folderId));
    if (affected.length > 0) {
      await db.cards.bulkPut(
        affected.map((c) => {
          const nextIds = getCardFolderIds(c).filter((id) => id !== folderId);
          const resolvedIds = nextIds.length > 0 ? nextIds : [fallbackFolderId];
          return {
            ...c,
            folderId: resolvedIds[0],
            folderIds: resolvedIds,
            updatedAt: Date.now(),
          };
        })
      );
    }
    await db.folders.delete(folderId);
    this.syncAutoBackupMirror().catch(() => {});
  }

  async exportBackup(): Promise<{ fileName: string; shared: boolean }> {
    const [cards, folders] = await Promise.all([this.getCards(), this.getFolders()]);

    const payload: BackupPayload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      app: 'Mes Cartes — © Louis Martignon (@louismrtg)',
      folders,
      cards,
    };

    const json = JSON.stringify(payload, null, 2);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const fileName = `mes-cartes-sauvegarde-${dateStamp}.json`;

    if (Capacitor.isNativePlatform()) {
      const writeResult = await Filesystem.writeFile({
        path: fileName,
        data: json,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });

      await Share.share({
        title: 'Sauvegarde Mes Cartes',
        text: `Sauvegarde de ${cards.length} carte(s) (${dateStamp})`,
        url: writeResult.uri,
        dialogTitle: 'Exporter la sauvegarde Mes Cartes',
      });
      return { fileName, shared: true };
    }

    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    return { fileName, shared: false };
  }

  async importBackup(jsonContent: string): Promise<{ cardsCount: number; foldersCount: number }> {
    const parsed = JSON.parse(jsonContent) as Partial<BackupPayload>;
    if (!parsed || !Array.isArray(parsed.cards) || !Array.isArray(parsed.folders)) {
      throw new Error('Fichier de sauvegarde invalide ou incompatible.');
    }

    await db.transaction('rw', db.folders, db.cards, async () => {
      if (parsed.folders && parsed.folders.length > 0) {
        await db.folders.bulkPut(parsed.folders);
      }
      if (parsed.cards && parsed.cards.length > 0) {
        await db.cards.bulkPut(parsed.cards);
      }
    });

    this.syncAutoBackupMirror().catch(() => {});

    return {
      cardsCount: parsed.cards.length,
      foldersCount: parsed.folders.length,
    };
  }
}

export const StorageService = new StorageServiceImpl();
