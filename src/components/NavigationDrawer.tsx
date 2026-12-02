import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CreditCard,
  LayoutGrid,
  Lock,
  Pencil,
  Plus,
  Settings,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { AccentColor, CardFolder, DrawerFilter, FolderIconName } from '../types';
import { getAccent } from '../utils/accentTheme';
import { FOLDER_ICON_OPTIONS, FolderIcon } from './FolderIcon';
import { ToggleSwitch } from './ToggleSwitch';

interface NavigationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  folders: CardFolder[];
  activeFilter: DrawerFilter;
  onSelectFilter: (filter: DrawerFilter) => void;
  totalCardsCount: number;
  favoritesCount: number;
  accentColor?: AccentColor;
  userName?: string;
  cardCountsByFolder: Record<string, number>;
  onSaveFolder: (folder: CardFolder) => Promise<void>;
  onReorderFolders: (ordered: CardFolder[]) => Promise<void>;
  onDeleteFolder: (folderId: string) => Promise<void>;
  onOpenSettings: () => void;
}

const FOLDER_COLORS = [
  '#2563EB',
  '#16A34A',
  '#0284C7',
  '#EA580C',
  '#DC2626',
  '#4F46E5',
  '#DB2777',
  '#0F766E',
  '#B45309',
  '#334155',
];

