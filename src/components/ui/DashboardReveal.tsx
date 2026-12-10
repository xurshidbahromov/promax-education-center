"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Snowflake } from "lucide-react";
import LogoSantaHat from "@/components/ui/LogoSantaHat";

const INK_PATH = "M 10 35 Q 45 11, 80 35 T 150 35 T 220 35 Q 232 25, 240 35";

const AMBIENT_FLAKES = [
  { left: "10%", size: 13, duration: 7.5, delay: 0, drift: 14 },
  { left: "24%", size: 9, duration: 9.2, delay: 1.1, drift: -12 },
  { left: "38%", size: 11, duration: 8.1, delay: 0.4, drift: 10 },
  { left: "56%", size: 8, duration: 10.0, delay: 1.8, drift: -15 },
  { left: "72%", size: 14, duration: 7.8, delay: 0.7, drift: 12 },
  { left: "86%", size: 10, duration: 8.8, delay: 1.4, drift: -10 },
  { left: "93%", size: 12, duration: 9.5, delay: 0.2, drift: 8 },
];

export default function DashboardReveal({ isLoading = false }: { isLoading?: boolean }) {
  const [isFinished, setIsFinished] = useState(false);
  const pathRef = useRef<SVGPathElement | null>(null);
  const penRef = useRef<SVGGElement | null>(null);

  useEffect(() => {
    if (!isLoading) {
      const timer = setTimeout(() => {
        setIsFinished(true);
      }, 680);
      return () => clearTimeout(timer);
    }
  }, [isLoading]);

  // 100% pixel-perfect sync between ink stroke tip and pen nib via SVG getPointAtLength
  useEffect(() => {
    if (isFinished) return;
    let rafId = 0;
    let startTs: number | null = null;
    const CYCLE_MS = 2400; // 0..0.78 draw, 0.78..0.90 hold, 0.90..1.00 fade & reset
    let cachedLength = 0;
    let endPt: DOMPoint | null = null;

    const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;

    const tick = (now: number) => {
      if (startTs === null) startTs = now;
      const elapsed = (now - startTs) % CYCLE_MS;
      const norm = elapsed / CYCLE_MS;

      const pathEl = pathRef.current;
      const penEl = penRef.current;

      if (pathEl && penEl) {
        if (cachedLength === 0) {
          cachedLength = pathEl.getTotalLength();
          pathEl.style.strokeDasharray = `${cachedLength}`;
          endPt = pathEl.getPointAtLength(cachedLength);
        }

        if (norm < 0.78) {
          // Drawing phase: pen nib stays locked 1:1 to exact leading point of the ink path
          const drawT = easeInOutSine(norm / 0.78);
          const dist = drawT * cachedLength;
          const pt = pathEl.getPointAtLength(dist);
          const fadeIn = Math.min(1, norm / 0.08);

          pathEl.style.strokeDashoffset = `${(cachedLength - dist).toFixed(1)}`;
          pathEl.style.opacity = "1";
          penEl.setAttribute("transform", `translate(${pt.x.toFixed(2)}, ${pt.y.toFixed(2)})`);
          penEl.style.opacity = `${fadeIn.toFixed(2)}`;
        } else if (norm < 0.9 && endPt) {
          // Hold completed line briefly, lift pen gently
          const holdT = (norm - 0.78) / 0.12;
          pathEl.style.strokeDashoffset = "0";
          pathEl.style.opacity = "1";
          penEl.setAttribute(
            "transform",
            `translate(${endPt.x.toFixed(2)}, ${(endPt.y - holdT * 6).toFixed(2)})`
          );
          penEl.style.opacity = `${Math.max(0, 1 - holdT * 1.4).toFixed(2)}`;
        } else {
          // Smoothly fade out ink before next cycle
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

  return (
    <AnimatePresence>
      {!isFinished && (
        <motion.div
          key="dashboard-notebook-pen-reveal"
          initial={{ opacity: 1 }}
          animate={{ opacity: isLoading ? 1 : 0 }}
          exit={{ opacity: 0 }}
          transition={{
            duration: 0.65,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="fixed inset-0 z-[100] flex items-center justify-center pointer-events-none select-none overflow-hidden bg-slate-50 dark:bg-[#050a14]"
        >
          {/* Winter Frost Aurora Glow (zero GPU blur filter) */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "radial-gradient(circle at 50% 42%, rgba(56,189,248,0.14) 0%, rgba(0,86,210,0.08) 34%, transparent 72%)",
            }}
          />

          {/* Gentle Drifting Crystal Snowflakes in Backdrop */}
          <div aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none">
            {AMBIENT_FLAKES.map((flake, idx) => (
              <motion.div
                key={idx}
                initial={{ y: -30, x: 0, opacity: 0, rotate: 0 }}
                animate={{
                  y: ["0vh", "105vh"],
                  x: [0, flake.drift, -flake.drift * 0.6, flake.drift * 0.4],
                  opacity: [0, 0.65, 0.55, 0],
                  rotate: [0, 180, 360],
                }}
                transition={{
                  duration: flake.duration,
                  delay: flake.delay,
                  repeat: Infinity,
                  ease: "linear",
                }}
                style={{ left: flake.left }}
                className="absolute -top-6 text-sky-300/80 dark:text-sky-200/50"
              >
                <Snowflake size={flake.size} strokeWidth={1.6} />
              </motion.div>
            ))}
          </div>

          {/* ── Main Creative Core ── */}
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 15 }}
            animate={{
              scale: isLoading ? 1 : 1.04,
              opacity: isLoading ? 1 : 0,
              y: isLoading ? 0 : -8,
            }}
            transition={{
              duration: 0.55,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="relative flex flex-col items-center gap-5 z-10 max-w-sm w-full px-4"
          >
            {/* ── Promax Logo Emblem with Subtle Frost Halo ── */}
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="relative w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center drop-shadow-[0_8px_22px_rgba(56,189,248,0.28)]"
            >
              <LogoSantaHat size="lg" />
              <Image
                src="/Logo_without_sentence.png"
                alt="Promax Education"
                fill
                priority
                className="object-contain"
              />
            </motion.div>

            {/* ── Winter-Edition Spiral Education Notebook (Qishgi Daftar) ── */}
            <div className="relative w-full max-w-[340px]">
              {/* Sculpted Snowdrift Cap & Hanging Micro-Icicles resting on top of the Notebook */}
              <motion.div
                aria-hidden="true"
                initial={{ scaleY: 0.25, opacity: 0 }}
                animate={{ scaleY: 1, opacity: 1 }}
                transition={{ duration: 0.9, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformOrigin: "bottom center" }}
                className="absolute -top-[10px] left-5 right-5 h-[22px] z-30 pointer-events-none"
              >
                <svg
                  viewBox="0 0 300 28"
                  preserveAspectRatio="none"
                  className="w-full h-full overflow-visible drop-shadow-[0_2px_4px_rgba(56,189,248,0.22)]"
                >
                  {/* Soft glacier-blue snow shadow */}
                  <path
                    d="M4,15 C24,5 48,4 74,9 C104,14 130,2 162,5 C192,8 216,13 246,6 C268,1 284,6 296,15 L296,17 L4,17 Z"
                    className="fill-sky-200/80 dark:fill-sky-300/35"
                  />
                  {/* Fluffy pure-white snow crest */}
                  <path
                    d="M6,15 C26,6 50,5 75,10 C105,15 131,3 163,6 C193,9 217,13 247,7 C268,3 283,7 294,15 C292,17.5 280,17 265,16.5 C235,15.5 210,18 175,16.5 C135,15 102,18 66,16.5 C36,15.5 16,17.5 6,15 Z"
                    className="fill-white dark:fill-sky-50 stroke-sky-200/90 dark:stroke-sky-200/50"
                    strokeWidth="0.7"
                  />
                  {/* Delicate crystal icicles hanging from top-right snow overhang */}
                  <path
                    d="M244,16 L247,26 L250,16 Z"
                    className="fill-sky-100/95 dark:fill-sky-200/80 stroke-sky-200/80 dark:stroke-white/40"
                    strokeWidth="0.5"
                  />
                  <path
                    d="M254,15.5 L256,22 L258,15.5 Z"
                    className="fill-white/95 dark:fill-sky-100/80 stroke-sky-200/70 dark:stroke-white/30"
                    strokeWidth="0.4"
                  />
                  <path
                    d="M68,16 L70.2,23 L72.4,16 Z"
                    className="fill-sky-100/90 dark:fill-sky-200/75 stroke-sky-200/75 dark:stroke-white/30"
                    strokeWidth="0.45"
                  />
                </svg>
              </motion.div>

              <div className="relative w-full bg-white/95 dark:bg-slate-900/95 rounded-3xl p-5 sm:p-6 border border-sky-200/70 dark:border-sky-900/50 shadow-[0_18px_44px_rgba(14,116,144,0.10)] dark:shadow-[0_22px_54px_rgba(0,0,0,0.55)] overflow-hidden">
                {/* Subtle Winter Frost Corner Watermark */}
                <Snowflake
                  size={84}
                  strokeWidth={1.1}
                  className="absolute -right-5 -bottom-5 text-sky-400/12 dark:text-sky-300/10 rotate-12 pointer-events-none"
                />

                {/* Left Spiral Binder Rings (Frosted Metallic Rings) */}
                <div className="absolute left-2 top-0 bottom-0 flex flex-col justify-around py-3 z-20 pointer-events-none">
                  {[...Array(6)].map((_, i) => (
                    <div key={i} className="flex items-center">
                      <div className="w-2 h-2 rounded-full bg-sky-200/90 dark:bg-slate-700 shadow-inner" />
                      <div className="w-4 h-1 bg-gradient-to-r from-sky-300 to-slate-200 dark:from-sky-500/60 dark:to-slate-500 rounded-full -ml-1 shadow-sm" />
                    </div>
                  ))}
                </div>

                {/* Vertical Notebook Frost Margin Line */}
                <div className="absolute left-10 top-0 bottom-0 w-px bg-sky-400/35 dark:bg-sky-400/25 z-10" />

                {/* Notebook Header Line */}
                <div className="pl-8 pb-3 flex items-center justify-between border-b border-sky-100 dark:border-slate-800/80">
                  <span className="text-[10px] font-extrabold tracking-widest text-brand-blue dark:text-sky-400 uppercase">
                    PROMAX DAFTARI
                  </span>
                  <span className="inline-flex items-center gap-1 text-[9px] font-bold text-sky-600/80 dark:text-sky-300/80 uppercase tracking-wider">
                    <Snowflake size={10} className="animate-[spin_10s_linear_infinite]" />
                    <span>DARS § 1</span>
                  </span>
                </div>

                {/* Notebook Writing Area — 100% Unified SVG Coordinate System */}
                <div className="relative pl-8 pt-2 pb-1 h-28 flex items-center">
                  <svg
                    viewBox="0 0 250 70"
                    className="w-full h-full overflow-visible"
                  >
                    <defs>
                      <linearGradient id="promaxWinterInk" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#0056D2" />
                        <stop offset="55%" stopColor="#0EA5E9" />
                        <stop offset="100%" stopColor="#7DD3FC" />
                      </linearGradient>
                    </defs>

                    {/* Horizontal Notebook Ruled Lines */}
                    <line x1="0" y1="12" x2="250" y2="12" stroke="currentColor" className="text-sky-100 dark:text-slate-800" strokeWidth="1" />
                    <line x1="0" y1="35" x2="250" y2="35" stroke="currentColor" className="text-sky-100 dark:text-slate-800" strokeWidth="1" />
                    <line x1="0" y1="58" x2="250" y2="58" stroke="currentColor" className="text-sky-100 dark:text-slate-800" strokeWidth="1" />

                    {/* The Drawn Frost-Ink Line — Driven 1:1 with Pen Nib via getPointAtLength */}
                    <path
                      ref={pathRef}
                      d={INK_PATH}
                      fill="none"
                      stroke="url(#promaxWinterInk)"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ strokeDasharray: 400, strokeDashoffset: 400 }}
                    />

                    {/* ── Winter Fountain Pen (Exact Nib Tip (0,0) locked to Path + Ice Spark) ── */}
                    <g ref={penRef} transform="translate(10, 35)" style={{ opacity: 0 }}>
                      {/* Delicate Ice-Crystal Spark right at the writing tip */}
                      <circle cx="0" cy="0" r="4.5" fill="rgba(56, 189, 248, 0.25)" />
                      <g stroke="#38BDF8" strokeWidth="0.9" strokeLinecap="round">
                        <line x1="-3.5" y1="0" x2="3.5" y2="0" />
                        <line x1="0" y1="-3.5" x2="0" y2="3.5" />
                      </g>

                      {/* Pen Graphics: Origin (0,0) is EXACTLY the Nib Tip Point, slanted to the right */}
                      <g transform="rotate(38)">
                        {/* Frosted Silver-Gold Nib Body */}
                        <polygon points="0,0 -4,-12 4,-12" fill="#F59E0B" />
                        {/* Nib Slit & Frost Breather Hole */}
                        <line x1="0" y1="0" x2="0" y2="-7" stroke="#78350F" strokeWidth="0.8" />
                        <circle cx="0" cy="-7" r="0.9" fill="#0EA5E9" />

                        {/* Pen Neck Collar */}
                        <rect x="-4.5" y="-15" width="9" height="3" fill="#0F172A" rx="0.5" />

                        {/* Pen Body (Winter Glacier-Blue Metallic Barrel) */}
                        <polygon points="-4.5,-15 4.5,-15 5.5,-45 -5.5,-45" fill="#0056D2" />

                        {/* Frosted Ice Ring Trim */}
                        <rect x="-5" y="-30" width="10" height="2.5" fill="#BAE6FD" />

                        {/* Crisp Snow-White Accent Band */}
                        <rect x="-5.5" y="-42" width="11" height="3.5" fill="#F8FAFC" rx="0.5" />
                      </g>
                    </g>
                  </svg>
                </div>
              </div>
            </div>

            {/* ── Brand Typography ── */}
            <div className="flex flex-col items-center gap-1 text-center">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white font-brand tracking-[0.16em] uppercase leading-none">
                Promax
              </h1>

              <p className="text-[11px] font-bold tracking-[0.25em] uppercase text-slate-500 dark:text-slate-400 mt-0.5">
                {isLoading ? "O'quvchi Kabineti" : "Tayyor"}
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
