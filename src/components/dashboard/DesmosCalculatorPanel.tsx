"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Calculator,
  X,
  Maximize2,
  Minimize2,
  RotateCcw,
  GripHorizontal,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { soundFx } from "@/lib/sound-effects";

interface DesmosCalculatorInstance {
  destroy: () => void;
  resize: () => void;
  setBlank: (options?: { allowUndo?: boolean }) => void;
}

interface DesmosWindow extends Window {
  Desmos?: {
    GraphingCalculator: (
      el: HTMLElement,
      options?: Record<string, unknown>
    ) => DesmosCalculatorInstance;
  };
}

interface DesmosCalculatorPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const DEFAULT_DESMOS_API_KEY =
  process.env.NEXT_PUBLIC_DESMOS_API_KEY || "dcb31709b452b1cf9dc26972add0fda6";
const DESMOS_SCRIPT_ID = "promax-desmos-api-script";

function loadDesmosScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("SSR"));
  const win = window as DesmosWindow;
  if (win.Desmos?.GraphingCalculator) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(
      DESMOS_SCRIPT_ID
    ) as HTMLScriptElement | null;

    if (existing) {
      if ((window as DesmosWindow).Desmos?.GraphingCalculator) {
        resolve();
        return;
      }
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener(
        "error",
        () => reject(new Error("Desmos yuklanmadi")),
        { once: true }
      );
      return;
    }

    const script = document.createElement("script");
    script.id = DESMOS_SCRIPT_ID;
    script.src = `https://www.desmos.com/api/v1.11/calculator.js?apiKey=${encodeURIComponent(
      DEFAULT_DESMOS_API_KEY
    )}`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      reject(new Error("Desmos kalkulyatorini yuklab bo'lmadi"));
    };
    document.head.appendChild(script);
  });
}

/**
 * Official Desmos.com Graphing Calculator integrated for Digital SAT / Math exams:
 * - Desktop (`md+`): Non-blocking, draggable, expandable floating side window
 *   so students can read questions and graph simultaneously.
 * - Mobile (`<md`): Touch-friendly split/full bottom drawer respecting Telegram safe areas.
 * - Preserves typed equations & graphs across open/close until explicitly cleared.
 */
