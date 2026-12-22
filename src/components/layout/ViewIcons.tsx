import type { SVGProps } from "react";

/** Day, Week and Month glyphs for the To do view menu, drawn like the calendar app's view icons. */
const glyph = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

export function DayIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...glyph} aria-hidden {...props}>
      <path d="M4 3.5h16M4 20.5h16" />
      <rect x="4" y="7" width="16" height="10" rx="2" />
    </svg>
  );
}

export function WeekIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...glyph} aria-hidden {...props}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M7.5 5v14M12 5v14M16.5 5v14" />
    </svg>
  );
}

export function MonthIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...glyph} aria-hidden {...props}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M9 5v14M15 5v14M3 10.67h18M3 14.33h18" />
    </svg>
  );
}