export const NavigationDrawer: React.FC<NavigationDrawerProps> = ({
  isOpen,
  onClose,
  folders,
  activeFilter,
  onSelectFilter,
  totalCardsCount,
  favoritesCount,
  accentColor,
  userName,
  cardCountsByFolder,
  onSaveFolder,
  onReorderFolders,
  onDeleteFolder,
  onOpenSettings,
}) => {
  const [editingFolder, setEditingFolder] = useState<Partial<CardFolder> | null>(null);
  const [isManageMode, setIsManageMode] = useState(false);
  const touchCloseStartRef = useRef<{ x: number; y: number } | null>(null);
  const accent = getAccent(accentColor);

  useEffect(() => {
    if (!isOpen) {
      setEditingFolder(null);
      setIsManageMode(false);
    }
  }, [isOpen]);

  const isSelected = (filter: DrawerFilter) => {
    if (typeof filter === 'string' && typeof activeFilter === 'string') {
      return filter === activeFilter;
    }
    if (
      typeof filter === 'object' &&
      typeof activeFilter === 'object' &&
      filter.type === 'folder' &&
      activeFilter.type === 'folder'
    ) {
      return filter.folderId === activeFilter.folderId;
    }
    return false;
  };

  const handleSelect = (filter: DrawerFilter) => {
    onSelectFilter(filter);
    onClose();
  };

  const startCreateFolder = () => {
    setEditingFolder({
      id: `folder-${Date.now()}`,
      name: '',
      color: FOLDER_COLORS[0],
      icon: 'folder',
      isPrivate: false,
      order: folders.length + 1,
      createdAt: Date.now(),
    });
  };

  const handleMoveFolder = async (index: number, direction: 'up' | 'down') => {
    const swapIdx = direction === 'up' ? index - 1 : index + 1;
    if (swapIdx < 0 || swapIdx >= folders.length) return;
    const next = [...folders];
    const [moved] = next.splice(index, 1);
    next.splice(swapIdx, 0, moved);
    await onReorderFolders(next);
  };

  const handleSubmitFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFolder?.name?.trim()) return;

    const folderToSave: CardFolder = {
      id: editingFolder.id || `folder-${Date.now()}`,
      name: editingFolder.name.trim(),
      color: editingFolder.color || '#2563EB',
      icon: (editingFolder.icon as FolderIconName) || 'folder',
      isPrivate: Boolean(editingFolder.isPrivate),
      order: editingFolder.order ?? folders.length + 1,
      createdAt: editingFolder.createdAt ?? Date.now(),
    };

    await onSaveFolder(folderToSave);
    setEditingFolder(null);
  };

  return (
    <div
      aria-hidden={!isOpen}
      className={`fixed inset-0 z-50 flex ${isOpen ? 'pointer-events-auto' : 'pointer-events-none'}`}
    >
      <div
        onClick={onClose}
        className={`fixed inset-0 bg-black/55 transition-opacity duration-200 ease-out ${
          isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      <aside
        onTouchStart={(e) => {
          if (e.touches.length === 1) {
            touchCloseStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          }
        }}
        onTouchEnd={(e) => {
          if (!touchCloseStartRef.current || e.changedTouches.length !== 1) return;
          const dx = e.changedTouches[0].clientX - touchCloseStartRef.current.x;
          const dy = Math.abs(e.changedTouches[0].clientY - touchCloseStartRef.current.y);
          touchCloseStartRef.current = null;
          if (dx < -75 && Math.abs(dx) > dy * 1.6) {
            onClose();
          }
        }}
        className={`relative z-10 w-[85%] max-w-[336px] h-full bg-[#F8F6F2] dark:bg-[#16171B] rounded-r-[28px] shadow-2xl flex flex-col border-r border-zinc-200/80 dark:border-zinc-800/80 safe-top safe-bottom overflow-hidden transform transition-transform duration-200 ease-out will-change-transform ${
          isOpen ? 'translate-x-0 pointer-events-auto' : 'translate-x-[-100%] pointer-events-none'
        }`}
      >
            {/* En-tête */}
            <div className="px-5 pt-4 pb-4 border-b border-zinc-200/70 dark:border-zinc-800/80 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-[13px] flex items-center justify-center shadow-sm ${accent.primaryBtn}`}
                >
                  <CreditCard className="w-5 h-5" strokeWidth={2} fill="currentColor" fillOpacity={0.18} />
                </div>
                <div>
                  <h2 className="text-[16px] font-bold tracking-tight text-zinc-900 dark:text-zinc-50 leading-tight">
                    {userName?.trim() ? `Cartes de ${userName.trim()}` : 'Mes Cartes'}
                  </h2>
                  <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    {totalCardsCount} {totalCardsCount > 1 ? 'cartes enregistrées' : 'carte enregistrée'}
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="w-9 h-9 rounded-full surface-card flex items-center justify-center text-zinc-500 dark:text-zinc-400 active:scale-95 transition-transform"
                aria-label="Fermer le menu"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>

            {/* Navigation */}
            <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-6">
              <div className="space-y-1.5">
                <button
                  onClick={() => handleSelect('all')}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-2xl text-sm font-semibold transition-all active:scale-[0.99] ${
                    isSelected('all')
                      ? `${accent.primaryBtn} shadow-sm`
                      : 'text-zinc-800 dark:text-zinc-200 hover:bg-white/80 dark:hover:bg-zinc-800/70'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span
                      className={`w-8 h-8 rounded-[11px] flex items-center justify-center shrink-0 ${
                        isSelected('all')
                          ? 'bg-white/20 text-white'
                          : 'bg-blue-500/12 text-blue-600 dark:bg-blue-400/15 dark:text-blue-400'
                      }`}
                    >
                      <LayoutGrid className="w-4 h-4" strokeWidth={2} fill="currentColor" fillOpacity={0.18} />
                    </span>
                    Toutes les cartes
                  </span>
                  <span className="text-xs font-bold tabular-nums opacity-75">{totalCardsCount}</span>
                </button>

                <button
                  onClick={() => handleSelect('favorites')}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-2xl text-sm font-semibold transition-all active:scale-[0.99] ${
                    isSelected('favorites')
                      ? `${accent.primaryBtn} shadow-sm`
                      : 'text-zinc-800 dark:text-zinc-200 hover:bg-white/80 dark:hover:bg-zinc-800/70'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span
                      className={`w-8 h-8 rounded-[11px] flex items-center justify-center shrink-0 ${
                        isSelected('favorites')
                          ? 'bg-white/20 text-white'
                          : 'bg-amber-500/15 text-amber-600 dark:bg-amber-400/15 dark:text-amber-400'
                      }`}
                    >
                      <Star className="w-4 h-4" strokeWidth={2} fill="currentColor" fillOpacity={0.22} />
                    </span>
                    Favoris
                  </span>
                  <span className="text-xs font-bold tabular-nums opacity-75">{favoritesCount}</span>
                </button>
              </div>

              {/* Dossiers personnalisés */}
              <div>
                <div className="px-2 mb-2.5 flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-zinc-500 dark:text-zinc-400">
                    Dossiers
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setIsManageMode((v) => !v)}
                      className={`text-xs font-semibold px-2.5 py-1 rounded-full transition-colors ${
                        isManageMode
                          ? accent.primaryBtn
                          : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {isManageMode ? 'Terminer' : 'Organiser'}
                    </button>
                    <button
                      onClick={startCreateFolder}
                      className="w-7 h-7 rounded-full surface-card text-zinc-700 dark:text-zinc-200 flex items-center justify-center active:scale-95 transition-transform"
                      aria-label="Nouveau dossier"
                    >
                      <Plus className="w-4 h-4" strokeWidth={2.2} />
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {folders.map((folder, index) => {
                    const active = isSelected({ type: 'folder', folderId: folder.id });
                    const count = cardCountsByFolder[folder.id] || 0;
                    return (
                      <div
                        key={folder.id}
                        className={
                          isManageMode
                            ? 'rounded-2xl surface-card p-2 space-y-2'
                            : 'flex items-center'
                        }
                      >
                        <button
                          onClick={() =>
                            isManageMode
                              ? setEditingFolder({ ...folder })
                              : handleSelect({ type: 'folder', folderId: folder.id })
                          }
                          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-sm font-semibold transition-all active:scale-[0.99] ${
                            active
                              ? `${accent.primaryBtn} shadow-sm`
                              : 'text-zinc-800 dark:text-zinc-200 hover:bg-white/80 dark:hover:bg-zinc-800/70'
                          }`}
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <span
                              className="w-8 h-8 rounded-[11px] flex items-center justify-center text-white shrink-0 shadow-xs"
                              style={{ backgroundColor: folder.color }}
                            >
                              <FolderIcon icon={folder.icon} className="w-4 h-4" />
                            </span>
                            <span className="truncate flex items-center gap-1.5">
                              {folder.name}
                              {folder.isPrivate && (
                                <Lock className="w-3.5 h-3.5 opacity-60 shrink-0" strokeWidth={2} />
                              )}
                            </span>
                          </span>
                          <span className="text-xs font-bold tabular-nums opacity-70 ml-2">{count}</span>
                        </button>

                        {isManageMode && (
                          <div
                            className={`grid gap-1.5 ${
                              folders.length > 1 ? 'grid-cols-4' : 'grid-cols-3'
                            }`}
                          >
                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={() => handleMoveFolder(index, 'up')}
                              className="h-9 rounded-xl bg-[#F3F1EC] dark:bg-[#111113] text-zinc-700 dark:text-zinc-200 flex items-center justify-center gap-1 text-[11px] font-semibold disabled:opacity-30 active:scale-95 transition-transform"
                              aria-label="Monter le dossier"
                            >
                              <ArrowUp className="w-3.5 h-3.5" strokeWidth={2} />
                              <span>Monter</span>
                            </button>
                            <button
                              type="button"
                              disabled={index === folders.length - 1}
                              onClick={() => handleMoveFolder(index, 'down')}
                              className="h-9 rounded-xl bg-[#F3F1EC] dark:bg-[#111113] text-zinc-700 dark:text-zinc-200 flex items-center justify-center gap-1 text-[11px] font-semibold disabled:opacity-30 active:scale-95 transition-transform"
                              aria-label="Descendre le dossier"
                            >
                              <ArrowDown className="w-3.5 h-3.5" strokeWidth={2} />
                              <span>Desc.</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingFolder({ ...folder })}
                              className="h-9 rounded-xl bg-[#F3F1EC] dark:bg-[#111113] text-zinc-700 dark:text-zinc-200 flex items-center justify-center gap-1 text-[11px] font-semibold active:scale-95 transition-transform"
                              aria-label="Modifier"
                            >
                              <Pencil className="w-3.5 h-3.5" strokeWidth={2} />
                              <span>Éditer</span>
                            </button>
                            {folders.length > 1 && (
                              <button
                                type="button"
                                onClick={() => onDeleteFolder(folder.id)}
                                className="h-9 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center gap-1 text-[11px] font-semibold active:scale-95 transition-transform"
                                aria-label="Supprimer"
                              >
                                <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
                                <span>Suppr.</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={startCreateFolder}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-sm font-semibold text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-white/70 dark:hover:bg-zinc-800/70 transition-colors mt-1"
                  >
                    <span className="w-8 h-8 rounded-[11px] border border-dashed border-zinc-300 dark:border-zinc-700 flex items-center justify-center">
                      <Plus className="w-4 h-4" strokeWidth={2} />
                    </span>
                    Nouveau dossier
                  </button>
                </div>
              </div>
            </div>

            {/* Pied du tiroir : Paramètres + Éditeur */}
            <div className="p-3.5 border-t border-zinc-200/70 dark:border-zinc-800/80 space-y-2.5">
              <button
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl surface-card text-sm font-semibold text-zinc-900 dark:text-zinc-100 active:scale-[0.99] transition-transform"
              >
                <span className="w-8 h-8 rounded-[11px] bg-zinc-500/12 text-zinc-700 dark:bg-zinc-400/15 dark:text-zinc-300 flex items-center justify-center">
                  <Settings className="w-4 h-4" strokeWidth={2} fill="currentColor" fillOpacity={0.16} />
                </span>
                Paramètres
              </button>

              <a
                href="https://github.com/louismrtg"
                target="_blank"
                rel="noopener noreferrer"
                className="block text-center text-[11px] font-medium text-zinc-400 dark:text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 transition-colors pb-0.5"
              >
                Conçu par Louis Martignon · @louismrtg
              </a>
            </div>

            {/* Sous-panneau édition / création d'un dossier */}
            <AnimatePresence>
              {editingFolder && (
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 16 }}
                  className="absolute inset-0 z-20 bg-[#F3F1EC] dark:bg-[#111113] flex flex-col p-5 overflow-y-auto"
                >
                  <div className="flex items-center justify-between mb-5">
                    <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
                      {folders.some((f) => f.id === editingFolder.id)
                        ? 'Modifier le dossier'
                        : 'Nouveau dossier'}
                    </h3>
                    <button
                      onClick={() => setEditingFolder(null)}
                      className="w-9 h-9 rounded-full surface-card flex items-center justify-center text-zinc-600 dark:text-zinc-300"
                    >
                      <X className="w-4 h-4" strokeWidth={2} />
                    </button>
                  </div>

                  <form onSubmit={handleSubmitFolder} className="space-y-5 flex-1">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-zinc-500 dark:text-zinc-400 mb-1.5">
                        Nom du dossier
                      </label>
                      <input
                        type="text"
                        required
                        autoFocus
                        value={editingFolder.name || ''}
                        onChange={(e) =>
                          setEditingFolder((prev) => ({ ...prev, name: e.target.value }))
                        }
                        placeholder="Ex: Jardinage, Restaurants..."
                        className="w-full px-3.5 py-3 rounded-2xl surface-card text-sm font-semibold text-zinc-900 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-zinc-500 dark:text-zinc-400 mb-2">
                        Couleur
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {FOLDER_COLORS.map((color) => (
                          <button
                            key={color}
                            type="button"
                            onClick={() => setEditingFolder((prev) => ({ ...prev, color }))}
                            className="w-8 h-8 rounded-full flex items-center justify-center transition-transform active:scale-90 shadow-xs"
                            style={{ backgroundColor: color }}
                          >
                            {editingFolder.color === color && (
                              <Check className="w-4 h-4 text-white" strokeWidth={2.5} />
                            )}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-zinc-500 dark:text-zinc-400 mb-2">
                        Icône
                      </label>
                      <div className="grid grid-cols-4 gap-2">
                        {FOLDER_ICON_OPTIONS.map((opt) => {
                          const selected = editingFolder.icon === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                setEditingFolder((prev) => ({ ...prev, icon: opt.id }))
                              }
                              className={`p-2 rounded-2xl flex flex-col items-center gap-1 border text-[11px] font-semibold transition-all active:scale-95 ${
                                selected
                                  ? `${accent.primaryBtn} border-transparent shadow-xs`
                                  : 'surface-card text-zinc-600 dark:text-zinc-300'
                              }`}
                            >
                              <FolderIcon icon={opt.id} className="w-4 h-4" />
                              <span className="truncate w-full text-center">{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center justify-between p-3.5 rounded-2xl surface-card">
                      <span className="flex items-center gap-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        <span className="w-8 h-8 rounded-[10px] bg-zinc-500/12 text-zinc-700 dark:text-zinc-300 flex items-center justify-center">
                          <Lock className="w-4 h-4" strokeWidth={2} fill="currentColor" fillOpacity={0.18} />
                        </span>
                        Dossier privé
                      </span>
                      <ToggleSwitch
                        checked={Boolean(editingFolder.isPrivate)}
                        onChange={(checked) =>
                          setEditingFolder((prev) => ({ ...prev, isPrivate: checked }))
                        }
                        accentColor={accentColor}
                        label="Marquer comme dossier privé"
                      />
                    </div>

                    <div className="pt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingFolder(null)}
                        className="flex-1 py-3 rounded-2xl surface-card text-zinc-700 dark:text-zinc-200 text-sm font-semibold"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        className={`flex-1 py-3 rounded-2xl text-sm font-bold shadow-sm ${accent.primaryBtn}`}
                      >
                        Enregistrer
                      </button>
                    </div>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>
      </aside>
    </div>
  );
};
