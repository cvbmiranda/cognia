import { cn } from "cn";

interface CogniaLogoProps {
  variant?: "horizontal" | "symbol";
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SYMBOL_SIZES: Record<"sm" | "md" | "lg", string> = {
  sm: "size-7",
  md: "size-8",
  lg: "size-10",
};

const WORDMARK_SIZES: Record<"sm" | "md" | "lg", string> = {
  sm: "text-base",
  md: "text-lg",
  lg: "text-xl",
};

const SUBTITLE_SIZES: Record<"sm" | "md" | "lg", string> = {
  sm: "text-[9px]",
  md: "text-[10px]",
  lg: "text-[10px]",
};

export function CogniaLogo({
  variant = "horizontal",
  size = "md",
  className,
}: CogniaLogoProps) {
  const symbol = (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn(
        "shrink-0 text-[var(--primary)]",
        SYMBOL_SIZES[size]
      )}
    >
      {/* Folha/documento clínico com cantos arredondados */}
      <rect
        x="4.5"
        y="3.5"
        width="23"
        height="25"
        rx="5"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      {/* Duas linhas sutis superiores */}
      <line
        x1="9.5"
        y1="10.5"
        x2="22.5"
        y2="10.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeOpacity="0.8"
      />
      <line
        x1="9.5"
        y1="15.5"
        x2="20.5"
        y2="15.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeOpacity="0.65"
      />
      {/* Terceira linha mais curta */}
      <line
        x1="9.5"
        y1="20.5"
        x2="15.5"
        y2="20.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeOpacity="0.55"
      />
      {/* Nó circular terracota no canto inferior direito */}
      <circle cx="21.5" cy="21.5" r="3" fill="var(--logo-accent)" />
    </svg>
  );

  if (variant === "symbol") {
    return (
      <span className={cn("inline-flex items-center", className)}>
        {symbol}
      </span>
    );
  }

  return (
    <div className={cn("inline-flex items-center gap-2.5", className)}>
      {symbol}
      <div className="leading-none">
        <p
          className={cn(
            "font-display font-semibold tracking-tight text-[var(--text-1)]",
            WORDMARK_SIZES[size]
          )}
        >
          CognIA
        </p>
        <p
          className={cn(
            "mt-0.5 font-medium tracking-[0.14em] text-[var(--text-3)] uppercase",
            SUBTITLE_SIZES[size]
          )}
        >
          Prontuário Clínico
        </p>
      </div>
    </div>
  );
}
