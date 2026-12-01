import React, { useEffect, useMemo, useState } from 'react';
import { getLocalLogoUrl } from '../data/frenchBrands';
import { LogoCacheService } from '../services/LogoCacheService';

interface BrandLogoProps {
  brandId?: string;
  brandName: string;
  domain?: string;
  preferredUrl?: string;
  cacheLocally?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'w-9 h-9 rounded-[11px] p-1',
  md: 'w-11 h-11 rounded-[14px] p-1.5',
  lg: 'w-14 h-14 rounded-2xl p-1.5',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  brandId,
  brandName,
  domain = '',
  preferredUrl,
  cacheLocally = false,
  size = 'md',
  className = '',
}) => {
  const cleanDomain = domain.trim().toLowerCase();
  const localLogoUrl = useMemo(
    () => getLocalLogoUrl(brandName, cleanDomain, brandId),
    [brandName, cleanDomain, brandId]
  );

  const candidates = useMemo(
    () => LogoCacheService.getDirectLogoUrls(cleanDomain, preferredUrl),
    [cleanDomain, preferredUrl]
  );

  const [localFailed, setLocalFailed] = useState(false);
  const [cachedDataUrl, setCachedDataUrl] = useState<string | null>(null);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [allFailed, setAllFailed] = useState(false);

  useEffect(() => {
    setLocalFailed(false);
  }, [localLogoUrl, cleanDomain, brandName]);

  useEffect(() => {
    let active = true;
    setCachedDataUrl(null);
    setCandidateIndex(0);
    setAllFailed(false);

    if (localLogoUrl && !localFailed) {
      return () => {
        active = false;
      };
    }

    if (!cleanDomain) {
      setAllFailed(true);
      return () => {
        active = false;
      };
    }

    LogoCacheService.getCachedLogo(cleanDomain).then((cached) => {
      if (!active) return;
      if (cached) {
        setCachedDataUrl(cached);
        return;
      }
      if (cacheLocally) {
        LogoCacheService.cacheLogo(cleanDomain, preferredUrl).then((stored) => {
          if (active && stored) {
            setCachedDataUrl(stored);
          }
        });
      }
    });

    return () => {
      active = false;
    };
  }, [localLogoUrl, localFailed, cleanDomain, preferredUrl, cacheLocally]);

  const activeSrc =
    localLogoUrl && !localFailed
      ? localLogoUrl
      : cachedDataUrl || (!allFailed ? candidates[candidateIndex] : null);

  const initials = useMemo(() => {
    const words = brandName.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return 'MC';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }, [brandName]);

  return (
    <div
      className={`${SIZE_CLASSES[size]} shrink-0 bg-white dark:bg-white ring-1 ring-black/8 shadow-[0_2px_8px_rgba(0,0,0,0.12)] flex items-center justify-center overflow-hidden ${className}`}
    >
      {activeSrc ? (
        <img
          src={activeSrc}
          alt={brandName}
          loading={localLogoUrl && !localFailed ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => {
            if (localLogoUrl && !localFailed) {
              setLocalFailed(true);
            } else if (cachedDataUrl) {
              setCachedDataUrl(null);
            } else if (candidateIndex + 1 < candidates.length) {
              setCandidateIndex((i) => i + 1);
            } else {
              setAllFailed(true);
            }
          }}
          className="w-full h-full object-contain select-none"
        />
      ) : (
        <span className="text-xs font-extrabold tracking-tight text-slate-700 select-none">
          {initials}
        </span>
      )}
    </div>
  );
};
