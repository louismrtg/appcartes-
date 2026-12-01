import React, { useRef } from 'react';
import { motion } from 'framer-motion';
import { Check, ScanBarcode, Star } from 'lucide-react';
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

    // Mode Liste compacte tactile
    if (layoutMode === 'compact') {
      return (
        <motion.div
          ref={ref}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.14, delay: Math.min(index * 0.02, 0.1) }}
          {...commonInteractionProps}
          className={`relative w-full rounded-[20px] p-3.5 surface-card hc-surface flex items-center gap-3 cursor-pointer select-none transition-transform duration-150 active:scale-[0.985] ${
            isSelected ? 'ring-2 ring-blue-500' : ''
          }`}
        >
          <span
            className="w-1.5 h-11 rounded-full shrink-0"
            style={{
              background: `linear-gradient(180deg, ${card.primaryColor} 0%, ${card.secondaryColor} 100%)`,
            }}
          />
          <BrandLogo
            brandId={card.brandId}
            brandName={card.brandName}
            domain={card.domain}
            cacheLocally={true}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3
                className={`font-bold text-zinc-900 dark:text-zinc-100 truncate ${
                  largeText ? 'text-base' : 'text-sm'
                }`}
              >
                {card.customName || card.brandName}
              </h3>
              {card.balance && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 shrink-0">
                  {card.balance}
                </span>
              )}
              {expiryBadge && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 shrink-0">
                  {expiryBadge}
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 hc-muted truncate mt-0.5">
              {folderNames.length > 0 ? folderNames.join(' · ') : card.brandName}
            </p>
          </div>

          {selectionMode ? (
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center border-2 shrink-0 ${
                isSelected
                  ? 'bg-blue-600 border-blue-600 text-white'
                  : 'border-zinc-300 dark:border-zinc-700 text-transparent'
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
              className="w-9 h-9 rounded-full flex items-center justify-center text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
            >
              <Star
                strokeWidth={2}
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
          delay: Math.min(index * 0.025, 0.12),
        }}
        {...commonInteractionProps}
        style={{
          background: highContrast
            ? `linear-gradient(140deg, ${card.secondaryColor} 0%, #090D16 100%)`
            : `linear-gradient(140deg, ${card.primaryColor} 0%, ${card.secondaryColor} 100%)`,
          color: '#FFFFFF',
          boxShadow: highContrast
            ? undefined
            : `0 14px 28px -12px ${card.primaryColor}66, 0 4px 10px -4px rgba(0, 0, 0, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.32), inset 0 -1px 0 rgba(0, 0, 0, 0.22)`,
        }}
        className={`group relative w-full rounded-[22px] flex flex-col justify-between overflow-hidden cursor-pointer select-none transition-transform duration-150 active:scale-[0.975] ${
          isGrid ? 'aspect-[1.3/1] p-3.5' : 'aspect-[1.586/1] p-5'
        } ${
          isSelected
            ? 'ring-4 ring-blue-500 ring-offset-2 dark:ring-offset-[#111113] scale-[0.98]'
            : selectionMode
              ? 'opacity-85 border-2 border-white/45'
              : highContrast
                ? 'border-2 border-white/85'
                : 'border border-white/15'
        }`}
      >
        {/* Texture satinée physique + courbes géométriques discrètes */}
        {!highContrast && (
          <>
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 card-grain" />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 -right-16 w-48 h-48 rounded-full border-[22px] border-white/[0.08]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 -right-10 w-44 h-44 rounded-full bg-white/[0.07]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundImage:
                  'linear-gradient(135deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.02) 38%, rgba(0,0,0,0.14) 100%)',
              }}
            />
          </>
        )}

        {/* Ligne supérieure : Logo + Nom + Favori / Sélection */}
        <div className="relative z-10 flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo
              brandId={card.brandId}
              brandName={card.brandName}
              domain={card.domain}
              cacheLocally={true}
              size={isGrid ? 'sm' : largeText ? 'lg' : 'md'}
            />
            <div className="min-w-0">
              <h3
                className={`font-extrabold tracking-tight leading-snug truncate drop-shadow-[0_1px_1px_rgba(0,0,0,0.18)] ${
                  isGrid ? 'text-sm' : largeText ? 'text-xl' : 'text-[18px]'
                }`}
              >
                {card.customName || card.brandName}
              </h3>
              {!isGrid && showBrandSubtitle && (
                <p className="text-xs font-semibold text-white/80 truncate">{card.brandName}</p>
              )}
              {(card.balance || expiryBadge) && (
                <div className="flex flex-wrap items-center gap-1 mt-1">
                  {card.balance && (
                    <span className="text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/22 backdrop-blur-sm border border-white/15">
                      {card.balance}
                    </span>
                  )}
                  {expiryBadge && (
                    <span className="text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-500/90 text-white shadow-sm">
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
                  : 'bg-black/30 border-white/80 text-transparent'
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
              className={`rounded-full flex items-center justify-center transition-all shrink-0 active:scale-90 ${
                isGrid ? 'w-8 h-8 -mr-1 -mt-1' : 'w-9 h-9 -mr-1 -mt-1'
              } ${
                highContrast
                  ? 'bg-black/60 border border-white/60'
                  : 'bg-black/20 hover:bg-black/30 border border-white/15 backdrop-blur-sm'
              }`}
            >
              <Star
                strokeWidth={2}
                className={`w-4 h-4 transition-transform ${
                  card.isFavorite ? 'fill-amber-300 text-amber-300 scale-110' : 'text-white/90'
                }`}
              />
            </button>
          )}
        </div>

        {/* Ligne inférieure : Mini icône code-barres + Numéro + Catégories */}
        <div
          className={`relative z-10 flex items-end justify-between gap-2 pt-2.5 border-t ${
            highContrast ? 'border-white/40' : 'border-white/20'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {!isGrid && (
              <ScanBarcode className="w-3.5 h-3.5 text-white/75 shrink-0" strokeWidth={2} />
            )}
            <p
              className={`font-mono font-semibold tracking-wider truncate ${
                isGrid
                  ? 'text-[10px] opacity-90'
                  : largeText
                    ? 'text-sm sm:text-base'
                    : 'text-xs sm:text-sm text-white/95'
              }`}
            >
              {BarcodeService.formatDisplayNumber(card.barcodeValue, card.barcodeFormat)}
            </p>
          </div>

          {!isGrid && displayedFolders.length > 0 && (
            <div className="flex items-center gap-1 shrink-0 max-w-[52%]">
              {displayedFolders.map((name) => (
                <span
                  key={name}
                  className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full truncate max-w-[110px] ${
                    highContrast
                      ? 'bg-black/70 border border-white/60 text-white'
                      : 'bg-black/25 border border-white/15 backdrop-blur-sm'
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
                      : 'bg-black/25 border border-white/15'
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
