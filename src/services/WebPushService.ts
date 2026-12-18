import { Capacitor } from '@capacitor/core';

export type WebPushPermission = 'unsupported' | 'default' | 'granted' | 'denied';

interface PushSubscriptionPayload {
  endpoint: string;
  expirationTime: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

class WebPushServiceImpl {
  private regPromise: Promise<ServiceWorkerRegistration | null> | null = null;

  isSupported(): boolean {
    if (Capacitor.isNativePlatform()) return false;
    return (
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window
    );
  }

  getPermissionState(): WebPushPermission {
    if (!this.isSupported()) return 'unsupported';
    return Notification.permission;
  }

  async registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
    if (Capacitor.isNativePlatform() || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return null;
    }
    if (!this.regPromise) {
      this.regPromise = navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .catch(() => null);
    }
    const reg = await this.regPromise;
    if (!reg) {
      this.regPromise = null;
      return null;
    }
    try {
      await navigator.serviceWorker.ready;
    } catch {
    }
    return reg;
  }

  async isSubscribed(): Promise<boolean> {
    if (!this.isSupported()) return false;
    try {
      const reg = await this.registerServiceWorker();
      if (!reg) return false;
      const existing = await reg.pushManager.getSubscription();
      return Boolean(existing);
    } catch {
      return false;
    }
  }

  async subscribe(): Promise<{ ok: boolean; reason?: string }> {
    if (!this.isSupported()) {
      return { ok: false, reason: 'unsupported' };
    }

    let permission = Notification.permission;
    if (permission === 'default') {
      permission = await Notification.requestPermission();
    }
    if (permission !== 'granted') {
      return { ok: false, reason: permission === 'denied' ? 'denied' : 'dismissed' };
    }

    const reg = await this.registerServiceWorker();
    if (!reg) {
      return { ok: false, reason: 'sw-unavailable' };
    }

    try {
      const keyRes = await fetch('/api/push/vapid-public-key', { cache: 'no-store' });
      if (!keyRes.ok) {
        return { ok: false, reason: 'server-unavailable' };
      }
      const keyData = (await keyRes.json()) as { publicKey?: string };
      if (!keyData.publicKey) {
        return { ok: false, reason: 'missing-key' };
      }

      let subscription = await reg.pushManager.getSubscription();
      if (!subscription) {
        const appServerKey = urlBase64ToUint8Array(keyData.publicKey);
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appServerKey.buffer as ArrayBuffer,
        });
      }

      const json = subscription.toJSON() as Partial<PushSubscriptionPayload>;
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        return { ok: false, reason: 'invalid-subscription' };
      }

      const saveRes = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endpoint: json.endpoint,
          expirationTime: json.expirationTime ?? null,
          keys: {
            p256dh: json.keys.p256dh,
            auth: json.keys.auth,
          },
        }),
      });
      if (!saveRes.ok) {
        return { ok: false, reason: 'save-failed' };
      }
      return { ok: true };
    } catch {
      return { ok: false, reason: 'network-error' };
    }
  }

  async syncIfGranted(): Promise<void> {
    if (!this.isSupported()) return;
    if (Notification.permission !== 'granted') return;
    await this.subscribe();
  }

  async unsubscribe(): Promise<boolean> {
    if (!this.isSupported()) return false;
    try {
      const reg = await this.registerServiceWorker();
      if (!reg) return false;
      const existing = await reg.pushManager.getSubscription();
      if (!existing) return true;
      const endpoint = existing.endpoint;
      await existing.unsubscribe();
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint }),
      }).catch(() => {});
      return true;
    } catch {
      return false;
    }
  }
}

export const WebPushService = new WebPushServiceImpl();
