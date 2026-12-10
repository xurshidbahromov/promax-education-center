"use client";

import { motion } from "framer-motion";

interface NavSnowCapProps {
  variant: "mobile-dock" | "sidebar-item";
}

/**
 * Organic, slowly accumulating snowdrift cap that settles naturally on top of:
 * - Mobile floating bottom navbar (`variant="mobile-dock"`)
 * - Desktop left sidebar's active/selected tab (`variant="sidebar-item"`)
 */
export default function NavSnowCap({ variant }: NavSnowCapProps) {
  if (variant === "mobile-dock") {
    return (
      <motion.div
        aria-hidden="true"
        initial={{ scaleY: 0.15, opacity: 0 }}
        animate={{ scaleY: 1, opacity: 1 }}
        transition={{ duration: 8, ease: [0.22, 1, 0.36, 1] }}
        style={{ transformOrigin: "bottom center" }}
        className="pointer-events-none select-none absolute -top-[8px] left-5 right-5 h-[13px] z-20"
      >
        <svg
          viewBox="0 0 360 18"
          preserveAspectRatio="none"
          className="w-full h-full overflow-visible drop-shadow-[0_1px_2px_rgba(148,179,214,0.35)] dark:drop-shadow-[0_1px_4px_rgba(186,230,253,0.3)]"
        >
          {/* Soft frost-blue underside cushion */}
          <path
            d="M4,15 C22,6 44,5 68,10 C92,14 114,4 146,6 C176,8 196,13 226,7 C256,2 282,5 306,10 C324,13 342,8 356,15 L356,17 L4,17 Z"
            className="fill-sky-200/70 dark:fill-sky-300/35"
          />
          {/* Main organic sculpted snow crest */}
          <path
            d="M6,15 C24,7 45,6 68,11 C92,15 115,5 147,7 C177,9 198,13 227,8 C257,3 283,6 307,11 C324,14 341,9 354,15 C354,17 348,17 340,16.5 C312,15.5 292,17.5 262,16.5 C226,15.5 198,17.5 162,16.5 C124,15.5 96,17.5 60,16.5 C32,15.8 14,17 6,15 Z"
            className="fill-white dark:fill-slate-100 stroke-sky-200/80 dark:stroke-white/40"
            strokeWidth="0.7"
          />
          {/* Delicate overhanging frost beads */}
          <circle cx="72" cy="16.2" r="1.4" className="fill-white dark:fill-slate-100" />
          <circle cx="195" cy="16.4" r="1.6" className="fill-white dark:fill-slate-100" />
          <circle cx="305" cy="16.1" r="1.3" className="fill-white dark:fill-slate-100" />
        </svg>
      </motion.div>
    );
  }

  return (
    <motion.div
      aria-hidden="true"
      initial={{ scaleY: 0.1, opacity: 0 }}
      animate={{ scaleY: 1, opacity: 1 }}
      transition={{ duration: 4.2, ease: [0.22, 1, 0.36, 1] }}
      style={{ transformOrigin: "bottom center" }}
      className="pointer-events-none select-none absolute -top-[6px] left-3 right-3 h-[11px] z-20"
    >
      <svg
        viewBox="0 0 220 16"
        preserveAspectRatio="none"
        className="w-full h-full overflow-visible drop-shadow-[0_1px_2px_rgba(148,179,214,0.4)] dark:drop-shadow-[0_1px_4px_rgba(186,230,253,0.35)]"
      >
        {/* Frosty ice-blue base shadow */}
        <path
          d="M3,13 C18,5 36,4 56,8 C78,12 98,3 124,5 C148,7 166,11 188,6 C201,3 211,6 217,13 L217,15 L3,15 Z"
          className="fill-sky-200/75 dark:fill-sky-300/45"
        />
        {/* Crisp sculpted snow crest */}
        <path
          d="M5,13 C19,6 37,5 57,9 C78,13 99,4 125,6 C149,8 167,11 189,7 C201,4.5 210,7 215,13 C215,14.8 206,15 194,14.5 C170,13.5 152,15.5 126,14.5 C98,13.6 74,15.4 48,14.4 C26,13.6 12,15 5,13 Z"
          className="fill-white dark:fill-sky-50 stroke-sky-200/90 dark:stroke-sky-300/60"
          strokeWidth="0.7"
        />
        {/* Subtle snow overhang beads */}
        <circle cx="58" cy="14.5" r="1.4" className="fill-white dark:fill-sky-50" />
        <circle cx="152" cy="14.6" r="1.5" className="fill-white dark:fill-sky-50" />
      </svg>
    </motion.div>
  );
}
