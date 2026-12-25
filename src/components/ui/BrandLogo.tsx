import React from "react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  variant?: "full" | "compact" | "mark";
  title?: string;
  subtitle?: string;
  className?: string;
  size?: "sm" | "md" | "lg";
}

function LightningS({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 78"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M44 3L10 43H30L21 75L55 33H35L44 3Z"
        fill="#FACC15"
        stroke="#FEF08A"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M40 11L17 39H30L37 29L40 11Z"
        fill="#FEF08A"
        fillOpacity="0.4"
      />
    </svg>
  );
}

export function BrandLogo({
  variant = "compact",
  title = "SARAPAN KILAT",
  subtitle,
  className,
  size = "md",
}: BrandLogoProps) {
  if (variant === "mark") {
    const dim =
      size === "lg" ? "w-16 h-16 rounded-2xl" : size === "sm" ? "w-8 h-8 rounded-lg" : "w-12 h-12 rounded-xl";
    const bolt = size === "lg" ? "w-9 h-10" : size === "sm" ? "w-4 h-5" : "w-6 h-7";
    return (
      <div
        className={cn(
          dim,
          "bg-[#0B1F3A] border border-white/15 flex items-center justify-center shadow-sm relative overflow-hidden shrink-0",
          className
        )}
      >
        <LightningS className={cn(bolt, "relative z-10 -mt-0.5")} />
        <span className="absolute bottom-1 left-2 right-2 h-[3px] rounded-full bg-brand-red" />
      </div>
    );
  }

  if (variant === "full") {
    return (
      <div
        className={cn(
          "inline-flex flex-col items-center rounded-2xl bg-[#0B1F3A] border border-white/15 px-7 py-5 shadow-lg relative overflow-hidden",
          className
        )}
      >
        {/* Line 1: [⚡ yellow S]ARAPAN */}
        <div className="flex items-center justify-center leading-none select-none">
          <LightningS className="w-8 h-10 sm:w-9 sm:h-11 -mr-1 -rotate-6 drop-shadow-[0_2px_8px_rgba(250,204,21,0.35)]" />
          <span className="text-[28px] sm:text-[32px] font-extrabold tracking-[0.04em] text-white uppercase">
            ARAPAN
          </span>
        </div>
        {/* Line 2: KILAT */}
        <span className="text-[26px] sm:text-[30px] font-extrabold tracking-[0.18em] text-white uppercase leading-none mt-0.5 pl-[0.18em]">
          KILAT
        </span>
        {/* Location caption */}
        <div className="flex items-center gap-2 mt-3 w-full">
          <span className="h-[2px] flex-1 bg-brand-red/80 rounded-full" />
          <span className="text-[10px] font-bold tracking-[0.26em] text-brand-yellow uppercase">
            Pekanbaru
          </span>
          <span className="h-[2px] flex-1 bg-brand-red/80 rounded-full" />
        </div>
      </div>
    );
  }

  return (
    <div className={cn("flex items-center gap-2.5 min-w-0", className)}>
      <div
        className={cn(
          size === "sm" ? "w-8 h-8 rounded-lg" : "w-9 h-9 rounded-xl",
          "bg-[#0B1F3A] border border-white/15 flex items-center justify-center relative overflow-hidden shrink-0 shadow-sm"
        )}
      >
        <LightningS className={size === "sm" ? "w-4 h-5 -mt-0.5" : "w-5 h-6 -mt-0.5"} />
        <span className="absolute bottom-[3px] left-1.5 right-1.5 h-[2px] rounded-full bg-brand-red" />
      </div>
      <div className="min-w-0">
        <p className="text-sm font-extrabold leading-tight tracking-wide text-white truncate">
          {title}
        </p>
        {subtitle && (
          <p className="text-[11px] text-slate-300 leading-tight truncate">{subtitle}</p>
        )}
      </div>
    </div>
  );
}
