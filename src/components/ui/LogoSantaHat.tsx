"use client";

interface LogoSantaHatProps {
  size?: "xs" | "sm" | "md" | "lg";
}

const SIZE_CLASSES: Record<NonNullable<LogoSantaHatProps["size"]>, string> = {
  xs: "w-[17px] h-[14px] -top-[7px] -left-[4px]",
  sm: "w-[22px] h-[18px] -top-[9px] -left-[5px]",
  md: "w-[30px] h-[24px] -top-[12px] -left-[7px]",
  lg: "w-[46px] h-[36px] -top-[16px] -left-[9px]",
};

/**
 * Handcrafted miniature Santa hat perched playfully on the top-left corner
 * of any `relative` Promax logo container.
 */
export default function LogoSantaHat({ size = "md" }: LogoSantaHatProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 44 36"
      fill="none"
      className={`pointer-events-none select-none absolute z-20 -rotate-[18deg] overflow-visible drop-shadow-[0_1.5px_2px_rgba(15,23,42,0.22)] ${SIZE_CLASSES[size]}`}
    >
      {/* Curved Santa Hat Tail & Body */}
      <path
        d="M6 25 C8 12, 18 4, 29 7 C35 8.5, 38 13, 39 17.5 C34.5 16.2, 31 16.5, 29.5 19.5 C27.5 16, 22 14.5, 16 18 C12.5 20, 10 22.5, 6 25 Z"
        fill="#EF4444"
      />
      {/* Deeper Crimson Fold Shading */}
      <path
        d="M6 25 C10 17, 17 12.5, 26 13 C29.5 13.2, 32 15.5, 32.5 17.2 C29.5 17.8, 28 21, 27.5 25 Z"
        fill="#DC2626"
      />
      {/* Subtle Gloss Highlight */}
      <path
        d="M11.5 19.5 C14.5 13.5, 20.5 9.8, 26.8 10.2"
        stroke="#FCA5A5"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.55"
      />
      {/* Fluffy White Pom-Pom at Drooping Tip */}
      <circle
        cx="38.8"
        cy="19"
        r="4.2"
        fill="#FFFFFF"
        stroke="#E2E8F0"
        strokeWidth="0.9"
      />
      {/* Fluffy White Fur Trim Brim */}
      <path
        d="M3.5 24.5 C3.5 22.2, 5.5 20.8, 8 21 C11 20.2, 15.5 20, 19.5 20.6 C23.5 20.2, 27.5 21, 29.8 22.5 C31.5 23.8, 31.2 26.8, 28.8 27.8 C24.5 29, 14 29.2, 6.2 28.2 C4.2 27.8, 3.5 26.4, 3.5 24.5 Z"
        fill="#FFFFFF"
        stroke="#E2E8F0"
        strokeWidth="0.9"
      />
    </svg>
  );
}
