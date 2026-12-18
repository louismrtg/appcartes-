import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Gift, Heart, X } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { AccentColor } from '../types';

const CHRISTMAS_LETTER_TITLE = 'Joyeux Noël Papa';
const CHRISTMAS_LETTER_SUBTITLE = '25 décembre';
const CHRISTMAS_LETTER_PARAGRAPHS = [
  'Papa,',
  'Cette année, j’avais envie de t’offrir quelque chose d’un peu différent : j’ai pris le temps de fabriquer cette petite application rien que pour toi, pour t’éviter de chercher tes cartes au fond du portefeuille à la caisse.',
  'J’espère qu’elle te servira au quotidien et qu’elle te fera sourire à chaque fois que tu l’ouvriras.',
  'Passe un très beau Noël, je t’embrasse fort.',
];
const CHRISTMAS_LETTER_SIGNATURE = 'Louis';
const CHRISTMAS_WEB_PS = 'PS : Petit blocage côté Google pour le Play Store, donc l’appli tourne en ligne et n’a pas toutes ses fonctionnalités pour l’instant. Elle passera sur le Play Store dès qu’ils auront validé !';

interface SnowParticle {
  id: number;
  leftPercent: number;
  sizePx: number;
  durationSec: number;
  delaySec: number;
  driftPx: number;
  opacity: number;
  kind: 'flake' | 'gold' | 'dot';
}

const PARTICLES: SnowParticle[] = Array.from({ length: 34 }, (_, idx) => {
  const kind: SnowParticle['kind'] =
    idx % 5 === 0 ? 'gold' : idx % 3 === 0 ? 'flake' : 'dot';
  return {
    id: idx,
    leftPercent: (idx * 29 + 7) % 98,
    sizePx: kind === 'flake' ? 12 + (idx % 4) * 3 : kind === 'gold' ? 6 + (idx % 3) * 2 : 4 + (idx % 4) * 1.5,
    durationSec: 7.5 + (idx % 6) * 1.35,
    delaySec: -((idx * 1.7) % 12),
    driftPx: (idx % 2 === 0 ? 1 : -1) * (16 + (idx % 5) * 9),
    opacity: kind === 'gold' ? 0.72 : kind === 'flake' ? 0.68 : 0.45,
    kind,
  };
});

interface ChristmasGiftBannerProps {
  accentColor?: AccentColor;
  forcePreview?: boolean;
  forceOpenModal?: boolean;
  hideInlineBanner?: boolean;
  onClosePreview?: () => void;
  onModalClosed?: () => void;
  registerBackHandler?: (handler: (() => boolean) | null) => void;
}

