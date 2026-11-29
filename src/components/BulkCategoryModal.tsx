import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Minus, Plus, X } from 'lucide-react';
import { CardFolder, LoyaltyCard, getCardFolderIds } from '../types';
import { FolderIcon } from './FolderIcon';

interface BulkCategoryModalProps {
  selectedCards: LoyaltyCard[];
  folders: CardFolder[];
  onApply: (addFolderIds: string[], removeFolderIds: string[]) => Promise<void>;
  onCreateFolder: (folder: CardFolder) => Promise<void>;
  onClose: () => void;
}

const NEW_COLORS = [
  '#2563EB',
  '#16A34A',
  '#0284C7',
  '#EA580C',
  '#DC2626',
  '#6D28D9',
  '#DB2777',
  '#0F766E',
];

export const BulkCategoryModal: React.FC<BulkCategoryModalProps> = ({
  selectedCards,
  folders,
  onApply,
  onCreateFolder,
  onClose,
}) => {
  const initialStates = useMemo(() => {
    const map: Record<string, 'all' | 'some' | 'none'> = {};
    folders.forEach((f) => {
      const count = selectedCards.filter((c) => getCardFolderIds(c).includes(f.id)).length;
      if (count === 0) map[f.id] = 'none';
      else if (count === selectedCards.length) map[f.id] = 'all';
      else map[f.id] = 'some';
    });
    return map;
  }, [folders, selectedCards]);

  const [folderStates, setFolderStates] = useState<Record<string, 'all' | 'some' | 'none'>>(
    initialStates
  );
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(NEW_COLORS[0]);
  const [showNew, setShowNew] = useState(false);
  const [saving, setSaving] = useState(false);

  const toggleFolder = (folderId: string) => {
    setFolderStates((prev) => {
      const cur = prev[folderId] || 'none';
      return {
        ...prev,
        [folderId]: cur === 'all' ? 'none' : 'all',
      };
    });
  };

  const handleCreate = async () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const created: CardFolder = {
      id: `folder-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      color: newColor,
      icon: 'folder',
      isPrivate: false,
      order: folders.length + 1,
      createdAt: Date.now(),
    };
    await onCreateFolder(created);
    setFolderStates((prev) => ({ ...prev, [created.id]: 'all' }));
    setNewName('');
    setShowNew(false);
  };

  const handleConfirm = async () => {
    setSaving(true);
    try {
      const addIds: string[] = [];
      const removeIds: string[] = [];
      Object.entries(folderStates).forEach(([folderId, state]) => {
        if (state === 'all' && initialStates[folderId] !== 'all') {
          addIds.push(folderId);
        } else if (state === 'none' && initialStates[folderId] !== 'none') {
          removeIds.push(folderId);
        }
      });
      await onApply(addIds, removeIds);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center"
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 30, stiffness: 340 }}
        className="w-full sm:max-w-md max-h-[85dvh] bg-[#F3F1EC] dark:bg-[#111113] rounded-t-[28px] sm:rounded-[28px] shadow-2xl flex flex-col overflow-hidden safe-bottom"
      >
        <div className="px-5 pt-5 pb-3.5 bg-[#F3F1EC]/95 dark:bg-[#111113]/95 border-b border-zinc-200/70 dark:border-zinc-800/80 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              Gérer les catégories
            </h2>
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {selectedCards.length} {selectedCards.length > 1 ? 'cartes sélectionnées' : 'carte sélectionnée'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full surface-card flex items-center justify-center text-zinc-500 dark:text-zinc-400 active:scale-95 transition-transform"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" strokeWidth={2} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {folders.map((folder) => {
            const state = folderStates[folder.id] || 'none';
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => toggleFolder(folder.id)}
                className="w-full p-3.5 rounded-2xl surface-card hc-surface flex items-center justify-between gap-3 text-left active:scale-[0.99] transition-transform"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-9 h-9 rounded-[11px] flex items-center justify-center text-white shrink-0 shadow-xs"
                    style={{ backgroundColor: folder.color }}
                  >
                    <FolderIcon icon={folder.icon} className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-zinc-900 dark:text-zinc-50 truncate">
                      {folder.name}
                    </p>
                    <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                      {state === 'all'
                        ? 'Associée à toutes les cartes'
                        : state === 'some'
                          ? 'Associée à certaines cartes'
                          : 'Non associée'}
                    </p>
                  </div>
                </div>

                <span
                  className={`w-7 h-7 rounded-lg border-2 flex items-center justify-center shrink-0 transition-colors ${
                    state === 'all'
                      ? 'bg-zinc-900 dark:bg-zinc-50 border-zinc-900 dark:border-zinc-50 text-white dark:text-zinc-900'
                      : state === 'some'
                        ? 'bg-zinc-200 dark:bg-zinc-800 border-zinc-500 text-zinc-800 dark:text-zinc-200'
                        : 'border-zinc-300 dark:border-zinc-700'
                  }`}
                >
                  {state === 'all' && <Check className="w-4 h-4" strokeWidth={2.5} />}
                  {state === 'some' && <Minus className="w-4 h-4" strokeWidth={2.5} />}
                </span>
              </button>
            );
          })}

          {!showNew ? (
            <button
              type="button"
              onClick={() => setShowNew(true)}
              className="w-full p-3.5 rounded-2xl surface-card border-dashed text-sm font-semibold text-zinc-700 dark:text-zinc-200 flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" strokeWidth={2.2} />
              Nouvelle catégorie
            </button>
          ) : (
            <div className="p-3.5 rounded-2xl surface-card space-y-2.5">
              <div className="flex gap-2">
                <input
                  type="text"
                  autoFocus
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCreate();
                    }
                  }}
                  placeholder="Nom de la catégorie..."
                  className="flex-1 px-3 py-2 rounded-xl bg-[#F3F1EC] dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-900 dark:text-zinc-50"
                />
                <button
                  type="button"
                  disabled={!newName.trim()}
                  onClick={handleCreate}
                  className="px-3.5 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-50 text-white dark:text-zinc-900 text-xs font-bold disabled:opacity-40"
                >
                  Créer
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                {NEW_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setNewColor(color)}
                    className="w-6 h-6 rounded-full flex items-center justify-center"
                    style={{ backgroundColor: color }}
                  >
                    {newColor === color && <Check className="w-3.5 h-3.5 text-white" strokeWidth={2.5} />}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="p-4 bg-[#F3F1EC]/95 dark:bg-[#111113]/95 border-t border-zinc-200/70 dark:border-zinc-800/80 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3.5 rounded-2xl surface-card text-zinc-700 dark:text-zinc-200 text-sm font-semibold"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleConfirm}
            className="flex-1 py-3.5 rounded-2xl bg-zinc-900 dark:bg-zinc-50 text-white dark:text-zinc-900 text-sm font-bold shadow-sm disabled:opacity-50"
          >
            {saving ? 'Application...' : 'Appliquer'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};
