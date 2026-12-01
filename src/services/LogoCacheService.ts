import { db } from './StorageService';

export interface OnlineBrandSuggestion {
  name: string;
  domain: string;
  logoUrl: string;
}

const MEMORY_CACHE = new Map<string, string>();
const INFLIGHT_CACHE = new Map<string, Promise<string | null>>();
const DOMAIN_LOOKUP_CACHE = new Map<string, string | null>();
const DOMAIN_INFLIGHT_CACHE = new Map<string, Promise<string | null>>();

const DOMAIN_REGEX = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;

function normalizeDomainInput(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/^www\./, '');
}

function normalizeLabel(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function looksLikeDomain(raw: string): string | null {
  const cleaned = normalizeDomainInput(raw);
  if (!cleaned || /\s/.test(cleaned)) return null;
  if (DOMAIN_REGEX.test(cleaned)) return cleaned;
  return null;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Conversion Base64 impossible'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('Erreur lecture Blob'));
    reader.readAsDataURL(blob);
  });
}

function isUsablePreferredUrl(url?: string | null): url is string {
  if (!url) return false;
  return !url.toLowerCase().includes('logo.clearbit.com');
}

class LogoCacheServiceImpl {
  getDirectLogoUrls(domain: string, preferredUrl?: string | null): string[] {
    const cleanDomain = normalizeDomainInput(domain);
    const urls: string[] = [];
    if (isUsablePreferredUrl(preferredUrl)) urls.push(preferredUrl);
    if (cleanDomain) {
      urls.push(`https://www.google.com/s2/favicons?domain=${cleanDomain}&sz=256`);
      urls.push(`https://icon.horse/icon/${cleanDomain}`);
      urls.push(`https://icons.duckduckgo.com/ip3/${cleanDomain}.ico`);
      urls.push(`https://${cleanDomain}/favicon.ico`);
    }
    return Array.from(new Set(urls));
  }

  async getCachedLogo(domain: string): Promise<string | null> {
    const key = normalizeDomainInput(domain);
    if (!key) return null;
    if (MEMORY_CACHE.has(key)) {
      return MEMORY_CACHE.get(key) || null;
    }
    try {
      const record = await db.logoCache.get(key);
      if (record?.dataUrl) {
        MEMORY_CACHE.set(key, record.dataUrl);
        return record.dataUrl;
      }
    } catch {
      // Ignore IndexedDB transient errors
    }
    return null;
  }

  async cacheLogo(domain: string, explicitUrl?: string | null): Promise<string | null> {
    const key = normalizeDomainInput(domain);
    if (!key) return null;

    const existing = await this.getCachedLogo(key);
    if (existing) return existing;

    if (INFLIGHT_CACHE.has(key)) {
      return INFLIGHT_CACHE.get(key) || null;
    }

    const task = (async () => {
      const corsCandidates = [
        isUsablePreferredUrl(explicitUrl) ? explicitUrl : null,
        `https://icon.horse/icon/${key}`,
      ].filter((u): u is string => Boolean(u));

      for (const url of corsCandidates) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 4000);
          const response = await fetch(url, { signal: controller.signal, mode: 'cors' });
          clearTimeout(timer);

          if (!response.ok) continue;
          const contentType = response.headers.get('content-type') || '';
          if (!contentType.startsWith('image/')) continue;

          const blob = await response.blob();
          if (blob.size < 64) continue;

          const dataUrl = await blobToDataUrl(blob);
          MEMORY_CACHE.set(key, dataUrl);
          await db.logoCache.put({
            domain: key,
            dataUrl,
            updatedAt: Date.now(),
          });
          return dataUrl;
        } catch {
          // Essaie le candidat suivant
        }
      }
      return null;
    })();

    INFLIGHT_CACHE.set(key, task);
    try {
      return await task;
    } finally {
      INFLIGHT_CACHE.delete(key);
    }
  }

  async searchBrandsOnline(query: string): Promise<OnlineBrandSuggestion[]> {
    const trimmed = query.trim();
    if (trimmed.length < 2) return [];

    const directDomain = looksLikeDomain(trimmed);
    const results: OnlineBrandSuggestion[] = [];
    const seenDomains = new Set<string>();

    if (directDomain) {
      seenDomains.add(directDomain);
      results.push({
        name: directDomain,
        domain: directDomain,
        logoUrl: `https://www.google.com/s2/favicons?domain=${directDomain}&sz=256`,
      });
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const response = await fetch(
        `https://autocomplete.clearbit.com/v1/companies/suggest?query=${encodeURIComponent(trimmed)}`,
        { signal: controller.signal }
      );
      clearTimeout(timer);

      if (!response.ok) return results;
      const raw = (await response.json()) as Array<{
        name?: string;
        domain?: string;
        logo?: string | null;
      }>;

      if (!Array.isArray(raw)) return results;
      for (const item of raw.slice(0, 8)) {
        if (!item.name || !item.domain) continue;
        const cleanDomain = normalizeDomainInput(item.domain);
        if (!cleanDomain || seenDomains.has(cleanDomain)) continue;
        seenDomains.add(cleanDomain);
        results.push({
          name: item.name.trim(),
          domain: cleanDomain,
          logoUrl: isUsablePreferredUrl(item.logo)
            ? item.logo
            : `https://www.google.com/s2/favicons?domain=${cleanDomain}&sz=256`,
        });
      }
    } catch {
      // Hors-ligne ou délai dépassé
    }

    return results.slice(0, 8);
  }

  async resolveDomainFromBrandName(brandName: string): Promise<string | null> {
    const direct = looksLikeDomain(brandName);
    if (direct) return direct;

    const normQuery = normalizeLabel(brandName);
    if (normQuery.length < 2) return null;

    if (DOMAIN_LOOKUP_CACHE.has(normQuery)) {
      return DOMAIN_LOOKUP_CACHE.get(normQuery) ?? null;
    }
    if (DOMAIN_INFLIGHT_CACHE.has(normQuery)) {
      return DOMAIN_INFLIGHT_CACHE.get(normQuery) ?? null;
    }

    const task = (async () => {
      try {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          DOMAIN_LOOKUP_CACHE.set(normQuery, null);
          return null;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2500);
        const response = await fetch(
          `https://autocomplete.clearbit.com/v1/companies/suggest?query=${encodeURIComponent(brandName.trim())}`,
          { signal: controller.signal }
        );
        clearTimeout(timer);

        if (!response.ok) {
          DOMAIN_LOOKUP_CACHE.set(normQuery, null);
          return null;
        }

        const raw = (await response.json()) as Array<{
          name?: string;
          domain?: string;
        }>;
        if (!Array.isArray(raw) || raw.length === 0) {
          DOMAIN_LOOKUP_CACHE.set(normQuery, null);
          return null;
        }

        const matched = raw.find((item) => {
          if (!item.name || !item.domain) return false;
          const normItem = normalizeLabel(item.name);
          return (
            normItem === normQuery ||
            normItem.startsWith(normQuery) ||
            normQuery.startsWith(normItem)
          );
        });

        const resolved = matched?.domain ? normalizeDomainInput(matched.domain) : null;
        DOMAIN_LOOKUP_CACHE.set(normQuery, resolved);
        return resolved;
      } catch {
        DOMAIN_LOOKUP_CACHE.set(normQuery, null);
        return null;
      }
    })();

    DOMAIN_INFLIGHT_CACHE.set(normQuery, task);
    try {
      return await task;
    } finally {
      DOMAIN_INFLIGHT_CACHE.delete(normQuery);
    }
  }
}

export const LogoCacheService = new LogoCacheServiceImpl();
