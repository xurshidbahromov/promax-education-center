"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Snowflake } from "lucide-react";
import LogoSantaHat from "@/components/ui/LogoSantaHat";

const ADMIN_INK_PATH = "M 10 35 Q 45 11, 80 35 T 150 35 T 220 35 Q 232 25, 240 35";

export default function AdminReveal({
  isLoading = false,
  role = "admin",
}: {
  isLoading?: boolean;
  role?: string;
}) {
  const [isFinished, setIsFinished] = useState(false);
  const pathRef = useRef<SVGPathElement | null>(null);
  const penRef = useRef<SVGGElement | null>(null);

  useEffect(() => {
    if (!isLoading) {
      const timer = setTimeout(() => {
        setIsFinished(true);
      }, 520);
      return () => clearTimeout(timer);
    }
  }, [isLoading]);

  // 100% pixel-perfect sync between ink stroke tip and pen nib via SVG getPointAtLength
  useEffect(() => {
    if (isFinished) return;
    let rafId = 0;
    let startTs: number | null = null;
    const CYCLE_MS = 2300;
    let cachedLength = 0;
    let endPt: DOMPoint | null = null;

    const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;

    const tick = (now: number) => {
      if (startTs === null) startTs = now;
      const norm = ((now - startTs) % CYCLE_MS) / CYCLE_MS;

      const pathEl = pathRef.current;
      const penEl = penRef.current;

      if (pathEl && penEl) {
        if (cachedLength === 0) {
          cachedLength = pathEl.getTotalLength();
          pathEl.style.strokeDasharray = `${cachedLength}`;
          endPt = pathEl.getPointAtLength(cachedLength);
        }

        if (norm < 0.78) {
          const drawT = easeInOutSine(norm / 0.78);
          const dist = drawT * cachedLength;
          const pt = pathEl.getPointAtLength(dist);
          const fadeIn = Math.min(1, norm / 0.08);

          pathEl.style.strokeDashoffset = `${(cachedLength - dist).toFixed(1)}`;
          pathEl.style.opacity = "1";
          penEl.setAttribute("transform", `translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})`);
          penEl.style.opacity = `${fadeIn.toFixed(2)}`;
        } else if (norm < 0.9 && endPt) {
          const holdT = (norm - 0.78) / 0.12;
          pathEl.style.strokeDashoffset = "0";
          pathEl.style.opacity = "1";
          penEl.setAttribute(
            "transform",
            `translate(${(endPt.x + holdT * 3).toFixed(1)}, ${(endPt.y - holdT * 7).toFixed(1)})`
          );
          penEl.style.opacity = `${Math.max(0, 1 - holdT * 1.5).toFixed(2)}`;
        } else {
          const fadeOut = 1 - (norm - 0.9) / 0.1;
          pathEl.style.strokeDashoffset = "0";
          pathEl.style.opacity = `${Math.max(0, fadeOut).toFixed(2)}`;
          penEl.style.opacity = "0";
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isFinished]);

  if (isFinished) return null;

  const roleLabel =
    role === "teacher"
      ? "Ustoz Kabineti"
      : role === "staff"
      ? "Xodim Portali"
      : "Boshqaruv Tizimi";

  return (
    <div
      style={{ willChange: "opacity" }}
      className={`fixed inset-0 z-[100] flex items-center justify-center pointer-events-none select-none overflow-hidden bg-slate-50 dark:bg-[#050a14] transition-opacity duration-500 ease-out ${
        isLoading ? "opacity-100" : "opacity-0"
      }`}
    >
      {/* Winter Frost Radial Aura */}
      <div
        className="absolute inset-0 pointer-events-none opacity-80 dark:opacity-50"
        style={{
          background:
            "radial-gradient(circle at 42% 38%, rgba(56,189,248,0.14), transparent 52%), radial-gradient(circle at 65% 65%, rgba(0,86,210,0.10), transparent 52%)",
        }}
      />

      <div
        style={{ willChange: "transform, opacity" }}
        className={`relative flex flex-col items-center gap-5 z-10 max-w-sm w-full px-4 transition-transform duration-500 ease-out ${
          isLoading ? "scale-100 translate-y-0" : "scale-[1.03] -translate-y-2"
        }`}
      >
        {/* Promax Logo Emblem */}
        <div className="relative w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center drop-shadow-[0_8px_20px_rgba(56,189,248,0.22)]">
          <LogoSantaHat size="lg" />
          <Image
            src="/Logo_without_sentence.png"
            alt="Promax Admin Portal"
            fill
            priority
            className="object-contain"
          />
        </div>

        {/* Winter-Edition Spiral Admin Ledger (Boshqaruv Jurnali) */}
        <div className="relative w-full max-w-[340px]">
          {/* Snowdrift Cap & Micro-Icicles on top of Admin Ledger */}
          <div
            aria-hidden="true"
            className="absolute -top-[10px] left-5 right-5 h-[22px] z-30 pointer-events-none"
          >
            <svg
              viewBox="0 0 300 28"
              preserveAspectRatio="none"
              className="w-full h-full overflow-visible drop-shadow-[0_2px_4px_rgba(56,189,248,0.22)]"
            >
              <path
                d="M4,15 C24,5 48,4 74,9 C104,14 130,2 162,5 C192,8 216,13 246,6 C268,1 284,6 296,15 L296,17 L4,17 Z"
                className="fill-sky-200/80 dark:fill-sky-300/35"
              />
              <path
                d="M6,15 C26,6 50,5 75,10 C105,15 131,3 163,6 C193,9 217,13 247,7 C268,3 283,7 294,15 C292,17.5 280,17 265,16.5 C235,15.5 210,18 175,16.5 C135,15 102,18 66,16.5 C36,15.5 16,17.5 6,15 Z"
                className="fill-white dark:fill-sky-50 stroke-sky-200/90 dark:stroke-sky-200/50"
                strokeWidth="0.7"
              />
              <path
                d="M244,16 L247,26 L250,16 Z"
                className="fill-sky-100/95 dark:fill-sky-200/80 stroke-sky-200/80 dark:stroke-white/40"
                strokeWidth="0.5"
              />
              <path
                d="M68,16 L70.2,23 L72.4,16 Z"
                className="fill-sky-100/90 dark:fill-sky-200/75 stroke-sky-200/75 dark:stroke-white/30"
                strokeWidth="0.45"
              />
            </svg>
          </div>

          <div className="relative w-full bg-white/95 dark:bg-slate-900/95 rounded-[28px] p-5 sm:p-6 border border-sky-200/70 dark:border-sky-900/50 shadow-[0_18px_40px_rgba(14,116,144,0.10)] dark:shadow-[0_18px_44px_rgba(0,0,0,0.55)] overflow-hidden">
            {/* Subtle Snowflake Watermark */}
            <Snowflake
              size={80}
              strokeWidth={1.1}
              className="absolute -right-5 -bottom-5 text-sky-400/12 dark:text-sky-300/10 rotate-12 pointer-events-none"
            />

            {/* Left Spiral Binder Rings */}
            <div className="absolute left-2 top-0 bottom-0 flex flex-col justify-around py-4 z-20 pointer-events-none">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="flex items-center">
                  <div className="w-2 h-2 rounded-full bg-sky-200/90 dark:bg-slate-700" />
                  <div className="w-3.5 h-1 bg-gradient-to-r from-sky-300 to-slate-200 dark:from-sky-500/60 dark:to-slate-500 rounded-full -ml-1" />
                </div>
              ))}
            </div>

            {/* Vertical Margin Hairline */}
            <div className="absolute left-9 top-0 bottom-0 w-px bg-sky-400/30 dark:bg-sky-400/25 z-10" />

            {/* Header */}
            <div className="pl-7 pb-3 flex items-center justify-between border-b border-sky-100 dark:border-slate-800/80">
              <div className="flex items-center gap-1.5">
                <Snowflake size={11} className="text-sky-500 animate-[spin_10s_linear_infinite]" />
                <span className="text-[10px] font-extrabold tracking-[0.16em] text-brand-blue dark:text-sky-400 uppercase">
                  BOSHQARUV JURNALI
                </span>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-700 dark:text-sky-300 text-[9px] font-extrabold uppercase tracking-wider">
                ADMIN
              </span>
            </div>

            {/* Unified SVG Coordinate System */}
            <div className="relative pl-7 pt-2 pb-1 h-28 flex items-center">
              <svg viewBox="0 0 250 70" className="w-full h-full overflow-visible">
                <defs>
                  <linearGradient id="adminWinterInk" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#0056D2" />
                    <stop offset="55%" stopColor="#0EA5E9" />
                    <stop offset="100%" stopColor="#7DD3FC" />
                  </linearGradient>
                </defs>

                <line x1="0" y1="12" x2="250" y2="12" stroke="currentColor" className="text-sky-100 dark:text-slate-800" strokeWidth="1" />
                <line x1="0" y1="35" x2="250" y2="35" stroke="currentColor" className="text-sky-100 dark:text-slate-800" strokeWidth="1" />
                <line x1="0" y1="58" x2="250" y2="58" stroke="currentColor" className="text-sky-100 dark:text-slate-800" strokeWidth="1" />

                {/* Ink Line — locked 1:1 with Pen Nib via getPointAtLength */}
                <path
                  ref={pathRef}
                  d={ADMIN_INK_PATH}
                  fill="none"
                  stroke="url(#adminWinterInk)"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ strokeDasharray: 400, strokeDashoffset: 400 }}
                />

                {/* Winter Fountain Pen + Ice Spark */}
                <g ref={penRef} transform="translate(10, 35)" style={{ opacity: 0 }}>
                  <circle cx="0" cy="0" r="4.2" fill="rgba(56, 189, 248, 0.25)" />
                  <g stroke="#38BDF8" strokeWidth="0.9" strokeLinecap="round">
                    <line x1="-3.2" y1="0" x2="3.2" y2="0" />
                    <line x1="0" y1="-3.2" x2="0" y2="3.2" />
                  </g>
                  <g transform="rotate(36)">
                    <polygon points="0,0 -3.4,-11 3.4,-11" fill="#F59E0B" />
                    <line x1="0" y1="0" x2="0" y2="-6.5" stroke="#92400E" strokeWidth="0.7" />
                    <rect x="-3.8" y="-14" width="7.6" height="3.2" fill="#0F172A" rx="0.8" />
                    <polygon points="-3.8,-14 3.8,-14 4.6,-42 -4.6,-42" fill="#0056D2" />
                    <rect x="-4.4" y="-37" width="8.8" height="3" fill="#BAE6FD" rx="0.6" />
                    <rect x="-4.6" y="-44.5" width="9.2" height="2.8" fill="#F8FAFC" rx="1.2" />
                  </g>
                </g>
              </svg>
            </div>
          </div>
        </div>

        {/* Brand Typography */}
        <div className="flex flex-col items-center gap-1 text-center">
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white font-brand tracking-[0.16em] uppercase leading-none">
            Promax
          </h1>
          <p className="text-[11px] font-bold tracking-[0.22em] uppercase text-slate-500 dark:text-slate-400 mt-0.5">
            {isLoading ? roleLabel : "Tayyor"}
          </p>
        </div>
      </div>
    </div>
  );
}
