import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { findBrandById, findBrandForCard } from '../data/frenchBrands';
import { CardLocation, LoyaltyCard } from '../types';

export interface NearbyStoreMatch {
  card: LoyaltyCard;
  distanceMeters: number;
  source: 'local' | 'osm';
  coords: CardLocation;
  shopLabel?: string;
}

interface OsmElement {
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

const EARTH_RADIUS_M = 6_371_000;
const OSM_CACHE_TTL_MS = 90_000;
const OSM_CACHE_MOVE_THRESHOLD_M = 60;

const GENERIC_WORDS = new Set([
  'carte',
  'cartes',
  'fidelite',
  'magasin',
  'magasins',
  'supermarche',
  'supermarches',
  'hypermarche',
  'hyper',
  'france',
  'plus',
  'club',
  'vip',
  'member',
  'drive',
  'cinemas',
  'cinema',
  'station',
  'service',
  'atelier',
  'bazar',
  'sport',
  'maison',
  'salle',
]);

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceMeters(a: CardLocation, b: CardLocation): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function containsWholePhrase(haystackNorm: string, needleNorm: string): boolean {
  if (!haystackNorm || !needleNorm || needleNorm.length < 3) return false;
  return ` ${haystackNorm} `.includes(` ${needleNorm} `);
}

function buildCardMatchCandidates(card: LoyaltyCard): Array<{ text: string; weight: number }> {
  const seen = new Set<string>();
  const result: Array<{ text: string; weight: number }> = [];

  const pushCandidate = (raw: string | undefined, weight: number) => {
    if (!raw) return;
    const norm = normalizeText(raw);
    if (!norm || norm.length < 3 || GENERIC_WORDS.has(norm) || seen.has(norm)) return;
    seen.add(norm);
    result.push({ text: norm, weight });
  };

  pushCandidate(card.brandName, 75);
  pushCandidate(card.customName, 72);

  // Cas E.Leclerc -> aussi "leclerc", Mr.Bricolage -> "mr bricolage", etc.
  const brandNorm = normalizeText(card.brandName);
  if (brandNorm.startsWith('e ')) {
    pushCandidate(brandNorm.slice(2), 68);
  }
  if (brandNorm.startsWith('l ')) {
    pushCandidate(brandNorm.slice(2), 65);
  }

  const brandWords = brandNorm.split(' ').filter((w) => w.length >= 4 && !GENERIC_WORDS.has(w));
  if (brandWords.length > 1) {
    brandWords.forEach((w) => pushCandidate(w, 42));
  }

  const known =
    findBrandById(card.brandId) || findBrandForCard(card.brandName, card.domain);
  if (known) {
    pushCandidate(known.name, 75);
    known.aliases?.forEach((alias) => {
      pushCandidate(alias, 74);
      const normAlias = normalizeText(alias);
      if (normAlias.startsWith('e ')) pushCandidate(normAlias.slice(2), 68);
      if (normAlias.startsWith('l ')) pushCandidate(normAlias.slice(2), 65);
    });
    known.keywords.forEach((kw) => pushCandidate(kw, 40));
  }

  return result;
}

function scoreOsmElementForCard(
  tags: Record<string, string>,
  candidates: Array<{ text: string; weight: number }>
): number {
  const tagValues = [tags.brand, tags.name, tags.short_name, tags.official_name, tags.operator]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) => normalizeText(v))
    .filter(Boolean);

  if (tagValues.length === 0) return 0;

  let bestScore = 0;
  for (const tagVal of tagValues) {
    for (const candidate of candidates) {
      if (tagVal === candidate.text) {
        bestScore = Math.max(bestScore, 120 + candidate.text.length);
      } else if (containsWholePhrase(tagVal, candidate.text)) {
        bestScore = Math.max(bestScore, candidate.weight + candidate.text.length);
      } else if (tagVal.length >= 4 && containsWholePhrase(candidate.text, tagVal)) {
        bestScore = Math.max(bestScore, 35 + tagVal.length);
      }
    }
  }
  return bestScore;
}

function getWebPosition(options: PositionOptions): Promise<CardLocation | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        }),
      () => resolve(null),
      options
    );
  });
}

class LocationServiceImpl {
  private lastOsmQuery: {
    pos: CardLocation;
    fetchedAt: number;
    elements: OsmElement[];
  } | null = null;

