import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Gift, Heart, X } from 'lucide-react';
import { AccentColor } from '../types';
import { getAccent } from '../utils/accentTheme';

interface ChristmasGiftBannerProps {
  accentColor?: AccentColor;
  forcePreview?: boolean;
  onClosePreview?: () => void;
  registerBackHandler?: (handler: (() => boolean) | null) => void;
}

export const ChristmasGiftBanner: React.FC<ChristmasGiftBannerProps> = ({
  accentColor,
  forcePreview = false,
  onClosePreview,
  registerBackHandler,
}) => {
  const now = new Date();
  const month = now.getMonth();
  const day = now.getDate();
  const year = now.getFullYear();
  const isChristmasWindow = month === 11 && (day === 25 || day === 26);

  const storageKey = `mescartes_xmas_dismissed_${year}`;
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(storageKey) === '1';
    } catch {
      return false;
    }
  });
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (!registerBackHandler) return;
    registerBackHandler(() => {
      if (modalOpen) {
        setModalOpen(false);
        return true;
      }
      return false;
    });
    return () => registerBackHandler(null);
  }, [registerBackHandler, modalOpen]);

  if (!isChristmasWindow && !forcePreview) {
    return null;
  }

  const accent = getAccent(accentColor);
  const showBanner = forcePreview ? true : !dismissed;

  const handleDismissBanner = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (forcePreview) {
      onClosePreview?.();
      return;
    }
    setDismissed(true);
    try {
      localStorage.setItem(storageKey, '1');
    } catch {
      // Non bloquant
    }
  };

  return (
    <>
      {showBanner && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-[22px] p-4 text-white shadow-md border border-[#E5C27A]/30"
          style={{
            background: 'linear-gradient(135deg, #6B1222 0%, #8F1D2C 58%, #9A3412 100%)',
          }}
        >
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-[14px] bg-white/12 border border-[#E5C27A]/35 flex items-center justify-center shrink-0">
                <Gift className="w-5 h-5 text-[#F3D79B]" strokeWidth={1.9} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#F3D79B]/90">
                  25 décembre{forcePreview ? ' · Aperçu' : ''}
                </p>
                <p className="text-sm font-extrabold tracking-tight leading-snug">
                  Joyeux Noël Papa
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-white text-zinc-900 text-xs font-extrabold shadow-sm active:scale-95 transition-transform"
              >
                Ouvrir
              </button>
              <button
                type="button"
                onClick={handleDismissBanner}
                className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center text-white/80"
                aria-label="Masquer la carte de Noël"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>
          </div>
        </motion.div>
      )}

      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[65] bg-black/60 backdrop-blur-sm flex items-center justify-center p-5"
            onClick={() => setModalOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 14, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.95, y: 14, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-[28px] surface-card hc-surface overflow-hidden shadow-2xl border border-[#E5C27A]/25"
            >
              <div
                className="p-6 text-white relative overflow-hidden border-b border-[#E5C27A]/25"
                style={{
                  background: 'linear-gradient(135deg, #6B1222 0%, #8F1D2C 60%, #9A3412 100%)',
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-white/12 border border-[#E5C27A]/35">
                    <Gift className="w-4 h-4 text-[#F3D79B]" strokeWidth={1.9} />
                    <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#F3D79B]">
                      25 décembre
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="w-9 h-9 rounded-full bg-black/20 flex items-center justify-center text-white/90"
                    aria-label="Fermer"
                  >
                    <X className="w-4 h-4" strokeWidth={2} />
                  </button>
                </div>

                <h2 className="mt-5 text-2xl font-extrabold tracking-tight">
                  Joyeux Noël Papa
                </h2>
                <p className="text-xs font-medium text-white/80 mt-1">
                  Un mot personnel glissé dans ton portefeuille
                </p>
              </div>

              <div className="p-6 space-y-5">
                <p className="text-[15px] leading-relaxed text-zinc-800 dark:text-zinc-200 font-medium">
                  Joyeux Noël Papa ! J’ai créé cette application rien que pour toi : toutes tes
                  cartes de fidélité sont réunies au même endroit, avec un accès rapide et sécurisé
                  pour passer en caisse et régler en toute simplicité. Passe une très belle journée !
                </p>

                <div className="flex items-center justify-between pt-3 border-t border-zinc-200/70 dark:border-zinc-800">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    <Heart className="w-4 h-4 text-rose-500 fill-rose-500" />
                    Louis
                  </span>
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className={`px-5 py-2.5 rounded-xl text-sm font-bold shadow-sm active:scale-95 transition-transform ${accent.primaryBtn}`}
                  >
                    Merci !
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
