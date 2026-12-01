import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  Copy,
  Delete,
  Fingerprint,
  KeyRound,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AppSettings } from '../types';
import { BiometricService } from '../services/BiometricService';
import { HapticService } from '../services/HapticService';

interface SecurityLockModalProps {
  mode: 'unlock-app' | 'unlock-private' | 'setup-pin';
  settings: AppSettings;
  onUnlock: () => void;
  onPinConfigured?: (
    hash: string,
    salt: string,
    length: 4 | 6,
    recoveryHash: string,
    recoverySalt: string
  ) => Promise<void>;
  onCancel?: () => void;
}

export const SecurityLockModal: React.FC<SecurityLockModalProps> = ({
  mode,
  settings,
  onUnlock,
  onPinConfigured,
  onCancel,
}) => {
  const isSetup = mode === 'setup-pin';
  const [isResettingPin, setIsResettingPin] = useState(false);
  const isConfiguring = isSetup || isResettingPin;

  const [pinLength, setPinLength] = useState<4 | 6>(settings.pinLength || 4);
  const [enteredPin, setEnteredPin] = useState('');
  const [firstPinForSetup, setFirstPinForSetup] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [biometryAvailable, setBiometryAvailable] = useState(false);
  const [biometryLabel, setBiometryLabel] = useState('Empreinte / Code appareil');
  const [shake, setShake] = useState(false);
  const [verifying, setVerifying] = useState(false);

  // Secours / Anti-oubli du PIN
  const [showForgotPanel, setShowForgotPanel] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState('');
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [generatedRecoveryCode, setGeneratedRecoveryCode] = useState<string | null>(null);
  const [copiedRecovery, setCopiedRecovery] = useState(false);

  const biometricLaunchedRef = useRef(false);

  const triggerBiometricPrompt = useCallback(async () => {
    if (isConfiguring || !settings.biometricEnabled) return;
    const reason =
      mode === 'unlock-private'
        ? 'Accéder à votre dossier privé'
        : 'Déverrouiller votre portefeuille Mes Cartes';
    const ok = await BiometricService.authenticate(reason);
    if (ok) {
      await HapticService.success(settings.hapticIntensity);
      onUnlock();
    }
  }, [isConfiguring, mode, onUnlock, settings.biometricEnabled, settings.hapticIntensity]);

  useEffect(() => {
    let active = true;
    BiometricService.checkAvailability().then((info) => {
      if (!active) return;
      setBiometryAvailable(info.available);
      setBiometryLabel(info.label);
      if (
        info.available &&
        settings.biometricEnabled &&
        !isConfiguring &&
        !biometricLaunchedRef.current
      ) {
        biometricLaunchedRef.current = true;
        triggerBiometricPrompt();
      }
    });
    return () => {
      active = false;
    };
  }, [isConfiguring, settings.biometricEnabled, triggerBiometricPrompt]);

  const handleDigit = async (digit: string) => {
    if (verifying || enteredPin.length >= pinLength) return;
    HapticService.tap(settings.hapticIntensity);
    setErrorMsg(null);
    const next = enteredPin + digit;
    setEnteredPin(next);

    if (next.length !== pinLength) return;

    if (isConfiguring) {
      if (!firstPinForSetup) {
        setTimeout(() => {
          setFirstPinForSetup(next);
          setEnteredPin('');
        }, 160);
        return;
      }

      if (next === firstPinForSetup) {
        setVerifying(true);
        try {
          const recoveryCode = BiometricService.generateRecoveryCode();
          const [{ hash, salt }, { hash: recHash, salt: recSalt }] = await Promise.all([
            BiometricService.hashPin(next),
            BiometricService.hashRecoveryCode(recoveryCode),
          ]);
          await HapticService.success(settings.hapticIntensity);
          if (onPinConfigured) {
            await onPinConfigured(hash, salt, pinLength, recHash, recSalt);
          }
          setGeneratedRecoveryCode(recoveryCode);
        } finally {
          setVerifying(false);
        }
      } else {
        await HapticService.error(settings.hapticIntensity);
        setShake(true);
        setTimeout(() => setShake(false), 400);
        setErrorMsg('Les deux codes PIN ne correspondent pas.');
        setFirstPinForSetup(null);
        setEnteredPin('');
      }
      return;
    }

    setVerifying(true);
    try {
      const valid = await BiometricService.verifyPin(next, settings.pinHash, settings.pinSalt);
      if (valid) {
        await HapticService.success(settings.hapticIntensity);
        onUnlock();
      } else {
        await HapticService.error(settings.hapticIntensity);
        setShake(true);
        setTimeout(() => setShake(false), 400);
        setErrorMsg('Code PIN incorrect.');
        setEnteredPin('');
      }
    } finally {
      setVerifying(false);
    }
  };

  const handleBackspace = () => {
    if (verifying || enteredPin.length === 0) return;
    HapticService.tap(settings.hapticIntensity);
    setEnteredPin((prev) => prev.slice(0, -1));
  };

  const handleResetWithBiometry = async () => {
    setRecoveryError(null);
    const ok = await BiometricService.authenticate('Réinitialiser votre code PIN');
    if (ok) {
      await HapticService.success(settings.hapticIntensity);
      setShowForgotPanel(false);
      setIsResettingPin(true);
      setFirstPinForSetup(null);
      setEnteredPin('');
      setErrorMsg(null);
    } else {
      setRecoveryError('Authentification biométrique annulée.');
    }
  };

  const handleResetWithRecoveryCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError(null);
    const valid = await BiometricService.verifyRecoveryCode(
      recoveryInput,
      settings.recoveryCodeHash,
      settings.recoveryCodeSalt
    );
    if (valid) {
      await HapticService.success(settings.hapticIntensity);
      setShowForgotPanel(false);
      setIsResettingPin(true);
      setFirstPinForSetup(null);
      setEnteredPin('');
      setErrorMsg(null);
      setRecoveryInput('');
    } else {
      await HapticService.error(settings.hapticIntensity);
      setRecoveryError('Code de secours incorrect.');
    }
  };

  const handleCopyRecoveryCode = async () => {
    if (!generatedRecoveryCode) return;
    try {
      await navigator.clipboard.writeText(generatedRecoveryCode);
      setCopiedRecovery(true);
      setTimeout(() => setCopiedRecovery(false), 1800);
    } catch {
      // Non bloquant
    }
  };

  const title = generatedRecoveryCode
    ? 'Code de secours'
    : showForgotPanel
      ? 'Code PIN oublié'
      : isConfiguring
        ? firstPinForSetup
          ? 'Confirmer le code PIN'
          : isResettingPin
            ? 'Nouveau code PIN'
            : 'Créer un code PIN'
        : mode === 'unlock-private'
          ? 'Dossier privé'
          : 'Mes Cartes';

  const subtitle = generatedRecoveryCode
    ? 'Notez ce code en lieu sûr. Il permet de débloquer l’application si vous oubliez votre PIN.'
    : showForgotPanel
      ? 'Choisissez une méthode pour définir un nouveau code PIN'
      : isConfiguring
        ? `Code personnel à ${pinLength} chiffres`
        : settings.pinHash
          ? 'Saisissez votre code PIN ou utilisez la biométrie'
          : 'Authentifiez-vous avec la sécurité de votre téléphone';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[70] bg-[#0D0E12] text-white flex flex-col justify-between p-6 safe-top safe-bottom overflow-y-auto"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
          <ShieldCheck className="w-4 h-4 text-emerald-400" strokeWidth={1.75} />
          Coffre-fort local
        </div>
        {onCancel && !generatedRecoveryCode && (
          <button
            type="button"
            onClick={onCancel}
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center"
            aria-label="Annuler"
          >
            <X className="w-5 h-5" strokeWidth={1.75} />
          </button>
        )}
      </div>

      <div className="flex flex-col items-center text-center max-w-sm w-full mx-auto my-4">
        <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-center mb-4">
          {generatedRecoveryCode || showForgotPanel ? (
            <KeyRound className="w-6 h-6 text-amber-300" strokeWidth={1.75} />
          ) : (
            <Lock className="w-6 h-6 text-white" strokeWidth={1.75} />
          )}
        </div>

        <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
        <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">{subtitle}</p>

        {/* Écran 1 : Code de secours généré après création/réinitialisation du PIN */}
        {generatedRecoveryCode ? (
          <div className="w-full mt-7 space-y-4">
            <div className="p-5 rounded-2xl bg-white/10 border border-white/15">
              <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-2">
                Code personnel unique
              </p>
              <p className="font-mono text-2xl font-extrabold tracking-[0.18em] text-white select-all">
                {generatedRecoveryCode}
              </p>
            </div>

            <button
              type="button"
              onClick={handleCopyRecoveryCode}
              className="w-full py-3.5 rounded-2xl bg-white/10 hover:bg-white/15 text-sm font-bold flex items-center justify-center gap-2 transition-colors"
            >
              {copiedRecovery ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" strokeWidth={2.2} />
                  <span>Code copié</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" strokeWidth={2} />
                  <span>Copier le code</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onUnlock}
              className="w-full py-4 rounded-2xl bg-white text-slate-900 font-bold text-sm shadow-md active:scale-[0.98] transition-transform"
            >
              J’ai noté ce code
            </button>
          </div>
        ) : showForgotPanel ? (
          /* Écran 2 : Récupération / Réinitialisation en cas d'oubli */
          <div className="w-full mt-6 space-y-4 text-left">
            {biometryAvailable && settings.biometricEnabled && (
              <button
                type="button"
                onClick={handleResetWithBiometry}
                className="w-full py-4 px-4 rounded-2xl bg-white text-slate-900 font-bold text-sm flex items-center justify-center gap-2.5 shadow-sm active:scale-[0.98] transition-transform"
              >
                <Fingerprint className="w-5 h-5" strokeWidth={2} />
                <span>Réinitialiser avec {biometryLabel}</span>
              </button>
            )}

            {settings.recoveryCodeHash && settings.recoveryCodeSalt && (
              <form
                onSubmit={handleResetWithRecoveryCode}
                className="p-4 rounded-2xl bg-white/10 border border-white/15 space-y-3"
              >
                <label className="block text-xs font-semibold text-slate-300">
                  Saisir votre code de secours (8 caractères)
                </label>
                <input
                  type="text"
                  autoCapitalize="characters"
                  autoComplete="off"
                  value={recoveryInput}
                  onChange={(e) => {
                    setRecoveryInput(e.target.value.toUpperCase());
                    setRecoveryError(null);
                  }}
                  placeholder="Ex: XXXX-XXXX"
                  className="w-full px-3.5 py-3 rounded-xl bg-black/40 border border-white/15 font-mono text-base font-bold tracking-widest text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-400"
                />
                <button
                  type="submit"
                  disabled={BiometricService.normalizeRecoveryCode(recoveryInput).length < 8}
                  className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-sm font-bold transition-colors"
                >
                  Débloquer et changer le PIN
                </button>
              </form>
            )}

            {!settings.recoveryCodeHash && !(biometryAvailable && settings.biometricEnabled) && (
              <div className="p-4 rounded-2xl bg-white/10 border border-white/15 text-xs text-slate-300 leading-relaxed">
                Aucun code de secours n’est configuré sur cet ancien code PIN. Activez la biométrie dans les réglages de votre téléphone pour réinitialiser l’accès.
              </div>
            )}

            {recoveryError && (
              <p className="text-xs font-semibold text-rose-400 text-center">{recoveryError}</p>
            )}

            <button
              type="button"
              onClick={() => {
                setShowForgotPanel(false);
                setRecoveryError(null);
              }}
              className="w-full py-3 rounded-2xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-slate-200 text-center transition-colors"
            >
              Retour au code PIN
            </button>
          </div>
        ) : (
          /* Écran 3 : Pavé numérique PIN standard */
          <>
            {isConfiguring && !firstPinForSetup && (
              <div className="flex gap-1.5 mt-4 bg-white/10 p-1 rounded-xl">
                {([4, 6] as const).map((len) => (
                  <button
                    key={len}
                    type="button"
                    onClick={() => {
                      setPinLength(len);
                      setEnteredPin('');
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      pinLength === len ? 'bg-white text-slate-900' : 'text-slate-300'
                    }`}
                  >
                    {len} chiffres
                  </button>
                ))}
              </div>
            )}

            {(settings.pinHash || isConfiguring) && (
              <>
                <motion.div
                  animate={shake ? { x: [-8, 8, -6, 6, 0] } : {}}
                  transition={{ duration: 0.3 }}
                  className="flex items-center justify-center gap-4 my-7"
                >
                  {Array.from({ length: pinLength }).map((_, idx) => {
                    const filled = idx < enteredPin.length;
                    return (
                      <div
                        key={idx}
                        className={`w-3.5 h-3.5 rounded-full transition-all duration-150 ${
                          filled ? 'bg-white scale-110' : 'bg-white/20'
                        }`}
                      />
                    );
                  })}
                </motion.div>

                {errorMsg && (
                  <p className="text-xs font-semibold text-rose-400 mb-4">{errorMsg}</p>
                )}

                <div className="grid grid-cols-3 gap-3.5 w-full max-w-[272px]">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                    <button
                      key={digit}
                      type="button"
                      onClick={() => handleDigit(digit)}
                      className="h-16 rounded-full bg-white/10 hover:bg-white/15 active:bg-white/25 active:scale-95 text-2xl font-semibold transition-all flex items-center justify-center"
                    >
                      {digit}
                    </button>
                  ))}

                  {!isConfiguring && biometryAvailable && settings.biometricEnabled ? (
                    <button
                      type="button"
                      onClick={triggerBiometricPrompt}
                      className="h-16 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center text-blue-300"
                      aria-label="Authentification biométrique"
                    >
                      <Fingerprint className="w-7 h-7" strokeWidth={1.75} />
                    </button>
                  ) : (
                    <div />
                  )}

                  <button
                    type="button"
                    onClick={() => handleDigit('0')}
                    className="h-16 rounded-full bg-white/10 hover:bg-white/15 active:bg-white/25 active:scale-95 text-2xl font-semibold transition-all flex items-center justify-center"
                  >
                    0
                  </button>

                  <button
                    type="button"
                    onClick={handleBackspace}
                    className="h-16 rounded-full bg-transparent hover:bg-white/10 active:scale-95 flex items-center justify-center text-slate-300"
                    aria-label="Effacer"
                  >
                    <Delete className="w-6 h-6" strokeWidth={1.75} />
                  </button>
                </div>

                {!isConfiguring && settings.pinHash && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowForgotPanel(true);
                      setRecoveryError(null);
                    }}
                    className="mt-6 text-xs font-semibold text-slate-400 hover:text-white underline underline-offset-4 transition-colors"
                  >
                    Code PIN oublié ?
                  </button>
                )}
              </>
            )}

            {!isConfiguring && !settings.pinHash && biometryAvailable && settings.biometricEnabled && (
              <button
                type="button"
                onClick={triggerBiometricPrompt}
                className="mt-7 inline-flex items-center gap-2.5 px-6 py-3.5 rounded-2xl bg-white text-slate-900 font-bold text-sm shadow-sm active:scale-95 transition-transform"
              >
                <Fingerprint className="w-5 h-5" strokeWidth={1.75} />
                Déverrouiller ({biometryLabel})
              </button>
            )}
          </>
        )}
      </div>

      <p className="text-center text-[11px] text-slate-500">
        © Louis Martignon · @louismrtg
      </p>
    </motion.div>
  );
};
