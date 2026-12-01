import { Capacitor, registerPlugin } from '@capacitor/core';

export type WalletLaunchStatus = 'opened' | 'nfc-disabled' | 'not-installed' | 'web-unsupported';

interface WalletLauncherPluginInterface {
  openGoogleWallet(): Promise<{ status: 'opened' | 'nfc-disabled' | 'not-installed' }>;
}

const WalletLauncher = registerPlugin<WalletLauncherPluginInterface>('WalletLauncher');

export class WalletService {
  static async openGoogleWallet(): Promise<WalletLaunchStatus> {
    if (!Capacitor.isNativePlatform()) {
      return 'web-unsupported';
    }
    try {
      const res = await WalletLauncher.openGoogleWallet();
      return res?.status || 'not-installed';
    } catch {
      return 'not-installed';
    }
  }
}
