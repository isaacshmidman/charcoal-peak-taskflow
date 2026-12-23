// @ts-check
/**
 * @file The mark for "now": a sun while the sun is up where the person is,
 * a moon once it has set. Sits on now-lines and beside a schedule; the big
 * one in the scenery is drawn in Scene.jsx.
 */
import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * @param {{ up: boolean, size?: number, className?: string, style?: import("react").CSSProperties }} props
 */
export default function SunMoon({ up, size = 16, className, style }) {
  const cut = useId();
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      data-testid={up ? "now-sun" : "now-moon"}
      className={cn("shrink-0 overflow-visible", className)}
      style={style}
    >
      {up ? (
        <>
          <circle cx="12" cy="12" r="12" fill="#ffc02e" opacity=".28" />
          <circle cx="12" cy="12" r="8" fill="#ffc02e" stroke="#8a4b00" strokeOpacity=".35" />
        </>
      ) : (
        <>
          <mask id={cut}>
            <rect width="24" height="24" fill="#fff" />
            <circle cx="17" cy="8.5" r="7.5" fill="#000" />
          </mask>
          <circle cx="12" cy="12" r="12" fill="#22335a" opacity=".55" />
          <circle cx="12" cy="12" r="9" fill="#fdf3c7" mask={`url(#${cut})`} />
        </>
      )}
    </svg>
  );
}
