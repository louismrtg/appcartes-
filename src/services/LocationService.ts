import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { CardLocation, LoyaltyCard } from '../types';

const EARTH_RADIUS_M = 6_371_000;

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

  findNearestCard(
    cards: LoyaltyCard[],
    currentPos: CardLocation,
    maxDistanceMeters = 250
  ): { card: LoyaltyCard; distanceMeters: number } | null {
    let best: { card: LoyaltyCard; distanceMeters: number } | null = null;

    for (const card of cards) {
      if (!card.locations || card.locations.length === 0) continue;
      for (const loc of card.locations) {
        const dist = haversineDistanceMeters(currentPos, loc);
        if (dist <= maxDistanceMeters && (!best || dist < best.distanceMeters)) {
          best = { card, distanceMeters: Math.round(dist) };
        }
      }
    }

    return best;
  }

  addLocationToCard(card: LoyaltyCard, coords: CardLocation): LoyaltyCard {
    const existing = card.locations ? [...card.locations] : [];
    const alreadyClose = existing.some(
      (loc) => haversineDistanceMeters(loc, coords) < 50
    );
    if (!alreadyClose) {
      existing.push({
        lat: Number(coords.lat.toFixed(6)),
        lng: Number(coords.lng.toFixed(6)),
      });
    }
    return {
      ...card,
      locations: existing,
      updatedAt: Date.now(),
    };
  }
}

export const LocationService = new LocationServiceImpl();
