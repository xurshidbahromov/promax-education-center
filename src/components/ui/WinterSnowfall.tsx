"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import Snowfall from "react-snowfall";

function buildSnowflakeImages(strokeColor: string): HTMLImageElement[] {
  if (typeof window === "undefined") return [];

  // Crisp 6-pointed crystal snowflake SVG
  const crystalSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none" stroke="${strokeColor}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <line x1="16" y1="2" x2="16" y2="30"/>
    <line x1="3.88" y1="9" x2="28.12" y2="23"/>
    <line x1="28.12" y1="9" x2="3.88" y2="23"/>
    <polyline points="12.5,5.5 16,9 19.5,5.5"/>
    <polyline points="12.5,26.5 16,23 19.5,26.5"/>
    <polyline points="6.5,14 10,12.5 8.5,8.5"/>
    <polyline points="25.5,18 22,19.5 23.5,23.5"/>
    <polyline points="23.5,8.5 22,12.5 25.5,14"/>
    <polyline points="8.5,23.5 10,19.5 6.5,18"/>
  </svg>`;

  // Delicate minimalist 6-star frost crystal SVG
  const starSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="1.6" stroke-linecap="round">
    <line x1="12" y1="2" x2="12" y2="22"/>
    <line x1="3.34" y1="7" x2="20.66" y2="17"/>
    <line x1="20.66" y1="7" x2="3.34" y2="17"/>
    <circle cx="12" cy="12" r="2" fill="${strokeColor}" stroke="none"/>
  </svg>`;

  return [crystalSvg, starSvg].map((svg) => {
    const img = new window.Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    return img;
  });
}

/**
 * Always-on winter snowfall powered by `react-snowfall` with real rotating
 * crystal snowflake shapes, Light/Dark theme adaptation, and exam-mode focus protection.
 */
export default function WinterSnowfall() {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  const isExamTaking =
    pathname?.includes("/take") || pathname?.startsWith("/tg/link");

  useEffect(() => {
    const syncEnv = () => {
      setMounted(true);
      setIsDark(document.documentElement.classList.contains("dark"));
      setIsMobile(window.innerWidth < 768);
    };
    const raf = window.requestAnimationFrame(syncEnv);

    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains("dark"));
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", onResize);

    return () => {
      window.cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("resize", onResize);
    };
  }, []);

  const images = useMemo(() => {
    if (!mounted) return [];
    const stroke = isDark ? "#e2f1ff" : "#93bce6";
    return buildSnowflakeImages(stroke);
  }, [mounted, isDark]);

  if (!mounted || isExamTaking) return null;

  return (
    <Snowfall
      snowflakeCount={isMobile ? 42 : 78}
      images={images.length > 0 ? images : undefined}
      color={isDark ? "#e2f1ff" : "#93bce6"}
      radius={images.length > 0 ? [7, 15] : [1.5, 3.5]}
      speed={[0.45, 1.35]}
      wind={[-0.4, 0.85]}
      rotationSpeed={[-0.8, 0.8]}
      style={{
        position: "fixed",
        inset: 0,
        width: "100vw",
        height: "100vh",
        zIndex: 45,
        pointerEvents: "none",
        opacity: isDark ? 0.72 : 0.78,
      }}
    />
  );
}
