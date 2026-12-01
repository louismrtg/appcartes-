import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Camera,
  Check,
  Globe,
  Image as ImageIcon,
  Keyboard,
  Loader2,
  MapPin,
  Plus,
  Search,
  Smartphone,
  Star,
  X,
} from 'lucide-react';
import { FRENCH_BRANDS, findBrandById } from '../data/frenchBrands';
import {
  BarcodeFormat,
  CardFolder,
  CardLocation,
  FrenchBrand,
  LoyaltyCard,
  getCardFolderIds,
} from '../types';
import { BARCODE_FORMAT_LABELS, BarcodeService } from '../services/BarcodeService';
import {
  LogoCacheService,
  OnlineBrandSuggestion,
  looksLikeDomain,
} from '../services/LogoCacheService';
import { LocationService, haversineDistanceMeters } from '../services/LocationService';
import { BrandLogo } from './BrandLogo';
import { BarcodeRenderer } from './BarcodeRenderer';
import { CameraScannerModal } from './CameraScannerModal';
import { FolderIcon } from './FolderIcon';

interface AddCardModalProps {
  folders: CardFolder[];
  editingCard?: LoyaltyCard | null;
  defaultFolderId?: string;
  registerBackHandler?: (handler: (() => boolean) | null) => void;
  onSave: (card: LoyaltyCard) => Promise<void>;
  onCreateFolder: (folder: CardFolder) => Promise<void>;
  onClose: () => void;
}

const NEW_CATEGORY_COLORS = [
  '#2563EB',
  '#16A34A',
  '#0284C7',
  '#EA580C',
  '#DC2626',
  '#6D28D9',
  '#DB2777',
  '#0F766E',
];

const CUSTOM_PALETTES = [
  { primary: '#1E293B', secondary: '#0F172A' },
  { primary: '#0055A4', secondary: '#00356B' },
  { primary: '#15803D', secondary: '#064E3B' },
  { primary: '#B91C1C', secondary: '#7F1D1D' },
  { primary: '#6D28D9', secondary: '#3B0764' },
  { primary: '#C2410C', secondary: '#7C2D12' },
  { primary: '#0F766E', secondary: '#134E4A' },
  { primary: '#BE185D', secondary: '#500724' },
];

