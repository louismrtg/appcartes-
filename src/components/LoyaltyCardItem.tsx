import React, { useRef } from 'react';
import { motion } from 'framer-motion';
import { Check, Star } from 'lucide-react';
import { CardLayoutMode, LoyaltyCard } from '../types';
import { BrandLogo } from './BrandLogo';
import { BarcodeService } from '../services/BarcodeService';

interface LoyaltyCardItemProps {
  card: LoyaltyCard;
  folderNames: string[];
  index: number;
  layoutMode?: CardLayoutMode;
  highContrast?: boolean;
  largeText?: boolean;
  selectionMode?: boolean;
  isSelected?: boolean;
  onOpen: (card: LoyaltyCard) => void;
  onLongPress?: (card: LoyaltyCard) => void;
  onToggleSelect?: (card: LoyaltyCard) => void;
  onToggleFavorite: (card: LoyaltyCard, e: React.MouseEvent) => void;
}

export const LoyaltyCardItem = React.forwardRef<HTMLDivElement, LoyaltyCardItemProps>(
  (
    {
      card,
      folderNames,
      index,
      layoutMode = 'cards',
      highContrast = false,
      largeText = false,
      selectionMode = false,
      isSelected = false,
      onOpen,
      onLongPress,
      onToggleSelect,
      onToggleFavorite,
    },
    ref
  ) => {
    const longPressTimerRef = useRef<number | null>(null);
    const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
    const longPressTriggeredRef = useRef(false);

    const showBrandSubtitle =
      card.customName.trim().toLowerCase() !== card.brandName.trim().toLowerCase();

    const displayedFolders = folderNames.slice(0, layoutMode === 'grid' ? 1 : 2);
    const extraFoldersCount = Math.max(0, folderNames.length - displayedFolders.length);

    let expiryBadge: string | null = null;
    if (card.expiryDate) {
      const targetMs = new Date(`${card.expiryDate}T23:59:59`).getTime();
      const diffDays = Math.ceil((targetMs - Date.now()) / 86_400_000);
      if (diffDays < 0) expiryBadge = 'Expirée';
      else if (diffDays <= 30) expiryBadge = `Expire (${diffDays}j)`;
    }

    const cancelLongPress = () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      pointerStartRef.current = null;
    };

    const handlePointerDown = (e: React.PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      longPressTriggeredRef.current = false;
      pointerStartRef.current = { x: e.clientX, y: e.clientY };

      if (!selectionMode && onLongPress) {
        longPressTimerRef.current = window.setTimeout(() => {
          longPressTriggeredRef.current = true;
          longPressTimerRef.current = null;
          onLongPress(card);
        }, 420);
      }
    };

    const handlePointerMove = (e: React.PointerEvent) => {
      if (!pointerStartRef.current || longPressTimerRef.current === null) return;
      const dx = Math.abs(e.clientX - pointerStartRef.current.x);
      const dy = Math.abs(e.clientY - pointerStartRef.current.y);
      if (dx > 8 || dy > 8) {
        cancelLongPress();
      }
    };

    const handleClick = () => {
      if (longPressTriggeredRef.current) {
        longPressTriggeredRef.current = false;
        return;
      }
      if (selectionMode && onToggleSelect) {
        onToggleSelect(card);
        return;
      }
      onOpen(card);
    };

    const commonInteractionProps = {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: cancelLongPress,
      onPointerCancel: cancelLongPress,
      onPointerLeave: cancelLongPress,
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
      onClick: handleClick,
      role: 'button' as const,
      tabIndex: 0,
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClick();
        }
      },
    };

    // Mode Liste compacte
    if (layoutMode === 'compact') {
      return (
        <motion.div
          ref={ref}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.14, delay: Math.min(index * 0.02, 0.1) }}
          {...commonInteractionProps}
          className={`relative w-full rounded-2xl p-3.5 bg-white dark:bg-[#16181F] hc-surface flex items-center gap-3 cursor-pointer select-none shadow-sm transition-transform duration-150 active:scale-[0.985] ${
            isSelected
              ? 'ring-2 ring-blue-500 border border-blue-500'
              : 'border border-slate-200/80 dark:border-slate-800/80'
          }`}
        >
          <span
            className="w-1.5 h-10 rounded-full shrink-0"
            style={{ backgroundColor: card.primaryColor }}
          />
          <BrandLogo
            brandName={card.brandName}
            domain={card.domain}
            cacheLocally={true}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3
                className={`font-bold text-slate-900 dark:text-white truncate ${
                  largeText ? 'text-base' : 'text-sm'
                }`}
              >
                {card.customName || card.brandName}
              </h3>
              {card.balance && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 shrink-0">
                  {card.balance}
                </span>
              )}
              {expiryBadge && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 shrink-0">
                  {expiryBadge}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 hc-muted truncate mt-0.5">
              {folderNames.length > 0 ? folderNames.join(' · ') : card.brandName}
            </p>
          </div>

          {selectionMode ? (
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center border-2 shrink-0 ${
                isSelected
                  ? 'bg-blue-600 border-blue-600 text-white'
                  : 'border-slate-300 dark:border-slate-700 text-transparent'
              }`}
              aria-hidden="true"
            >
              <Check className="w-3.5 h-3.5" strokeWidth={3} />
            </span>
          ) : (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => onToggleFavorite(card, e)}
              aria-label={card.isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
              className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <Star
                strokeWidth={1.75}
                className={`w-4 h-4 ${
                  card.isFavorite ? 'fill-amber-400 text-amber-400' : ''
                }`}
              />
            </button>
          )}
        </motion.div>
      );
    }

    const isGrid = layoutMode === 'grid';

    return (
      <motion.div
        ref={ref}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.14 } }}
        transition={{
          duration: 0.16,
          delay: Math.min(index * 0.02, 0.1),
        }}
        {...commonInteractionProps}
        style={{
          background: highContrast
            ? `linear-gradient(135deg, ${card.secondaryColor} 0%, #090D16 100%)`
            : `linear-gradient(135deg, ${card.primaryColor} 0%, ${card.secondaryColor} 100%)`,
          color: '#FFFFFF',
        }}
        className={`group relative w-full rounded-2xl flex flex-col justify-between overflow-hidden cursor-pointer select-none shadow-card transition-transform duration-150 active:scale-[0.98] ${
          isGrid ? 'aspect-[1.32/1] p-3.5' : 'aspect-[1.586/1] p-5'
        } ${
          isSelected
            ? 'ring-4 ring-blue-500 ring-offset-2 dark:ring-offset-[#0D0E12] scale-[0.98]'
            : selectionMode
              ? 'opacity-85 border-2 border-white/40'
              : highContrast
                ? 'border-2 border-white/80'
                : 'border border-white/15'
        }`}
      >
        {!highContrast && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'linear-gradient(125deg, rgba(255,255,255,0.3) 0%, transparent 45%)',
            }}
          />
        )}

        {/* Ligne supérieure */}
        <div className="relative z-10 flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo
              brandName={card.brandName}
              domain={card.domain}
              cacheLocally={true}
              size={isGrid ? 'sm' : largeText ? 'lg' : 'md'}
            />
            <div className="min-w-0">
              <h3
                className={`font-bold tracking-tight leading-snug truncate ${
                  isGrid ? 'text-sm' : largeText ? 'text-xl' : 'text-lg'
                }`}
              >
                {card.customName || card.brandName}
              </h3>
              {!isGrid && showBrandSubtitle && (
                <p className="text-xs font-semibold opacity-85 truncate">{card.brandName}</p>
              )}
              {(card.balance || expiryBadge) && (
                <div className="flex flex-wrap items-center gap-1 mt-1">
                  {card.balance && (
                    <span className="text-[10px] sm:text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-white/20">
                      {card.balance}
                    </span>
                  )}
                  {expiryBadge && (
                    <span className="text-[10px] sm:text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-amber-500/85 text-white">
                      {expiryBadge}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {selectionMode ? (
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center border-2 transition-colors shrink-0 ${
                isSelected
                  ? 'bg-blue-500 border-white text-white shadow-md'
                  : 'bg-black/30 border-white/75 text-transparent'
              }`}
              aria-hidden="true"
            >
              <Check className="w-3.5 h-3.5" strokeWidth={3} />
            </span>
          ) : (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => onToggleFavorite(card, e)}
              aria-label={card.isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
              className={`rounded-full flex items-center justify-center transition-colors shrink-0 active:scale-90 ${
                isGrid ? 'w-8 h-8 -mr-1 -mt-1' : 'w-10 h-10 -mr-1.5 -mt-1.5'
              } ${
                highContrast
                  ? 'bg-black/60 border border-white/60'
                  : 'bg-black/20 hover:bg-black/30'
              }`}
            >
              <Star
                strokeWidth={1.75}
                className={`w-4 h-4 transition-transform ${
                  card.isFavorite ? 'fill-amber-300 text-amber-300 scale-110' : 'text-white/90'
                }`}
              />
            </button>
          )}
        </div>

        {/* Ligne inférieure */}
        <div
          className={`relative z-10 flex items-end justify-between gap-2 pt-2 border-t ${
            highContrast ? 'border-white/40' : 'border-white/15'
          }`}
        >
          <p
            className={`font-mono font-semibold tracking-wider truncate ${
              isGrid
                ? 'text-[10px] opacity-90'
                : largeText
                  ? 'text-sm sm:text-base'
                  : 'text-xs sm:text-sm opacity-95'
            }`}
          >
            {BarcodeService.formatDisplayNumber(card.barcodeValue, card.barcodeFormat)}
          </p>

          {!isGrid && displayedFolders.length > 0 && (
            <div className="flex items-center gap-1 shrink-0 max-w-[55%]">
              {displayedFolders.map((name) => (
                <span
                  key={name}
                  className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full truncate max-w-[110px] ${
                    highContrast
                      ? 'bg-black/70 border border-white/60 text-white'
                      : 'bg-black/25'
                  }`}
                >
                  {name}
                </span>
              ))}
              {extraFoldersCount > 0 && (
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                    highContrast
                      ? 'bg-black/70 border border-white/60 text-white'
                      : 'bg-black/25'
                  }`}
                >
                  +{extraFoldersCount}
                </span>
              )}
            </div>
          )}
        </div>
      </motion.div>
    );
  }
);
LoyaltyCardItem.displayName = 'LoyaltyCardItem';
