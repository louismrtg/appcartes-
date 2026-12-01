import { Capacitor } from '@capacitor/core';
import {
  AndroidBiometryStrength,
  BiometricAuth,
  BiometryType,
  CheckBiometryResult,
} from '@aparajita/capacitor-biometric-auth';

export interface BiometryAvailability {
  available: boolean;
  deviceIsSecure: boolean;
  label: string;
  biometryType: BiometryType;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Fallback SHA-256 pure-JS au cas où WebCrypto subtle ne serait pas disponible dans un contexte WebView non sécurisé.
 */
function sha256FallbackHex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  let H0 = 0x6a09e667;
  let H1 = 0xbb67ae85;
  let H2 = 0x3c6ef372;
  let H3 = 0xa54ff53a;
  let H4 = 0x510e527f;
  let H5 = 0x9b05688c;
  let H6 = 0x1f83d9ab;
  let H7 = 0x5be0cd19;

  const bitLen = bytes.length * 8;
  const totalLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(totalLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(totalLen - 4, bitLen >>> 0, false);
  view.setUint32(totalLen - 8, Math.floor(bitLen / 0x100000000), false);

  const W = new Uint32Array(64);
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let i = 0; i < 16; i++) W[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, W[i - 15]) ^ rotr(18, W[i - 15]) ^ (W[i - 15] >>> 3);
      const s1 = rotr(17, W[i - 2]) ^ rotr(19, W[i - 2]) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }

    let a = H0, b = H1, c = H2, d = H3, e = H4, f = H5, g = H6, h = H7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    H0 = (H0 + a) >>> 0; H1 = (H1 + b) >>> 0; H2 = (H2 + c) >>> 0; H3 = (H3 + d) >>> 0;
    H4 = (H4 + e) >>> 0; H5 = (H5 + f) >>> 0; H6 = (H6 + g) >>> 0; H7 = (H7 + h) >>> 0;
  }

  return [H0, H1, H2, H3, H4, H5, H6, H7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

class BiometricServiceImpl {
  async checkAvailability(): Promise<BiometryAvailability> {
    if (!Capacitor.isNativePlatform()) {
      return {
        available: false,
        deviceIsSecure: false,
        label: 'Code PIN personnel',
        biometryType: BiometryType.none,
      };
    }

    try {
      const info: CheckBiometryResult = await BiometricAuth.checkBiometry();
      return {
        available: info.isAvailable || info.deviceIsSecure,
        deviceIsSecure: info.deviceIsSecure,
        label: this.getBiometryLabel(info.biometryType, info.deviceIsSecure),
        biometryType: info.biometryType,
      };
    } catch (err) {
      console.warn('[BiometricService] checkBiometry error:', err);
      return {
        available: false,
        deviceIsSecure: false,
        label: 'Biométrie indisponible',
        biometryType: BiometryType.none,
      };
    }
  }

  private getBiometryLabel(type: BiometryType, deviceIsSecure: boolean): string {
    switch (type) {
      case BiometryType.fingerprintAuthentication:
      case BiometryType.touchId:
        return 'Empreinte digitale';
      case BiometryType.faceAuthentication:
      case BiometryType.faceId:
        return 'Reconnaissance faciale';
      case BiometryType.irisAuthentication:
        return 'Reconnaissance iris';
      default:
        return deviceIsSecure ? 'Verrouillage appareil Android' : 'Biométrie Android';
    }
  }

  /**
   * Déclenche le vrai BiometricPrompt système Android avec allowDeviceCredential: true
   * (Empreinte digitale, Reconnaissance faciale, ou code/schéma/mot de passe du téléphone).
   */
  async authenticate(reason = 'Déverrouiller Mes Cartes'): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) {
      return false;
    }

    try {
      await BiometricAuth.authenticate({
        reason,
        androidTitle: 'Mes Cartes',
        androidSubtitle: reason,
        allowDeviceCredential: true,
        androidConfirmationRequired: false,
        androidBiometryStrength: AndroidBiometryStrength.weak,
      });
      return true;
    } catch (err) {
      console.warn('[BiometricService] Authentification biométrique annulée ou échouée:', err);
      return false;
    }
  }

  async hashPin(pin: string): Promise<{ hash: string; salt: string }> {
    const saltBytes = new Uint8Array(16);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(saltBytes);
    } else {
      for (let i = 0; i < saltBytes.length; i++) {
        saltBytes[i] = Math.floor(Math.random() * 256);
      }
    }
    const salt = bytesToBase64(saltBytes);
    const hash = await this.computeSha256(`${salt}:${pin}`);
    return { hash, salt };
  }

  async verifyPin(pin: string, expectedHash: string | null, salt: string | null): Promise<boolean> {
    if (!expectedHash || !salt) return false;
    const computed = await this.computeSha256(`${salt}:${pin}`);
    return computed === expectedHash;
  }

  generateRecoveryCode(): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const randomBytes = new Uint8Array(8);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(randomBytes);
    } else {
      for (let i = 0; i < randomBytes.length; i++) {
        randomBytes[i] = Math.floor(Math.random() * 256);
      }
    }
    let raw = '';
    for (let i = 0; i < 8; i++) {
      raw += alphabet[randomBytes[i] % alphabet.length];
    }
    return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
  }

  normalizeRecoveryCode(raw: string): string {
    return raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  }

  async hashRecoveryCode(code: string): Promise<{ hash: string; salt: string }> {
    return this.hashPin(this.normalizeRecoveryCode(code));
  }

  async verifyRecoveryCode(
    input: string,
    expectedHash: string | null,
    salt: string | null
  ): Promise<boolean> {
    const normalized = this.normalizeRecoveryCode(input);
    if (normalized.length < 8) return false;
    return this.verifyPin(normalized, expectedHash, salt);
  }

  private async computeSha256(value: string): Promise<string> {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      try {
        const encoded = new TextEncoder().encode(value);
        const digest = await crypto.subtle.digest('SHA-256', encoded);
        return Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
      } catch {
        // Fallback pure-JS
      }
    }
    return sha256FallbackHex(value);
  }
}

export const BiometricService = new BiometricServiceImpl();