export const AddCardModal: React.FC<AddCardModalProps> = ({
  folders,
  editingCard,
  defaultFolderId,
  registerBackHandler,
  onSave,
  onCreateFolder,
  onClose,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(editingCard ? 3 : 1);
  const [brandQuery, setBrandQuery] = useState('');
  const [onlineResults, setOnlineResults] = useState<OnlineBrandSuggestion[]>([]);
  const [searchingOnline, setSearchingOnline] = useState(false);

  const [brandId, setBrandId] = useState(editingCard?.brandId || 'custom');
  const [brandName, setBrandName] = useState(editingCard?.brandName || '');
  const [domain, setDomain] = useState(editingCard?.domain || '');
  const [customName, setCustomName] = useState(editingCard?.customName || '');
  const [barcodeValue, setBarcodeValue] = useState(editingCard?.barcodeValue || '');
  const [barcodeFormat, setBarcodeFormat] = useState<BarcodeFormat>(
    editingCard?.barcodeFormat || 'EAN_13'
  );
  const [selectedFolderIds, setSelectedFolderIds] = useState<string[]>(() => {
    if (editingCard) {
      const existing = getCardFolderIds(editingCard);
      return existing.length > 0 ? existing : folders[0]?.id ? [folders[0].id] : [];
    }
    if (defaultFolderId) return [defaultFolderId];
    return folders[0]?.id ? [folders[0].id] : [];
  });
  const [showNewCategoryBox, setShowNewCategoryBox] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryColor, setNewCategoryColor] = useState(NEW_CATEGORY_COLORS[0]);
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [notes, setNotes] = useState(editingCard?.notes || '');
  const [balance, setBalance] = useState(editingCard?.balance || '');
  const [expiryDate, setExpiryDate] = useState(editingCard?.expiryDate || '');
  const [locations, setLocations] = useState<CardLocation[]>(editingCard?.locations || []);
  const [locating, setLocating] = useState(false);
  const [locationFeedback, setLocationFeedback] = useState<string | null>(null);
  const [isFavorite, setIsFavorite] = useState(editingCard?.isFavorite || false);
  const [isPinnedWidget, setIsPinnedWidget] = useState(editingCard?.isPinnedWidget || false);
  const [primaryColor, setPrimaryColor] = useState(editingCard?.primaryColor || '#1E293B');
  const [secondaryColor, setSecondaryColor] = useState(
    editingCard?.secondaryColor || '#0F172A'
  );
  const [textColor] = useState(editingCard?.textColor || '#FFFFFF');

  const [scannerOpen, setScannerOpen] = useState(false);
  const [showManualBox, setShowManualBox] = useState(Boolean(editingCard));
  const [imageDecoding, setImageDecoding] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);

  const filteredLocalBrands = useMemo(() => {
    const normalizeSearch = (raw: string) =>
      raw
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
    const q = normalizeSearch(brandQuery);
    if (!q) return FRENCH_BRANDS;
    return FRENCH_BRANDS.filter(
      (b) =>
        normalizeSearch(b.name).includes(q) ||
        normalizeSearch(b.category).includes(q) ||
        Boolean(b.aliases?.some((alias) => normalizeSearch(alias).includes(q))) ||
        b.keywords.some((kw) => normalizeSearch(kw).includes(q))
    );
  }, [brandQuery]);

  // Recherche dynamique en ligne via Clearbit Autocomplete si peu ou pas de correspondance locale
  useEffect(() => {
    const q = brandQuery.trim();
    if (q.length < 2) {
      setOnlineResults([]);
      setSearchingOnline(false);
      return;
    }

    let cancelled = false;
    setSearchingOnline(true);

    const timer = setTimeout(async () => {
      const suggestions = await LogoCacheService.searchBrandsOnline(q);
      if (cancelled) return;

      const existingDomains = new Set(
        filteredLocalBrands.map((b) => b.domain.toLowerCase())
      );
      setOnlineResults(
        suggestions.filter((s) => !existingDomains.has(s.domain.toLowerCase()))
      );
      setSearchingOnline(false);
    }, 320);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [brandQuery, filteredLocalBrands]);

  const handleSelectLocalBrand = (brand: FrenchBrand) => {
    setBrandId(brand.id);
    setBrandName(brand.name);
    setDomain(brand.domain);
    setCustomName(brand.name);
    setBarcodeFormat(brand.defaultFormat);
    setPrimaryColor(brand.primaryColor);
    setSecondaryColor(brand.secondaryColor);
    if (!brand.localLogo) {
      LogoCacheService.cacheLogo(brand.domain);
    }

    const matchingFolder = folders.find((f) => f.id === brand.defaultFolderId);
    if (!defaultFolderId && matchingFolder) {
      setSelectedFolderIds([matchingFolder.id]);
    }
    setCaptureError(null);
    setStep(2);
  };

  const toggleFolderSelection = (id: string) => {
    setSelectedFolderIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCreateInlineCategory = async () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed || creatingCategory) return;

    setCreatingCategory(true);
    try {
      const folder: CardFolder = {
        id: `folder-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: trimmed,
        color: newCategoryColor,
        icon: 'folder',
        isPrivate: false,
        order: folders.length + 1,
        createdAt: Date.now(),
      };
      await onCreateFolder(folder);
      setSelectedFolderIds((prev) => [...prev, folder.id]);
      setNewCategoryName('');
      setShowNewCategoryBox(false);
    } finally {
      setCreatingCategory(false);
    }
  };

  const handleSelectOnlineBrand = (suggestion: OnlineBrandSuggestion) => {
    setBrandId(`online-${suggestion.domain}`);
    setBrandName(suggestion.name);
    setDomain(suggestion.domain);
    setCustomName(suggestion.name);
    setBarcodeFormat('EAN_13');
    setPrimaryColor('#1E293B');
    setSecondaryColor('#0F172A');
    LogoCacheService.cacheLogo(suggestion.domain, suggestion.logoUrl);
    setCaptureError(null);
    setStep(2);
  };

  const handleCreateCustomBrand = () => {
    const label = brandQuery.trim() || 'Autre enseigne';
    const directDomain = looksLikeDomain(label);
    const matchedOnline = onlineResults.find((item) => {
      const nItem = item.name.trim().toLowerCase();
      const nLabel = label.toLowerCase();
      return nItem === nLabel || nItem.startsWith(nLabel) || nLabel.startsWith(nItem);
    });
    const initialDomain = directDomain || matchedOnline?.domain || '';

    setBrandId('custom');
    setBrandName(label);
    setDomain(initialDomain);
    setCustomName(label);
    setBarcodeFormat('CODE_128');
    setPrimaryColor('#1E293B');
    setSecondaryColor('#0F172A');
    setCaptureError(null);
    setStep(2);

    if (!initialDomain && label !== 'Autre enseigne') {
      LogoCacheService.resolveDomainFromBrandName(label).then((found) => {
        if (found) {
          setDomain((prev) => prev || found);
          LogoCacheService.cacheLogo(found);
        }
      });
    } else if (initialDomain) {
      LogoCacheService.cacheLogo(initialDomain);
    }
  };

  const handleGalleryFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImageDecoding(true);
    setCaptureError(null);
    try {
      const result = await BarcodeService.scanFromImageFile(file);
      setBarcodeValue(result.value);
      setBarcodeFormat(result.format);
      setStep(3);
    } catch (err) {
      setCaptureError(
        err instanceof Error
          ? err.message
          : 'Aucun code-barres détecté sur cette image, vous pouvez saisir le numéro manuellement.'
      );
      setShowManualBox(true);
      setTimeout(() => manualInputRef.current?.focus(), 120);
    } finally {
      setImageDecoding(false);
    }
  };

  const handleManualNext = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = barcodeValue.trim();
    if (!cleaned) return;
    setBarcodeValue(cleaned);
    setBarcodeFormat(BarcodeService.detectFormat(cleaned));
    setStep(3);
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = barcodeValue.trim();
    if (!cleanCode) return;

    setSaving(true);
    try {
      const now = Date.now();
      const resolvedBrandName = brandName.trim() || 'Carte de fidélité';
      const knownBrand = findBrandById(brandId);
      const resolvedDomain = domain || knownBrand?.domain || '';

      if (resolvedDomain && !knownBrand?.localLogo) {
        await LogoCacheService.cacheLogo(resolvedDomain).catch(() => {});
      }

      const normalizedFolderIds =
        selectedFolderIds.length > 0
          ? selectedFolderIds
          : folders[0]?.id
            ? [folders[0].id]
            : ['folder-supermarches'];

      const card: LoyaltyCard = {
        id: editingCard?.id || `card-${now}-${Math.random().toString(36).slice(2, 7)}`,
        brandId,
        brandName: resolvedBrandName,
        domain: resolvedDomain,
        customName: customName.trim() || resolvedBrandName,
        barcodeValue: cleanCode,
        barcodeFormat,
        folderId: normalizedFolderIds[0],
        folderIds: normalizedFolderIds,
        primaryColor,
        secondaryColor,
        textColor,
        notes: notes.trim() || undefined,
        balance: balance.trim() || undefined,
        expiryDate: expiryDate.trim() || undefined,
        locations: locations.length > 0 ? locations : undefined,
        isFavorite,
        isPinnedWidget,
        widgetOrder: editingCard?.widgetOrder ?? (isPinnedWidget ? 10 : 99),
        isMainWidgetCard: editingCard?.isMainWidgetCard,
        usageCount: editingCard?.usageCount ?? 0,
        lastUsedAt: editingCard?.lastUsedAt,
        createdAt: editingCard?.createdAt ?? now,
        updatedAt: now,
      };

      await onSave(card);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  // Gestion du bouton Retour Android (Scanner -> Étape précédente -> Fermeture)
  useEffect(() => {
    if (!registerBackHandler) return;
    registerBackHandler(() => {
      if (scannerOpen) {
        setScannerOpen(false);
        return true;
      }
      if (!editingCard && step > 1) {
        setStep((s) => (s === 3 ? 2 : 1));
        return true;
      }
      return false;
    });
    return () => registerBackHandler(null);
  }, [registerBackHandler, scannerOpen, editingCard, step]);

  const stepTitles = {
    1: 'Choisir un magasin',
    2: 'Ajouter le numéro',
    3: editingCard ? 'Modifier la carte' : 'Détails de la carte',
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
        transition={{ type: 'spring', damping: 30, stiffness: 320 }}
        className="w-full sm:max-w-xl h-[92dvh] sm:h-auto sm:max-h-[90dvh] bg-[#F3F1EC] dark:bg-[#111113] rounded-t-[28px] sm:rounded-[28px] shadow-2xl flex flex-col overflow-hidden safe-bottom"
      >
        {/* Header */}
        <div className="px-5 pt-4 pb-3.5 bg-[#F3F1EC]/95 dark:bg-[#111113]/95 backdrop-blur-md border-b border-zinc-200/70 dark:border-zinc-800/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {step > 1 && !editingCard && (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="w-9 h-9 rounded-full surface-card flex items-center justify-center text-zinc-700 dark:text-zinc-200 shrink-0 active:scale-95 transition-transform"
                aria-label="Retour"
              >
                <ArrowLeft className="w-4 h-4" strokeWidth={2} />
              </button>
            )}
            <div className="min-w-0">
              {!editingCard && (
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-zinc-500 dark:text-zinc-400">
                  Étape {step} sur 3
                </p>
              )}
              <h2 className="text-[18px] font-bold tracking-tight text-zinc-900 dark:text-zinc-50 truncate">
                {stepTitles[step]}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full surface-card flex items-center justify-center text-zinc-500 dark:text-zinc-400 shrink-0 active:scale-95 transition-transform"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" strokeWidth={2} />
          </button>
        </div>

        {/* ÉTAPE 1 : Catalogue 126 enseignes + recherche en ligne */}
        {step === 1 && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="px-4 pt-3 pb-3 border-b border-zinc-200/70 dark:border-zinc-800/80">
              <div className="relative">
                <Search
                  className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                  strokeWidth={2}
                />
                <input
                  type="search"
                  autoFocus
                  value={brandQuery}
                  onChange={(e) => setBrandQuery(e.target.value)}
                  placeholder="Rechercher un magasin..."
                  className="w-full pl-10 pr-4 py-3 rounded-2xl surface-card text-sm font-medium text-zinc-900 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {filteredLocalBrands.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {filteredLocalBrands.map((brand) => (
                    <button
                      key={brand.id}
                      type="button"
                      onClick={() => handleSelectLocalBrand(brand)}
                      className="p-3 rounded-2xl surface-card flex items-center gap-3 text-left transition-transform active:scale-[0.98]"
                    >
                      <BrandLogo
                        brandId={brand.id}
                        brandName={brand.name}
                        domain={brand.domain}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-zinc-900 dark:text-zinc-50 truncate">
                          {brand.name}
                        </p>
                        <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate">
                          {brand.category}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {/* Résultats dynamiques en ligne */}
              {(searchingOnline || onlineResults.length > 0) && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                    {searchingOnline ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2} />
                    ) : (
                      <Globe className="w-3.5 h-3.5" strokeWidth={2} />
                    )}
                    <span>Résultats en ligne</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {onlineResults.map((item) => (
                      <button
                        key={item.domain}
                        type="button"
                        onClick={() => handleSelectOnlineBrand(item)}
                        className="p-3 rounded-2xl surface-card flex items-center gap-3 text-left transition-transform active:scale-[0.98]"
                      >
                        <BrandLogo
                          brandName={item.name}
                          domain={item.domain}
                          preferredUrl={item.logoUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-zinc-900 dark:text-zinc-50 truncate">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            {item.domain}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Option autre enseigne */}
              <button
                type="button"
                onClick={handleCreateCustomBrand}
                className="w-full p-4 rounded-2xl surface-card border-dashed flex items-center justify-center gap-2 text-sm font-semibold text-zinc-700 dark:text-zinc-200 transition-transform active:scale-[0.99]"
              >
                <Plus className="w-4 h-4" strokeWidth={2.2} />
                {brandQuery.trim()
                  ? `Ajouter "${brandQuery.trim()}" manuellement`
                  : 'Autre enseigne personnalisée'}
              </button>
            </div>
          </div>
        )}

        {/* ÉTAPE 2 : Capturer le numéro (3 méthodes fiables) */}
        {step === 2 && (
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            <div className="p-4 rounded-2xl surface-card flex items-center gap-3">
              <BrandLogo brandId={brandId} brandName={brandName} domain={domain} size="md" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Enseigne sélectionnée
                </p>
                <p className="text-base font-bold text-zinc-900 dark:text-zinc-50 truncate">
                  {brandName}
                </p>
              </div>
            </div>

            {captureError && (
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200 text-sm font-medium">
                {captureError}
              </div>
            )}

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => {
                  setCaptureError(null);
                  setScannerOpen(true);
                }}
                className="w-full p-4 rounded-2xl bg-zinc-900 dark:bg-zinc-50 text-white dark:text-zinc-900 font-semibold text-left flex items-center gap-4 shadow-md active:scale-[0.99] transition-transform"
              >
                <div className="w-11 h-11 rounded-[13px] bg-white/15 dark:bg-zinc-900/12 flex items-center justify-center shrink-0">
                  <Camera className="w-5 h-5" strokeWidth={2} fill="currentColor" fillOpacity={0.2} />
                </div>
                <div>
                  <p className="font-bold text-[15px]">Scanner avec l’appareil photo</p>
                  <p className="text-xs opacity-75">
                    Lecture instantanée du code-barres physique
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={imageDecoding}
                onClick={() => {
                  setCaptureError(null);
                  galleryInputRef.current?.click();
                }}
                className="w-full p-4 rounded-2xl surface-card text-zinc-900 dark:text-zinc-50 font-semibold text-left flex items-center gap-4 active:scale-[0.99] transition-transform disabled:opacity-60"
              >
                <div className="w-11 h-11 rounded-[13px] bg-blue-500/12 dark:bg-blue-400/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  {imageDecoding ? (
                    <Loader2 className="w-5 h-5 animate-spin" strokeWidth={2} />
                  ) : (
                    <ImageIcon className="w-5 h-5" strokeWidth={2} fill="currentColor" fillOpacity={0.18} />
                  )}
                </div>
                <div>
                  <p className="font-bold text-[15px]">
                    {imageDecoding
                      ? 'Analyse de l’image en cours...'
                      : 'Importer depuis la galerie / une image'}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Photo ou capture d’écran contenant un code-barres
                  </p>
                </div>
              </button>

              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                onChange={handleGalleryFileChange}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => {
                  setShowManualBox(true);
                  setTimeout(() => manualInputRef.current?.focus(), 80);
                }}
                className="w-full p-4 rounded-2xl surface-card text-zinc-900 dark:text-zinc-50 font-semibold text-left flex items-center gap-4 active:scale-[0.99] transition-transform"
              >
                <div className="w-11 h-11 rounded-[13px] bg-amber-500/12 dark:bg-amber-400/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Keyboard className="w-5 h-5" strokeWidth={2} fill="currentColor" fillOpacity={0.18} />
                </div>
                <div>
                  <p className="font-bold text-[15px]">Saisir manuellement</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Taper le numéro inscrit sous le code-barres
                  </p>
                </div>
              </button>
            </div>

            {showManualBox && (
              <form
                onSubmit={handleManualNext}
                className="p-4 rounded-2xl surface-card space-y-3"
              >
                <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-zinc-500 dark:text-zinc-400">
                  Numéro de la carte
                </label>
                <input
                  ref={manualInputRef}
                  type="text"
                  required
                  value={barcodeValue}
                  onChange={(e) => {
                    setBarcodeValue(e.target.value);
                    if (e.target.value.trim().length >= 6) {
                      setBarcodeFormat(BarcodeService.detectFormat(e.target.value));
                    }
                  }}
                  placeholder="Ex: 3560070472857"
                  className="w-full px-4 py-3.5 rounded-xl bg-[#F3F1EC] dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 font-mono text-base font-bold tracking-wider text-zinc-900 dark:text-zinc-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {barcodeValue.trim().length > 0 && (
                  <BarcodeRenderer value={barcodeValue} format={barcodeFormat} size="preview" />
                )}
                <button
                  type="submit"
                  disabled={!barcodeValue.trim()}
                  className="w-full py-3.5 rounded-xl bg-zinc-900 dark:bg-zinc-50 text-white dark:text-zinc-900 disabled:opacity-40 font-bold text-sm transition-colors"
                >
                  Continuer
                </button>
              </form>
            )}
          </div>
        )}

        {/* ÉTAPE 3 : Validation rapide */}
        {step === 3 && (
          <form onSubmit={handleSaveCard} className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Aperçu carte + choix de couleur */}
            <div className="space-y-2.5">
              <div
                className="relative overflow-hidden rounded-[22px] p-4 flex items-center justify-between gap-3 text-white card-grain card-rim"
                style={{
                  background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
                  boxShadow: `0 12px 24px -10px ${primaryColor}66`,
                }}
              >
                <div className="relative z-10 flex items-center gap-3 min-w-0">
                  <BrandLogo
                    brandId={brandId}
                    brandName={brandName || 'Carte'}
                    domain={domain}
                    size="md"
                  />
                  <div className="min-w-0">
                    <p className="text-base font-bold truncate">
                      {customName || brandName || 'Ma carte'}
                    </p>
                    <p className="text-xs font-mono opacity-85 truncate">
                      {BarcodeService.formatDisplayNumber(barcodeValue, barcodeFormat)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Couleur de la carte
                </span>
                <div className="flex items-center gap-1.5 flex-wrap justify-end">
                  {CUSTOM_PALETTES.map((p) => {
                    const active = primaryColor.toLowerCase() === p.primary.toLowerCase();
                    return (
                      <button
                        key={p.primary}
                        type="button"
                        onClick={() => {
                          setPrimaryColor(p.primary);
                          setSecondaryColor(p.secondary);
                        }}
                        className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform active:scale-90 ${
                          active ? 'ring-2 ring-offset-2 ring-zinc-900 dark:ring-white dark:ring-offset-[#111113]' : ''
                        }`}
                        style={{ backgroundColor: p.primary }}
                        aria-label={`Couleur ${p.primary}`}
                      >
                        {active && <Check className="w-3 h-3 text-white" strokeWidth={2.5} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {editingCard && (
              <div className="p-4 rounded-2xl surface-card space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold uppercase tracking-[0.06em] text-zinc-500 dark:text-zinc-400">
                    Numéro &amp; Format
                  </label>
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400"
                  >
                    <Camera className="w-3.5 h-3.5" strokeWidth={2} />
                    Rescanner
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={barcodeValue}
                  onChange={(e) => setBarcodeValue(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F1EC] dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 font-mono text-sm font-bold text-zinc-900 dark:text-zinc-50"
                />
                <select
                  value={barcodeFormat}
                  onChange={(e) => setBarcodeFormat(e.target.value as BarcodeFormat)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F1EC] dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-sm font-medium text-zinc-900 dark:text-zinc-50"
                >
                  {(Object.keys(BARCODE_FORMAT_LABELS) as BarcodeFormat[]).map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {BARCODE_FORMAT_LABELS[fmt]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="p-4 rounded-2xl surface-card space-y-3">
              {brandId === 'custom' && (
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                    Nom de l’enseigne
                  </label>
                  <input
                    type="text"
                    required
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F1EC] dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-sm font-semibold text-zinc-900 dark:text-zinc-50"
                  />
                </div>
              )}

              {(brandId === 'custom' ||
                (Boolean(editingCard) && !findBrandById(brandId)?.localLogo)) && (
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                    Site web (pour le logo)
                  </label>
                  <input
                    type="text"
                    value={domain}
                    onChange={(e) =>
                      setDomain(
                        e.target.value
                          .replace(/^https?:\/\//i, '')
                          .split('/')[0]
                          .trim()
                          .toLowerCase()
                      )
                    }
                    placeholder="ex. enseigne.fr"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F1EC] dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-50"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                  Nom de la carte
                </label>
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder={brandName || 'Ex: Leclerc'}
                  className="w-full px-3.5 py-3 rounded-xl bg-[#F3F1EC] dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-sm font-semibold text-zinc-900 dark:text-zinc-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                    Catégories (un ou plusieurs choix)
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowNewCategoryBox((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                    Nouvelle catégorie
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {folders.map((folder) => {
                    const selected = selectedFolderIds.includes(folder.id);
                    return (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={() => toggleFolderSelection(folder.id)}
                        className={`inline-flex items-center gap-2 px-3 py-2 rounded-full text-xs font-semibold border transition-all active:scale-95 ${
                          selected
                            ? 'bg-zinc-900 dark:bg-zinc-50 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-50 shadow-xs'
                            : 'bg-[#F3F1EC] dark:bg-[#111113] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                        }`}
                      >
                        <span
                          className="w-5 h-5 rounded-full flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: folder.color }}
                        >
                          <FolderIcon icon={folder.icon} className="w-3 h-3" />
                        </span>
                        <span>{folder.name}</span>
                        {selected && <Check className="w-3.5 h-3.5" strokeWidth={2.25} />}
                      </button>
                    );
                  })}
                </div>

                <AnimatePresence>
                  {showNewCategoryBox && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="mt-3 p-3 rounded-xl bg-[#F3F1EC] dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={newCategoryName}
                            onChange={(e) => setNewCategoryName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleCreateInlineCategory();
                              }
                            }}
                            placeholder="Nom de la nouvelle catégorie..."
                            className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-[#1C1D22] border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-900 dark:text-zinc-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          <button
                            type="button"
                            disabled={!newCategoryName.trim() || creatingCategory}
                            onClick={handleCreateInlineCategory}
                            className="px-3.5 py-2 rounded-lg bg-zinc-900 dark:bg-zinc-50 text-white dark:text-zinc-900 disabled:opacity-40 text-xs font-bold shrink-0"
                          >
                            {creatingCategory ? 'Ajout...' : 'Créer'}
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {NEW_CATEGORY_COLORS.map((color) => (
                            <button
                              key={color}
                              type="button"
                              onClick={() => setNewCategoryColor(color)}
                              className="w-6 h-6 rounded-full flex items-center justify-center transition-transform active:scale-90"
                              style={{ backgroundColor: color }}
                              aria-label={`Couleur ${color}`}
                            >
                              {newCategoryColor === color && (
                                <Check className="w-3.5 h-3.5 text-white" strokeWidth={2.5} />
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                  Note personnelle (optionnel)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex: Code PIN ou information utile"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F1EC] dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-50"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                    Solde / Avoir (optionnel)
                  </label>
                  <input
                    type="text"
                    value={balance}
                    onChange={(e) => setBalance(e.target.value)}
                    placeholder="Ex: 45,00 €"
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F3F1EC] dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                    Expiration (optionnel)
                  </label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F3F1EC] dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-50"
                  />
                </div>
              </div>

              <div className="pt-1 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={locating}
                    onClick={async () => {
                      setLocating(true);
                      setLocationFeedback(null);
                      try {
                        const res = await LocationService.captureCurrentLocation();
                        if (!res.ok) {
                          setLocationFeedback(res.message);
                          return;
                        }
                        const rounded: CardLocation = {
                          lat: Number(res.coords.lat.toFixed(6)),
                          lng: Number(res.coords.lng.toFixed(6)),
                          label: (customName || brandName || '').trim() || undefined,
                        };
                        setLocations((prev) => {
                          if (prev.some((loc) => haversineDistanceMeters(loc, rounded) < 150)) {
                            return prev;
                          }
                          return [...prev, rounded];
                        });
                        setLocationFeedback('Position du magasin mémorisée.');
                      } finally {
                        setLocating(false);
                      }
                    }}
                    className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#F3F1EC] dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs font-bold text-zinc-800 dark:text-zinc-100 active:scale-95 transition-transform disabled:opacity-50"
                  >
                    {locating ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" strokeWidth={2} />
                    ) : (
                      <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" strokeWidth={2} />
                    )}
                    Mémoriser ce magasin ici
                  </button>

                  {locations.length > 0 && (
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        {locations.length} {locations.length > 1 ? 'adresses' : 'adresse'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setLocations([]);
                          setLocationFeedback(null);
                        }}
                        className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                      >
                        Effacer
                      </button>
                    </div>
                  )}
                </div>

                {locations.some((loc) => Boolean(loc.label)) && (
                  <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate">
                    Lieux : {locations.map((loc) => loc.label).filter(Boolean).join(' · ')}
                  </p>
                )}

                {locationFeedback && (
                  <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    {locationFeedback}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setIsFavorite((v) => !v)}
                className={`p-3.5 rounded-2xl border flex items-center justify-between text-xs font-semibold transition-all active:scale-[0.99] ${
                  isFavorite
                    ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                    : 'surface-card text-zinc-700 dark:text-zinc-300'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Star
                    strokeWidth={2}
                    className={`w-4 h-4 ${isFavorite ? 'fill-amber-400 text-amber-500' : ''}`}
                  />
                  Favori
                </span>
                {isFavorite && <Check className="w-4 h-4" strokeWidth={2.2} />}
              </button>

              <button
                type="button"
                onClick={() => setIsPinnedWidget((v) => !v)}
                className={`p-3.5 rounded-2xl border flex items-center justify-between text-xs font-semibold transition-all active:scale-[0.99] ${
                  isPinnedWidget
                    ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300'
                    : 'surface-card text-zinc-700 dark:text-zinc-300'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Smartphone className="w-4 h-4" strokeWidth={2} fill="currentColor" fillOpacity={0.18} />
                  Widget accueil
                </span>
                {isPinnedWidget && <Check className="w-4 h-4" strokeWidth={2.2} />}
              </button>
            </div>

            <button
              type="submit"
              disabled={saving || !barcodeValue.trim()}
              className="w-full py-4 rounded-2xl bg-zinc-900 dark:bg-zinc-50 text-white dark:text-zinc-900 font-bold text-base shadow-md disabled:opacity-50 active:scale-[0.99] transition-all"
            >
              {saving
                ? 'Enregistrement...'
                : editingCard
                  ? 'Enregistrer les modifications'
                  : 'Enregistrer la carte'}
            </button>
          </form>
        )}
      </motion.div>

      <AnimatePresence>
        {scannerOpen && (
          <CameraScannerModal
            onClose={() => setScannerOpen(false)}
            onResult={(result) => {
              setBarcodeValue(result.value);
              setBarcodeFormat(result.format);
              setScannerOpen(false);
              setStep(3);
            }}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
};
