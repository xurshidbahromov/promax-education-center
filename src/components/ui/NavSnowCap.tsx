"use client";

import { motion } from "framer-motion";

interface NavSnowCapProps {
  variant: "mobile-dock" | "sidebar-item" | "logo-island" | "status-island";
}

/**
 * Handcrafted miniature Pine Tree (Archa) + Wrapped Gift Box (Sovg'a) SVG
 * Fixed aspect ratio so figurines never stretch or distort.
 */
function MiniTreeAndGift({ showSecondGift = false }: { showSecondGift?: boolean }) {
  return (
    <svg
      width={showSecondGift ? 52 : 38}
      height={24}
      viewBox={showSecondGift ? "0 0 52 24" : "0 0 38 24"}
      fill="none"
      className="overflow-visible drop-shadow-[0_1px_2px_rgba(15,23,42,0.18)]"
    >
      {/* Pine Tree (Archa) */}
      <g>
        {/* Trunk */}
        <rect x="11.5" y="19.5" width="3" height="3.5" rx="0.6" fill="#78350F" />
        {/* Bottom Tier */}
        <path d="M13 10.5 L4.5 20.2 Q13 21.4 21.5 20.2 Z" fill="#15803D" />
        {/* Middle Tier */}
        <path d="M13 6.5 L6.2 15.2 Q13 16.2 19.8 15.2 Z" fill="#16A34A" />
        {/* Top Tier */}
        <path d="M13 3.2 L8.2 10.6 Q13 11.4 17.8 10.6 Z" fill="#22C55E" />
        {/* Soft snow tips on branches */}
        <path d="M13 3.2 L10.6 7 Q13 7.6 15.4 7 Z" fill="#FFFFFF" opacity="0.9" />
        <path d="M7.6 14.5 Q9.5 13.6 11.2 14.8" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" opacity="0.85" />
        <path d="M15.2 19.3 Q17.4 18.5 19.4 19.6" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" opacity="0.85" />
        {/* Tiny Ornaments */}
        <circle cx="10.8" cy="12.5" r="1.1" fill="#EF4444" />
        <circle cx="15.3" cy="16.8" r="1.15" fill="#F59E0B" />
        <circle cx="10.2" cy="17.8" r="1.05" fill="#38BDF8" />
        {/* Golden Star on top */}
        <motion.path
          animate={{ scale: [1, 1.18, 1], opacity: [0.9, 1, 0.9] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
          style={{ transformOrigin: "13px 2.4px" }}
          d="M13 0.2 L13.7 1.7 L15.3 1.9 L14.1 3 L14.4 4.6 L13 3.8 L11.6 4.6 L11.9 3 L10.7 1.9 L12.3 1.7 Z"
          fill="#FBBF24"
        />
      </g>

      {/* Gift Box 1 (Festive Crimson + Gold Ribbon) */}
      <g transform="translate(22, 13.5)">
        <rect x="0.5" y="2.2" width="11" height="7.3" rx="1.4" fill="#EF4444" />
        <rect x="0" y="1.4" width="12" height="2.4" rx="0.9" fill="#DC2626" />
        {/* Gold vertical & horizontal ribbon */}
        <rect x="5.1" y="1.4" width="1.8" height="8.1" fill="#FBBF24" />
        <rect x="0.5" y="5.1" width="11" height="1.4" fill="#FBBF24" opacity="0.9" />
        {/* Ribbon bow */}
        <path d="M6 1.6 C4.3 0, 2.5 0.6, 3.8 1.6 Z" fill="#FBBF24" />
        <path d="M6 1.6 C7.7 0, 9.5 0.6, 8.2 1.6 Z" fill="#FBBF24" />
      </g>

      {/* Gift Box 2 (Royal Blue + Gold Ribbon) */}
      {showSecondGift && (
        <g transform="translate(36.5, 15.2)">
          <rect x="0.5" y="1.8" width="9.5" height="6" rx="1.2" fill="#2563EB" />
          <rect x="0" y="1.1" width="10.5" height="2" rx="0.8" fill="#1D4ED8" />
          <rect x="4.4" y="1.1" width="1.6" height="6.7" fill="#FDE047" />
          <path d="M5.2 1.2 C3.8 -0.1, 2.5 0.4, 3.5 1.2 Z" fill="#FDE047" />
          <path d="M5.2 1.2 C6.6 -0.1, 7.9 0.4, 6.9 1.2 Z" fill="#FDE047" />
        </g>
      )}
    </svg>
  );
}

/**
 * Handcrafted cute minimalist Snowman (Qorbobo) SVG
 */
function MiniSnowman() {
  return (
    <svg
      width={24}
      height={24}
      viewBox="0 0 24 24"
      fill="none"
      className="overflow-visible drop-shadow-[0_1px_2px_rgba(15,23,42,0.18)]"
    >
      {/* Stick arms */}
      <path d="M6.5 15 L2.5 12.2" stroke="#78350F" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M17.5 15 L21.2 12.4" stroke="#78350F" strokeWidth="1.2" strokeLinecap="round" />
      {/* Bottom snowball */}
      <circle cx="12" cy="17.5" r="5.3" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="0.8" />
      {/* Coal buttons */}
      <circle cx="12" cy="16.4" r="0.85" fill="#1E293B" />
      <circle cx="12" cy="19.1" r="0.85" fill="#1E293B" />
      {/* Head snowball */}
      <circle cx="12" cy="9.6" r="3.9" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="0.8" />
      {/* Cozy Red Scarf */}
      <path d="M8.5 12.6 Q12 13.8 15.5 12.6" stroke="#EF4444" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M14.4 13 L15.6 16.5" stroke="#DC2626" strokeWidth="1.8" strokeLinecap="round" />
      {/* Eyes */}
      <circle cx="10.7" cy="8.9" r="0.65" fill="#0F172A" />
      <circle cx="13.3" cy="8.9" r="0.65" fill="#0F172A" />
      {/* Carrot Nose */}
      <path d="M12 9.8 L15.4 10.4 L12 10.9 Z" fill="#F97316" />
      {/* Cute Winter Hat / Beanie */}
      <path d="M8.6 6.8 C8.8 3.6, 15.2 3.6, 15.4 6.8 Z" fill="#DC2626" />
      <rect x="7.8" y="6.2" width="8.4" height="1.7" rx="0.85" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="0.4" />
      <circle cx="12" cy="3.1" r="1.25" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="0.4" />
    </svg>
  );
}

/**
 * Organic, slowly accumulating snowdrift cap (+ festive holiday island toppers):
 * - Mobile floating bottom navbar (`variant="mobile-dock"`)
 * - Desktop left sidebar's active/selected tab (`variant="sidebar-item"`)
 * - Top-left Logo Island (`variant="logo-island"` — snow + Pine Tree + Gift)
 * - Top-right Status Island (`variant="status-island"` — snow + Snowman + Pine Tree + Gifts)
 */
export default function NavSnowCap({ variant }: NavSnowCapProps) {
  if (variant === "logo-island") {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-x-0 top-0 z-20"
      >
        {/* Soft snow crest hugging the rounded pill top */}
        <motion.div
          initial={{ scaleY: 0.2, opacity: 0 }}
          animate={{ scaleY: 1, opacity: 1 }}
          transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
          style={{ transformOrigin: "bottom center" }}
          className="absolute -top-[5px] left-3 right-3 h-[9px]"
        >
          <svg
            viewBox="0 0 140 12"
            preserveAspectRatio="none"
            className="w-full h-full overflow-visible drop-shadow-[0_1px_2px_rgba(148,179,214,0.35)]"
          >
            <path
              d="M3,10 C18,3 36,3 54,7 C74,10 92,2 114,5 C126,6.5 133,6 137,10 L137,11.5 L3,11.5 Z"
              className="fill-sky-200/75 dark:fill-sky-300/35"
            />
            <path
              d="M5,10 C19,4 37,4 55,7.5 C74,10.5 93,3 114,5.5 C125,7 132,7 135,10 C134,11.6 124,11.5 112,11 C90,10.4 72,11.8 50,11 C28,10.3 14,11.6 5,10 Z"
              className="fill-white dark:fill-sky-50 stroke-sky-200/80 dark:stroke-white/40"
              strokeWidth="0.6"
            />
          </svg>
        </motion.div>

        {/* Perched Miniature Pine Tree & Wrapped Gift Box */}
        <motion.div
          initial={{ y: 4, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.7, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="absolute -top-[20px] right-3"
        >
          <MiniTreeAndGift showSecondGift={false} />
        </motion.div>
      </div>
    );
  }

  if (variant === "status-island") {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-x-0 top-0 z-20"
      >
        {/* Soft snow crest hugging the rounded status pill top */}
        <motion.div
          initial={{ scaleY: 0.2, opacity: 0 }}
          animate={{ scaleY: 1, opacity: 1 }}
          transition={{ duration: 1.5, ease: [0.22, 1, 0.36, 1] }}
          style={{ transformOrigin: "bottom center" }}
          className="absolute -top-[5px] left-3.5 right-3.5 h-[9px]"
        >
          <svg
            viewBox="0 0 220 12"
            preserveAspectRatio="none"
            className="w-full h-full overflow-visible drop-shadow-[0_1px_2px_rgba(148,179,214,0.35)]"
          >
            <path
              d="M3,10 C22,3 44,3 68,7 C94,10 118,2 148,5 C174,7.5 196,4 217,10 L217,11.5 L3,11.5 Z"
              className="fill-sky-200/75 dark:fill-sky-300/35"
            />
            <path
              d="M5,10 C23,4 45,4 69,7.5 C95,10.5 119,3 149,5.5 C174,8 196,5 215,10 C213,11.6 198,11.4 180,11 C150,10.2 122,11.8 90,11 C56,10.2 26,11.6 5,10 Z"
              className="fill-white dark:fill-sky-50 stroke-sky-200/80 dark:stroke-white/40"
              strokeWidth="0.6"
            />
          </svg>
        </motion.div>

        {/* Perched Snowman (left) + Pine Tree & Gifts (right) */}
        <motion.div
          initial={{ y: 4, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.7, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="absolute -top-[21px] left-3.5 right-3.5 flex items-end justify-between"
        >
          <MiniSnowman />
          <MiniTreeAndGift showSecondGift />
        </motion.div>
      </div>
    );
  }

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
