import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpCircle, Download, ExternalLink, Loader2, X } from 'lucide-react';
import { APP_VERSION, AccentColor } from '../types';
import { AvailableUpdate, UpdateService } from '../services/UpdateService';
import { getAccent } from '../utils/accentTheme';

interface UpdatePromptModalProps {
  update: AvailableUpdate;
  accentColor?: AccentColor;
  onDismiss: () => void;
}

export const UpdatePromptModal: React.FC<UpdatePromptModalProps> = ({
  update,
  accentColor,
  onDismiss,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const isOta = update.updateType === 'ota';
  const accent = getAccent(accentColor);

  const handleInstall = async () => {
    setDownloading(true);
    setProgress(0);
    setStatusMessage('Téléchargement...');
    try {
      const mode = await UpdateService.installUpdate(update, (pct) => {
        setProgress(pct);
        if (pct >= 90 && isOta) {
          setStatusMessage('Application de la mise à jour...');
        } else if (pct >= 100) {
          setStatusMessage('Confirmation système prête...');
        }
      });
      if (mode === 'permission-required') {
        setStatusMessage(
          'Autorisez « Installer des applications inconnues » pour Mes Cartes puis appuyez de nouveau sur Mettre à jour.'
        );
      } else if (mode === 'native-installer') {
        setStatusMessage('Validez la fenêtre système « Mettre à jour ».');
      } else if (mode === 'browser') {
        setStatusMessage('Téléchargement ouvert dans le navigateur.');
      }
    } catch {
      setStatusMessage('Échec de la mise à jour. Réessayez plus tard.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
    >
      <motion.div
        initial={{ y: 36, opacity: 0, scale: 0.97 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 36, opacity: 0, scale: 0.97 }}
        transition={{ type: 'spring', damping: 28, stiffness: 340 }}
        className="w-full max-w-md rounded-[28px] surface-card hc-surface shadow-2xl overflow-hidden safe-bottom"
      >
        <div className="p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`w-11 h-11 rounded-[14px] flex items-center justify-center shrink-0 shadow-sm ${accent.primaryBtn}`}
              >
                <ArrowUpCircle className="w-6 h-6" strokeWidth={2} fill="currentColor" fillOpacity={0.18} />
              </div>
              <div>
                <h2 className="text-base font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
                  Mise à jour v{update.version}
                </h2>
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Version actuelle : v{APP_VERSION}
                </p>
              </div>
            </div>

            {!downloading && (
              <button
                type="button"
                onClick={onDismiss}
                className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-500"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            )}
          </div>

          <p className="text-sm text-zinc-600 dark:text-zinc-300 hc-muted leading-relaxed">
            {isOta
              ? 'Mise à jour directe dans l’application, sans passer par Android. Vos cartes restent enregistrées.'
              : 'Une nouvelle version est prête. Vos cartes et catégories seront conservées.'}
          </p>

          {downloading && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                <span>{statusMessage || 'Téléchargement...'}</span>
                <span className="tabular-nums">{progress} %</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full transition-all duration-200 rounded-full"
                  style={{
                    width: `${Math.max(5, progress)}%`,
                    backgroundColor: accent.swatch,
                  }}
                />
              </div>
            </div>
          )}

          {!downloading && statusMessage && (
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {statusMessage}
            </p>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              disabled={downloading}
              onClick={onDismiss}
              className="flex-1 py-3.5 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-sm font-semibold disabled:opacity-50"
            >
              Plus tard
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={handleInstall}
              className={`flex-1 py-3.5 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-70 ${accent.primaryBtn}`}
            >
              {downloading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
                  <span>Installation...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" strokeWidth={2} />
                  <span>Mettre à jour</span>
                </>
              )}
            </button>
          </div>

          <a
            href={update.releaseUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center w-full gap-1 text-[11px] font-medium text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
          >
            <ExternalLink className="w-3 h-3" strokeWidth={1.75} />
            Voir sur GitHub
          </a>
        </div>
      </motion.div>
    </motion.div>
  );
};