export const ChristmasGiftBanner: React.FC<ChristmasGiftBannerProps> = ({
  forcePreview = false,
  forceOpenModal = false,
  hideInlineBanner = false,
  onClosePreview,
  onModalClosed,
  registerBackHandler,
}) => {
  const isWebVersion = !Capacitor.isNativePlatform();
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
  const [modalOpen, setModalOpen] = useState(Boolean(forceOpenModal));

  useEffect(() => {
    if (forceOpenModal) {
      setModalOpen(true);
    }
  }, [forceOpenModal]);

  const closeFullScreenModal = () => {
    setModalOpen(false);
    onModalClosed?.();
  };

  useEffect(() => {
    if (!registerBackHandler) return;
    registerBackHandler(() => {
      if (modalOpen) {
        setModalOpen(false);
        onModalClosed?.();
        return true;
      }
      return false;
    });
    return () => registerBackHandler(null);
  }, [registerBackHandler, modalOpen, onModalClosed]);

  if (!isChristmasWindow && !forcePreview && !modalOpen) {
    return null;
  }

  const showBanner = !hideInlineBanner && !modalOpen && (forcePreview ? true : !dismissed);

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
    }
  };

  const fullScreenModal = (
    <AnimatePresence>
      {modalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[90] overflow-hidden flex items-center justify-center p-4 sm:p-6"
          style={{
            background:
              'radial-gradient(circle at 50% 18%, rgba(163, 41, 56, 0.42) 0%, rgba(18, 9, 13, 0.97) 56%, #0D0709 100%)',
          }}
        >
          <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
            {PARTICLES.map((p) => (
              <div
                key={p.id}
                className="xmas-particle absolute top-0"
                style={
                  {
                    left: `${p.leftPercent}%`,
                    animationDuration: `${p.durationSec}s`,
                    animationDelay: `${p.delaySec}s`,
                    '--xmas-duration': `${p.durationSec}s`,
                    '--xmas-drift': `${p.driftPx}px`,
                    '--xmas-opacity': p.opacity,
                  } as React.CSSProperties
                }
              >
                {p.kind === 'flake' ? (
                  <svg
                    width={p.sizePx}
                    height={p.sizePx}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="rgba(255,255,255,0.85)"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  >
                    <line x1="12" y1="2" x2="12" y2="22" />
                    <line x1="3.3" y1="7" x2="20.7" y2="17" />
                    <line x1="20.7" y1="7" x2="3.3" y2="17" />
                  </svg>
                ) : (
                  <span
                    className="block rounded-full"
                    style={{
                      width: p.sizePx,
                      height: p.sizePx,
                      backgroundColor:
                        p.kind === 'gold'
                          ? 'rgba(242, 210, 139, 0.92)'
                          : 'rgba(255, 255, 255, 0.85)',
                      boxShadow:
                        p.kind === 'gold'
                          ? '0 0 8px rgba(242, 210, 139, 0.65)'
                          : 'none',
                    }}
                  />
                )}
              </div>
            ))}
          </div>

          <motion.div
            initial={{ scale: 0.94, y: 18, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.95, y: 14, opacity: 0 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="relative z-10 w-full max-w-[400px] max-h-[88vh] flex flex-col rounded-[28px] bg-[#FAF6EE] text-[#2A211C] shadow-[0_24px_70px_-10px_rgba(0,0,0,0.75)] border border-[#D8BE8C]/55 p-3"
          >
            <div className="flex-1 overflow-y-auto no-scrollbar rounded-[21px] border border-[#C9A66B]/35 px-6 py-6 sm:px-7 sm:py-7 flex flex-col">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 flex-1">
                  <span className="h-px flex-1 bg-[#C9A66B]/45" />
                  <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#8F1D2C]">
                    {CHRISTMAS_LETTER_SUBTITLE}
                  </span>
                  <span className="h-px flex-1 bg-[#C9A66B]/45" />
                </div>
                <button
                  type="button"
                  onClick={closeFullScreenModal}
                  className="w-8 h-8 rounded-full bg-[#EFE7D8] hover:bg-[#E6DBC6] flex items-center justify-center text-[#5C4B42] shrink-0"
                  aria-label="Fermer la carte de Noël"
                >
                  <X className="w-4 h-4" strokeWidth={2} />
                </button>
              </div>

              <h2 className="mt-4 text-center font-editorial text-[31px] sm:text-[34px] font-bold tracking-tight text-[#6B1222] leading-tight">
                {CHRISTMAS_LETTER_TITLE}
              </h2>

              <div className="mt-5 space-y-3.5 font-handwriting text-[23px] sm:text-[25px] leading-[1.35] text-[#2B211C]">
                {CHRISTMAS_LETTER_PARAGRAPHS.map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>

              {isWebVersion && (
                <p className="mt-4 font-handwriting text-[19px] sm:text-[21px] leading-[1.35] text-[#5C4B42]">
                  {CHRISTMAS_WEB_PS}
                </p>
              )}

              <div className="mt-6 pt-4 border-t border-[#C9A66B]/30 flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 font-handwriting text-[30px] font-bold text-[#6B1222] leading-none">
                  <Heart className="w-4 h-4 text-[#991B1B] fill-[#991B1B]" />
                  {CHRISTMAS_LETTER_SIGNATURE}
                </span>

                <button
                  type="button"
                  onClick={closeFullScreenModal}
                  className="px-4 py-2.5 rounded-xl bg-[#1C1917] text-[#FAF6EE] text-xs font-extrabold tracking-wide shadow-sm active:scale-95 transition-transform"
                >
                  Ouvrir mes cartes
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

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
                  {CHRISTMAS_LETTER_SUBTITLE}
                  {forcePreview ? ' · Aperçu' : ''}
                </p>
                <p className="text-sm font-extrabold tracking-tight leading-snug">
                  {CHRISTMAS_LETTER_TITLE}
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

      {typeof document !== 'undefined' ? createPortal(fullScreenModal, document.body) : fullScreenModal}
    </>
  );
};
