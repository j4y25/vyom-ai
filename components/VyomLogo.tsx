"use client";
import { useId } from "react";

export type VyomLogoVariant = "silver" | "white" | "black" | "mono";

export function VyomLogo({
  size = 26,
  variant = "silver",
  withWordmark = false,
  withTagline = false,
  className = "",
}: {
  size?: number;
  variant?: VyomLogoVariant;
  withWordmark?: boolean;
  withTagline?: boolean;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const gradId = `vyom-chrome-${uid}`;
  const orbitId = `vyom-orbit-${uid}`;

  const bladeFill =
    variant === "silver"
      ? `url(#${gradId})`
      : variant === "white"
      ? "#F5F5F7"
      : variant === "black"
      ? "#08090B"
      : "currentColor";

  const apexFill =
    variant === "silver" || variant === "white"
      ? "#F5F5F7"
      : variant === "black"
      ? "#08090B"
      : "currentColor";

  const arcStroke =
    variant === "silver"
      ? `url(#${orbitId})`
      : variant === "white"
      ? "rgba(245,245,247,0.45)"
      : variant === "black"
      ? "rgba(8,9,11,0.4)"
      : "currentColor";

  return (
    <span
      className={`vyom-logo-lockup ${className}`}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: Math.max(8, Math.round(size * 0.36)),
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="vyom-logo-mark"
      >
        {variant === "silver" && (
          <defs>
            <linearGradient id={gradId} x1="10" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F5F5F7" />
              <stop offset="45%" stopColor="#C4C8D0" />
              <stop offset="78%" stopColor="#6B7280" />
              <stop offset="100%" stopColor="#E5E7EB" />
            </linearGradient>
            <linearGradient id={orbitId} x1="6" y1="30" x2="58" y2="38" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#8B909A" stopOpacity="0.15" />
              <stop offset="50%" stopColor="#F5F5F7" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#8B909A" stopOpacity="0.15" />
            </linearGradient>
          </defs>
        )}
        <path
          d="M9 36.5C18.5 29.5 45.5 29.5 55 36.5"
          stroke={arcStroke}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path d="M12.5 16L32 52L51.5 16H43.2L32 37.2L20.8 16H12.5Z" fill={bladeFill} />
        <path d="M32 9L36.5 17.5L32 23.5L27.5 17.5L32 9Z" fill={apexFill} />
        <path
          d="M14 40.5C24.5 46.5 39.5 46.5 50 40.5"
          stroke={arcStroke}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
      {withWordmark && (
        <span style={{ display: "inline-flex", flexDirection: "column", lineHeight: 1.05 }}>
          <span
            className="vyom-wordmark-text"
            style={{
              fontFamily: "var(--font-display)",
              fontWeight: 600,
              letterSpacing: "0.24em",
              fontSize: Math.max(12, Math.round(size * 0.52)),
              color:
                variant === "black"
                  ? "#08090B"
                  : variant === "mono"
                  ? "currentColor"
                  : "#F5F5F7",
            }}
          >
            VYOM
          </span>
          {withTagline && (
            <span
              style={{
                fontSize: 9.5,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: "#8B909A",
                marginTop: 2,
              }}
            >
              Intelligence without limits
            </span>
          )}
        </span>
      )}
    </span>
  );
}