  async checkPermissionStatus(): Promise<'granted' | 'prompt' | 'denied'> {
    try {
      if (Capacitor.isNativePlatform()) {
        const perm = await Geolocation.checkPermissions();
        if (perm.location === 'granted' || perm.coarseLocation === 'granted') {
          return 'granted';
        }
        if (perm.location === 'denied' && perm.coarseLocation === 'denied') {
          return 'denied';
        }
        return 'prompt';
      }
      if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
        const status = await navigator.permissions.query({ name: 'geolocation' });
        return status.state;
      }
      return 'prompt';
    } catch {
      return 'prompt';
    }
  }

  async requestLocationPermission(): Promise<boolean> {
    try {
      if (Capacitor.isNativePlatform()) {
        const perm = await Geolocation.requestPermissions({ permissions: ['location'] });
        return perm.location === 'granted' || perm.coarseLocation === 'granted';
      }
      const pos = await getWebPosition({ timeout: 5000, enableHighAccuracy: false });
      return Boolean(pos);
    } catch {
      return false;
    }
  }

  /**
   * Récupération silencieuse à l'ouverture de l'app : ne demande jamais de permission
   * si elle n'a pas déjà été accordée, et répond au plus tard en 3 secondes.
   */
  async getCurrentPositionQuiet(): Promise<CardLocation | null> {
    try {
      if (Capacitor.isNativePlatform()) {
        const perm = await Geolocation.checkPermissions();
        if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
          return null;
        }
        const pos = await Geolocation.getCurrentPosition({
          timeout: 3000,
          enableHighAccuracy: false,
          maximumAge: 60_000,
        });
        return {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
      }

      return await getWebPosition({
        timeout: 3000,
        enableHighAccuracy: false,
        maximumAge: 60_000,
      });
    } catch {
      return null;
    }
  }

  /**
   * Capture explicite suite à l'appui sur « Mémoriser ce magasin ici ».
   */
  async captureCurrentLocation(): Promise<
    { ok: true; coords: CardLocation } | { ok: false; message: string }
  > {
    try {
      if (Capacitor.isNativePlatform()) {
        let perm = await Geolocation.checkPermissions();
        if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
          perm = await Geolocation.requestPermissions({ permissions: ['location'] });
        }
        if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
          return {
            ok: false,
            message: 'Autorisez la localisation pour mémoriser ce magasin.',
          };
        }

        try {
          const precise = await Geolocation.getCurrentPosition({
            timeout: 7000,
            enableHighAccuracy: true,
          });
          return {
            ok: true,
            coords: {
              lat: precise.coords.latitude,
              lng: precise.coords.longitude,
            },
          };
        } catch {
          const coarse = await Geolocation.getCurrentPosition({
            timeout: 4000,
            enableHighAccuracy: false,
          });
          return {
            ok: true,
            coords: {
              lat: coarse.coords.latitude,
              lng: coarse.coords.longitude,
            },
          };
        }
      }

      const webCoords = await getWebPosition({
        timeout: 6000,
        enableHighAccuracy: true,
      });
      if (!webCoords) {
        return {
          ok: false,
          message: 'Impossible d’obtenir votre position actuelle.',
        };
      }
      return { ok: true, coords: webCoords };
    } catch {
      return {
        ok: false,
        message: 'Localisation indisponible pour le moment.',
      };
    }
  }

  /**
   * Branche 1 : recherche 100 % locale dans card.locations (rayon 250 m), triée du plus proche au plus loin.
   */
  findNearestLocalCards(
    cards: LoyaltyCard[],
    currentPos: CardLocation,
    maxDistanceMeters = 250,
    maxResults = 3
  ): NearbyStoreMatch[] {
    const matches: NearbyStoreMatch[] = [];

    for (const card of cards) {
      if (!card.locations || card.locations.length === 0) continue;
      let bestForCard: NearbyStoreMatch | null = null;
      for (const loc of card.locations) {
        const dist = haversineDistanceMeters(currentPos, loc);
        if (dist <= maxDistanceMeters) {
          const rounded = Math.round(dist);
          if (!bestForCard || rounded < bestForCard.distanceMeters) {
            bestForCard = {
              card,
              distanceMeters: rounded,
              source: 'local',
              coords: loc,
              shopLabel: loc.label,
            };
          }
        }
      }
      if (bestForCard) {
        matches.push(bestForCard);
      }
    }

    matches.sort((a, b) => a.distanceMeters - b.distanceMeters);
    return matches.slice(0, maxResults);
  }

  private async fetchOsmShopsAround(pos: CardLocation): Promise<OsmElement[]> {
    const now = Date.now();
    if (
      this.lastOsmQuery &&
      now - this.lastOsmQuery.fetchedAt < OSM_CACHE_TTL_MS &&
      haversineDistanceMeters(this.lastOsmQuery.pos, pos) < OSM_CACHE_MOVE_THRESHOLD_M
    ) {
      return this.lastOsmQuery.elements;
    }

    const lat = pos.lat.toFixed(5);
    const lng = pos.lng.toFixed(5);
    const overpassQuery =
      `[out:json][timeout:3];(` +
      `nwr["shop"](around:250,${lat},${lng});` +
      `nwr["amenity"~"^(pharmacy|fuel|cinema|cafe|fast_food|restaurant)$"](around:250,${lat},${lng});` +
      `nwr["leisure"~"^(fitness_centre|sports_centre)$"](around:250,${lat},${lng});` +
      `);out tags center 25;`;

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3000);

    try {
      const response = await fetch(
        `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(overpassQuery)}`,
        {
          signal: controller.signal,
          cache: 'no-store',
        }
      );
      if (!response.ok) return [];
      const data = (await response.json()) as { elements?: OsmElement[] };
      const elements = Array.isArray(data.elements) ? data.elements : [];
      this.lastOsmQuery = { pos, fetchedAt: now, elements };
      return elements;
    } catch {
      return [];
    } finally {
      window.clearTimeout(timer);
    }
  }

  /**
   * Branche 2 : détection OpenStreetMap Overpass multi-magasins si connecté et rien en local.
   */
  async findNearestOsmCards(
    cards: LoyaltyCard[],
    currentPos: CardLocation,
    maxDistanceMeters = 250,
    maxResults = 3
  ): Promise<NearbyStoreMatch[]> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return [];
    }
    if (cards.length === 0) return [];

    const elements = await this.fetchOsmShopsAround(currentPos);
    if (elements.length === 0) return [];

    const cardMatches: Array<{ match: NearbyStoreMatch; score: number }> = [];

    for (const card of cards) {
      const candidates = buildCardMatchCandidates(card);
      if (candidates.length === 0) continue;

      let bestScoreForCard = 0;
      let bestMatchForCard: NearbyStoreMatch | null = null;

      for (const el of elements) {
        if (!el.tags) continue;
        const score = scoreOsmElementForCard(el.tags, candidates);
        if (score <= 0) continue;

        const elLat = el.lat ?? el.center?.lat ?? currentPos.lat;
        const elLng = el.lon ?? el.center?.lon ?? currentPos.lng;
        const elPos: CardLocation = { lat: elLat, lng: elLng };
        const dist = Math.round(haversineDistanceMeters(currentPos, elPos));
        if (dist > maxDistanceMeters) continue;

        const shopLabel = (el.tags.name || el.tags.brand || card.brandName).trim();

        if (
          score > bestScoreForCard ||
          (score === bestScoreForCard && bestMatchForCard && dist < bestMatchForCard.distanceMeters)
        ) {
          bestScoreForCard = score;
          bestMatchForCard = {
            card,
            distanceMeters: dist,
            source: 'osm',
            coords: {
              lat: Number(elLat.toFixed(6)),
              lng: Number(elLng.toFixed(6)),
              label: shopLabel,
            },
            shopLabel,
          };
        }
      }

      if (bestMatchForCard) {
        cardMatches.push({ match: bestMatchForCard, score: bestScoreForCard });
      }
    }

    cardMatches.sort((a, b) => {
      if (a.match.distanceMeters !== b.match.distanceMeters) {
        return a.match.distanceMeters - b.match.distanceMeters;
      }
      return b.score - a.score;
    });

    return cardMatches.slice(0, maxResults).map((entry) => entry.match);
  }

  /**
   * Orchestrateur complet 3 branches (jusqu'à 3 magasins simultanés, hors-ligne local d'abord).
   */
  async detectNearbyStores(
    cards: LoyaltyCard[],
    maxResults = 3
  ): Promise<NearbyStoreMatch[]> {
    if (cards.length === 0) return [];
    const pos = await this.getCurrentPositionQuiet();
    if (!pos) return [];

    // Branche 1 : 100 % local (aucun réseau)
    const localMatches = this.findNearestLocalCards(cards, pos, 250, maxResults);
    if (localMatches.length > 0) {
      return localMatches;
    }

    // Hors-ligne : retour silencieux immédiat
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return [];
    }

    // Branche 2 : OpenStreetMap Overpass (timeout 3s)
    return this.findNearestOsmCards(cards, pos, 250, maxResults);
  }

  addLocationToCard(
    card: LoyaltyCard,
    coords: CardLocation,
    dedupeMeters = 150
  ): LoyaltyCard {
    const existing = card.locations ? [...card.locations] : [];
    const closeIdx = existing.findIndex(
      (loc) => haversineDistanceMeters(loc, coords) < dedupeMeters
    );

    const normalized: CardLocation = {
      lat: Number(coords.lat.toFixed(6)),
      lng: Number(coords.lng.toFixed(6)),
      ...(coords.label?.trim() ? { label: coords.label.trim().slice(0, 80) } : {}),
    };

    if (closeIdx === -1) {
      existing.push(normalized);
    } else if (normalized.label && !existing[closeIdx].label) {
      existing[closeIdx] = { ...existing[closeIdx], label: normalized.label };
    }

    return {
      ...card,
      locations: existing,
      updatedAt: Date.now(),
    };
  }
}

export const LocationService = new LocationServiceImpl();
