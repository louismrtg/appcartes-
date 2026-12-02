import { Capacitor, registerPlugin } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { Preferences } from '@capacitor/preferences';
import { LoyaltyCard, WidgetCardPayload } from '../types';

const WIDGET_PAYLOAD_KEY = 'mescartes_widget_payload';

interface WidgetBridgePlugin {
  refreshWidgets(): Promise<void>;
  triggerChristmasPreviewNotification(): Promise<{ sent: boolean; reason?: string }>;
}

const WidgetBridge = registerPlugin<WidgetBridgePlugin>('WidgetBridge');

class WidgetServiceImpl {
  async syncPinnedCards(cards: LoyaltyCard[]): Promise<WidgetCardPayload[]> {
    const pinned = cards
      .filter((c) => c.isPinnedWidget)
      .sort((a, b) => a.widgetOrder - b.widgetOrder || b.usageCount - a.usageCount)
      .slice(0, 6);

    // Carte principale pour les Widgets Direct / Mini
    const mainCard =
      cards.find((c) => c.isMainWidgetCard) ||
      pinned[0] ||
      cards.find((c) => c.isFavorite) ||
      cards[0];

    const sourceList =
      pinned.length > 0
        ? pinned
        : [...cards]
            .sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || b.usageCount - a.usageCount)
            .slice(0, 4);

    const payload: WidgetCardPayload[] = sourceList.map((c) => ({
      id: c.id,
      brandName: c.brandName,
      customName: c.customName,
      primaryColor: c.primaryColor,
      secondaryColor: c.secondaryColor,
      barcodeValue: c.barcodeValue,
      barcodeFormat: c.barcodeFormat,
      isMainWidgetCard: mainCard ? c.id === mainCard.id : false,
    }));

    if (mainCard && !payload.some((p) => p.id === mainCard.id)) {
      payload.push({
        id: mainCard.id,
        brandName: mainCard.brandName,
        customName: mainCard.customName,
        primaryColor: mainCard.primaryColor,
        secondaryColor: mainCard.secondaryColor,
        barcodeValue: mainCard.barcodeValue,
        barcodeFormat: mainCard.barcodeFormat,
        isMainWidgetCard: true,
      });
    }

    try {
      await Preferences.set({
        key: WIDGET_PAYLOAD_KEY,
        value: JSON.stringify(payload),
      });

      if (Capacitor.isNativePlatform()) {
        await WidgetBridge.refreshWidgets().catch(() => {});
      }
    } catch (err) {
      console.warn('[WidgetService] Synchronisation widget impossible:', err);
    }

    return payload;
  }

  async triggerChristmasNotificationPreview(): Promise<{ sent: boolean; reason?: string }> {
    if (!Capacitor.isNativePlatform()) {
      return { sent: false, reason: 'web' };
    }
    try {
      return await WidgetBridge.triggerChristmasPreviewNotification();
    } catch {
      return { sent: false, reason: 'unavailable' };
    }
  }

  /**
   * Écoute les liens profonds mescartes://card/<id> et mescartes://christmas
   * envoyés par les Widgets Android Motorola ou la notification de Noël.
   */
  subscribeDeepLinks(
    onOpenCardId: (cardId: string) => void,
    onOpenChristmas?: () => void
  ): () => void {
    const parseUrlAndDispatch = (url: string) => {
      try {
        if (!url) return;
        if (/^mescartes:\/\/christmas\b/i.test(url)) {
          onOpenChristmas?.();
          return;
        }
        const pathMatch = url.match(/^mescartes:\/\/card\/([^/?#]+)/i);
        if (pathMatch?.[1]) {
          onOpenCardId(decodeURIComponent(pathMatch[1]));
          return;
        }
        const parsed = new URL(url);
        const queryId = parsed.searchParams.get('id') || parsed.searchParams.get('cardId');
        if (queryId) {
          onOpenCardId(queryId);
        }
      } catch {
        if (/mescartes:\/\/christmas\b/i.test(url)) {
          onOpenChristmas?.();
          return;
        }
        const match = url.match(/mescartes:\/\/card\/([^/?#]+)|[?&]id=([^&]+)/i);
        const found = match?.[1] || match?.[2];
        if (found) {
          onOpenCardId(decodeURIComponent(found));
        }
      }
    };

    if (typeof window !== 'undefined' && window.location.search) {
      const params = new URLSearchParams(window.location.search);
      const cardId = params.get('card') || params.get('id');
      if (cardId) {
        setTimeout(() => onOpenCardId(cardId), 120);
      }
      if (params.get('openChristmas') === '1') {
        setTimeout(() => onOpenChristmas?.(), 80);
      }
    }

    if (!Capacitor.isNativePlatform()) {
      return () => {};
    }

    let removed = false;
    const handlePromise = CapacitorApp.addListener('appUrlOpen', (event) => {
      if (!removed && event.url) {
        parseUrlAndDispatch(event.url);
      }
    });

    CapacitorApp.getLaunchUrl()
      .then((launch) => {
        if (!removed && launch?.url) {
          parseUrlAndDispatch(launch.url);
        }
      })
      .catch(() => {});

    return () => {
      removed = true;
      handlePromise.then((handle) => handle.remove()).catch(() => {});
    };
  }
}

export const WidgetService = new WidgetServiceImpl();