export default function DesmosCalculatorPanel({
  isOpen,
  onClose,
}: DesmosCalculatorPanelProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const calcRef = useRef<DesmosCalculatorInstance | null>(null);

  const [hasEverOpened, setHasEverOpened] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  // Desktop drag offset (relative to initial anchored bottom-right position)
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncViewport = () => setIsMobile(window.innerWidth < 768);
    syncViewport();
    window.addEventListener("resize", syncViewport);
    return () => window.removeEventListener("resize", syncViewport);
  }, []);

  useEffect(() => {
    if (isOpen && !hasEverOpened) {
      setHasEverOpened(true);
    }
  }, [isOpen, hasEverOpened]);

  const initializeCalculator = useCallback(async () => {
    if (!mountRef.current || calcRef.current) return;
    setLoading(true);
    setLoadError(null);
    try {
      await loadDesmosScript();
      const win = window as DesmosWindow;
      if (!mountRef.current || !win.Desmos?.GraphingCalculator) {
        throw new Error("Desmos API topilmadi");
      }
      if (!calcRef.current) {
        calcRef.current = win.Desmos.GraphingCalculator(mountRef.current, {
          keypad: true,
          graphpaper: true,
          expressions: true,
          settingsMenu: true,
          zoomButtons: true,
          expressionsTopbar: true,
          border: false,
          autosize: true,
        });
      }
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : "Desmos yuklashda xatolik yuz berdi"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!hasEverOpened) return;
    void initializeCalculator();
  }, [hasEverOpened, initializeCalculator]);

  // Destroy Desmos only on unmount (leaving the exam page)
  useEffect(() => {
    return () => {
      try {
        calcRef.current?.destroy();
      } catch {
        // Ignore cleanup errors
      }
      calcRef.current = null;
    };
  }, []);

  // Trigger Desmos layout resize whenever panel opens, expands, or switches breakpoint
  useEffect(() => {
    if (!isOpen || !calcRef.current) return;
    const t1 = window.setTimeout(() => calcRef.current?.resize(), 60);
    const t2 = window.setTimeout(() => calcRef.current?.resize(), 260);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isOpen, expanded, isMobile]);

  // Desktop Pointer Dragging on Header Bar
  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isMobile) return;
    if ((e.target as HTMLElement).closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      origX: dragOffset.x,
      origY: dragOffset.y,
    };
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current || isMobile) return;
    const dx = e.clientX - dragStartRef.current.pointerX;
    const dy = e.clientY - dragStartRef.current.pointerY;

    // Keep panel inside visible viewport bounds
    const maxLeft = -(window.innerWidth - 220);
    const maxUp = -(window.innerHeight - 200);
    const nextX = Math.max(maxLeft, Math.min(16, dragStartRef.current.origX + dx));
    const nextY = Math.max(maxUp, Math.min(16, dragStartRef.current.origY + dy));
    setDragOffset({ x: nextX, y: nextY });
  };

  const handleHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      dragStartRef.current = null;
    }
  };

  const handleClear = () => {
    soundFx.playTap();
    calcRef.current?.setBlank({ allowUndo: true });
  };

  const handleToggleExpand = () => {
    soundFx.playTap();
    setExpanded((prev) => !prev);
  };

  if (!hasEverOpened) return null;

  return (
    <div
      data-desmos-panel="true"
      aria-hidden={!isOpen}
      className={
        isOpen
          ? isMobile
            ? "fixed inset-x-0 bottom-0 z-[90] flex flex-col bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 rounded-t-[26px] shadow-[0_-16px_48px_rgba(15,23,42,0.22)] transition-[height] duration-200 overflow-hidden"
            : "fixed bottom-5 right-5 z-[80] flex flex-col bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-[22px] shadow-[0_24px_64px_rgba(15,23,42,0.22)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.65)] overflow-hidden transition-[width,height] duration-200"
          : "hidden"
      }
      style={
        isMobile
          ? {
              height: expanded
                ? "calc(92dvh - var(--tg-top-offset, 0px))"
                : "58dvh",
              paddingBottom:
                "max(var(--tg-bottom-offset, 0px), env(safe-area-inset-bottom, 0px))",
            }
          : {
              width: expanded ? "min(720px, calc(100vw - 40px))" : "460px",
              height: expanded ? "min(620px, calc(100vh - 110px))" : "520px",
              transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`,
            }
      }
    >
      {/* Top Control & Drag Header */}
      <div
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handleHeaderPointerMove}
        onPointerUp={handleHeaderPointerUp}
        className={`px-3.5 py-2.5 bg-slate-900 text-white flex items-center justify-between gap-2 shrink-0 select-none ${
          isMobile ? "" : "cursor-grab active:cursor-grabbing"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-white/12 flex items-center justify-center shrink-0">
            <Calculator size={15} className="text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold tracking-tight truncate">
                Desmos Graphing Calculator
              </span>
              {!isMobile && (
                <GripHorizontal size={13} className="text-white/40 shrink-0" />
              )}
            </div>
            <span className="text-[10px] text-white/55 block leading-none mt-0.5">
              {isMobile
                ? expanded
                  ? "To'liq ko'rinish"
                  : "Savol bilan birga ko'rish"
                : "Oynani sudrab joylashtirish mumkin"}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-no-sound="true"
            onClick={handleClear}
            title="Hammasini tozalash"
            className="h-7 px-2 rounded-lg text-[11px] font-semibold text-white/80 hover:text-white hover:bg-white/12 inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <RotateCcw size={12} />
            <span className="hidden xs:inline">Tozalash</span>
          </button>

          <button
            type="button"
            data-no-sound="true"
            onClick={handleToggleExpand}
            title={expanded ? "Kichraytirish" : "Kengaytirish"}
            className="w-7 h-7 rounded-lg text-white/80 hover:text-white hover:bg-white/12 flex items-center justify-center transition-colors cursor-pointer"
          >
            {expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>

          <button
            type="button"
            data-no-sound="true"
            onClick={() => {
              soundFx.playTap();
              onClose();
            }}
            title="Yopish (Esc)"
            className="w-7 h-7 rounded-lg text-white/80 hover:text-white hover:bg-white/15 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Desmos Interactive Mount Area */}
      <div className="relative flex-1 w-full bg-white min-h-0">
        {loading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-white text-slate-500">
            <Loader2 size={24} className="animate-spin text-slate-800" />
            <span className="text-xs font-semibold">
              Desmos kalkulyatori yuklanmoqda...
            </span>
          </div>
        )}

        {loadError && !loading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 p-6 text-center bg-white text-slate-700">
            <AlertCircle size={26} className="text-rose-500" />
            <p className="text-xs font-semibold max-w-xs">{loadError}</p>
            <button
              type="button"
              onClick={() => void initializeCalculator()}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Qayta urinish
            </button>
          </div>
        )}

        <div ref={mountRef} className="w-full h-full" />
      </div>
    </div>
  );
}
