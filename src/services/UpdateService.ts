import { Capacitor, registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';
import { APP_VERSION, GITHUB_REPO, NATIVE_SHELL_VERSION } from '../types';

export interface AvailableUpdate {
  version: string;
  tagName: string;
  notes: string;
  updateType: 'ota' | 'apk';
  otaBundleUrl?: string;
  apkUrl?: string;
  releaseUrl: string;
}

export type UpdateCheckResult =
  | { status: 'available'; update: AvailableUpdate }
  | { status: 'up-to-date'; latestVersion: string }
  | { status: 'offline' }
  | { status: 'unavailable'; releaseUrl: string };

interface ApkUpdaterPluginInterface {
  downloadAndInstall(options: { url: string }): Promise<{ started: boolean }>;
  downloadAndApplyOta(options: { url: string; version: string }): Promise<{ applied: boolean }>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (data: { percent: number }) => void
  ): Promise<PluginListenerHandle>;
}

const ApkUpdater = registerPlugin<ApkUpdaterPluginInterface>('ApkUpdater');

const DISMISSED_KEY = 'mescartes_dismissed_update_v1';

export function compareVersions(remote: string, current: string): number {
  const clean = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => Number.parseInt(n, 10) || 0);

  const a = clean(remote);
  const b = clean(current);
  const len = Math.max(a.length, b.length, 3);
  for (let i = 0; i < len; i++) {
    const va = a[i] || 0;
    const vb = b[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

function parseNativeVersionFromBody(body: string): number {
  const match = body.match(/native-version:(\d+)/i);
  if (!match) return NATIVE_SHELL_VERSION;
  return Number.parseInt(match[1], 10) || NATIVE_SHELL_VERSION;
}

function cleanReleaseNotes(body: string): string {
  return body
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim();
}

class UpdateServiceImpl {
  async checkForUpdate(): Promise<UpdateCheckResult> {
    const fallbackReleaseUrl = `https://github.com/${GITHUB_REPO}/releases`;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { status: 'offline' };
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 4500);

    try {
      const response = await fetch(
        `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`,
        {
          headers: { Accept: 'application/vnd.github+json' },
          signal: controller.signal,
          cache: 'no-store',
        }
      );

      if (!response.ok) {
        return { status: 'unavailable', releaseUrl: fallbackReleaseUrl };
      }

      const data = (await response.json()) as {
        tag_name?: string;
        body?: string;
        html_url?: string;
        assets?: Array<{ name: string; browser_download_url: string }>;
      };

      const rawTag = (data.tag_name || '').trim();
      const remoteVersion = rawTag.replace(/^v/i, '');
      const releaseUrl = data.html_url || fallbackReleaseUrl;
      const rawBody = data.body || '';
      const requiredNativeVersion = parseNativeVersionFromBody(rawBody);

      const otaAsset = data.assets?.find(
        (a) => a.name.toLowerCase() === 'web-bundle.zip'
      );
      const apkAsset = data.assets?.find((a) =>
        a.name.toLowerCase().endsWith('.apk')
      );

      const canUseOta =
        Capacitor.isNativePlatform() &&
        Boolean(otaAsset?.browser_download_url) &&
        requiredNativeVersion <= NATIVE_SHELL_VERSION;

      if (
        remoteVersion &&
        compareVersions(remoteVersion, APP_VERSION) > 0 &&
        (canUseOta || Boolean(apkAsset?.browser_download_url))
      ) {
        return {
          status: 'available',
          update: {
            version: remoteVersion,
            tagName: rawTag,
            notes: cleanReleaseNotes(rawBody),
            updateType: canUseOta ? 'ota' : 'apk',
            otaBundleUrl: otaAsset?.browser_download_url,
            apkUrl: apkAsset?.browser_download_url,
            releaseUrl,
          },
        };
      }

      return { status: 'up-to-date', latestVersion: remoteVersion || APP_VERSION };
    } catch {
      return { status: 'unavailable', releaseUrl: fallbackReleaseUrl };
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  isDismissedForSession(version: string): boolean {
    try {
      return sessionStorage.getItem(DISMISSED_KEY) === version;
    } catch {
      return false;
    }
  }

  dismissForSession(version: string): void {
    try {
      sessionStorage.setItem(DISMISSED_KEY, version);
    } catch {
      // Non bloquant
    }
  }

  async installUpdate(
    update: AvailableUpdate,
    onProgress?: (percent: number) => void
  ): Promise<'ota-applied' | 'native-installer' | 'permission-required' | 'browser'> {
    if (Capacitor.isNativePlatform()) {
      let handle: PluginListenerHandle | null = null;
      try {
        handle = await ApkUpdater.addListener('downloadProgress', ({ percent }) => {
          onProgress?.(percent);
        });

        // 1) Mise à jour OTA instantanée (sans installateur Android ni Play Protect)
        if (update.updateType === 'ota' && update.otaBundleUrl) {
          await ApkUpdater.downloadAndApplyOta({
            url: update.otaBundleUrl,
            version: update.version,
          });
          return 'ota-applied';
        }

        // 2) Fallback APK via PackageInstaller
        if (update.apkUrl) {
          await ApkUpdater.downloadAndInstall({ url: update.apkUrl });
          return 'native-installer';
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('PERMISSION_REQUIRED')) {
          return 'permission-required';
        }
        if (update.apkUrl) {
          try {
            await ApkUpdater.downloadAndInstall({ url: update.apkUrl });
            return 'native-installer';
          } catch (apkErr) {
            const apkMsg = apkErr instanceof Error ? apkErr.message : String(apkErr);
            if (apkMsg.includes('PERMISSION_REQUIRED')) {
              return 'permission-required';
            }
          }
        }
      } finally {
        if (handle) {
          handle.remove().catch(() => {});
        }
      }
    }

    const fallbackUrl = update.apkUrl || update.releaseUrl;
    window.open(fallbackUrl, '_blank', 'noopener,noreferrer');
    return 'browser';
  }
}

export const UpdateService = new UpdateServiceImpl();
