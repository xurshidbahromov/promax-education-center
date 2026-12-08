"use client";

import { useEffect } from "react";

interface TelegramSafeArea {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
}

interface TelegramWebAppInstance {
  initData?: string;
  platform?: string;
  isFullscreen?: boolean;
  safeAreaInset?: TelegramSafeArea;
  contentSafeAreaInset?: TelegramSafeArea;
  ready?: () => void;
  expand?: () => void;
  requestFullscreen?: () => void;
  disableVerticalSwipes?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  onEvent?: (event: string, cb: () => void) => void;
  offEvent?: (event: string, cb: () => void) => void;
}

/**
 * Automatically upgrades Telegram Mini App sessions on mobile (iOS/Android)
 * to true Fullscreen Mode (Bot API 8.0+), disables accidental swipe-down close,
 * and syncs Telegram's dynamic safe-area insets to CSS variables so top UI bars
 * never collide with Telegram's floating Close / Menu capsules.
 */
export default function TelegramViewportManager() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    const getTg = (): TelegramWebAppInstance | null => {
      const w = window as unknown as {
        Telegram?: { WebApp?: TelegramWebAppInstance };
      };
      return w.Telegram?.WebApp || null;
    };

    const syncInsets = (tg: TelegramWebAppInstance) => {
      const root = document.documentElement;
      const isFullscreen = Boolean(tg.isFullscreen);

      const safeTop = Number(tg.safeAreaInset?.top || 0);
      const contentTop = Number(tg.contentSafeAreaInset?.top || 0);
      const safeBottom = Number(tg.safeAreaInset?.bottom || 0);

      // Only add extra top offset when Telegram is actually in fullscreen mode
      // (in sheet mode, Telegram renders its own header bar outside our viewport)
      const totalTop = isFullscreen ? Math.max(0, safeTop + contentTop) : 0;

      root.style.setProperty("--tg-top-offset", `${totalTop}px`);
      root.style.setProperty("--tg-bottom-offset", `${safeBottom}px`);

      if (isFullscreen) {
        root.dataset.tgFullscreen = "true";
      } else {
        delete root.dataset.tgFullscreen;
      }
    };

    const initTelegram = () => {
      const tg = getTg();
      if (!tg) return false;

      // Only run inside a genuine Telegram Mini App (not regular Safari/Chrome)
      const isRealTelegram =
        Boolean(tg.initData && tg.initData.length > 0) ||
        Boolean(tg.platform && tg.platform !== "unknown");

      if (!isRealTelegram) return true;

      try {
        tg.ready?.();
        tg.expand?.();

        // Disable accidental vertical swipe-to-close while scrolling lessons/tests
        if (typeof tg.disableVerticalSwipes === "function") {
          tg.disableVerticalSwipes();
        }

        // Request true fullscreen on mobile Telegram clients (iOS / Android)
        const mobilePlatforms = ["ios", "android", "android_x"];
        if (
          mobilePlatforms.includes((tg.platform || "").toLowerCase()) &&
          typeof tg.requestFullscreen === "function" &&
          !tg.isFullscreen
        ) {
          tg.requestFullscreen();
        }
      } catch {
        // Ignore gracefully on older Telegram clients (< Bot API 8.0)
      }

      syncInsets(tg);

      const onViewportOrSafeArea = () => syncInsets(tg);
      tg.onEvent?.("fullscreenChanged", onViewportOrSafeArea);
      tg.onEvent?.("safeAreaChanged", onViewportOrSafeArea);
      tg.onEvent?.("contentSafeAreaChanged", onViewportOrSafeArea);
      tg.onEvent?.("viewportChanged", onViewportOrSafeArea);

      return () => {
        tg.offEvent?.("fullscreenChanged", onViewportOrSafeArea);
        tg.offEvent?.("safeAreaChanged", onViewportOrSafeArea);
        tg.offEvent?.("contentSafeAreaChanged", onViewportOrSafeArea);
        tg.offEvent?.("viewportChanged", onViewportOrSafeArea);
      };
    };

    let cleanup: (() => void) | undefined;
    const result = initTelegram();
    if (typeof result === "function") {
      cleanup = result;
    } else if (!result) {
      // Retry briefly if telegram-web-app.js script finishes loading slightly after hydration
      let attempts = 0;
      const timer = window.setInterval(() => {
        attempts += 1;
        const r = initTelegram();
        if (typeof r === "function") {
          cleanup = r;
          window.clearInterval(timer);
        } else if (r === true || attempts >= 15) {
          window.clearInterval(timer);
        }
      }, 150);

      return () => {
        window.clearInterval(timer);
        cleanup?.();
      };
    }

    return () => {
      cleanup?.();
    };
  }, []);

  return null;
}
