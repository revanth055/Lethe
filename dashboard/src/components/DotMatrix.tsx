import type { ReactElement } from "react";

// LED-style numerals drawn as a 5x7 dot grid. Only lit dots are rendered.
const GLYPHS: Record<string, string[]> = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "/": ["00001", "00001", "00010", "00100", "01000", "10000", "10000"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"]
};

interface DotMatrixProps {
  value: number | string;
  /** Left-pad numbers with zeros to this many digits. */
  pad?: number;
  /** Dot diameter in px. */
  dot?: number;
  /** Space between dots in px. */
  gap?: number;
  label?: string;
  className?: string;
}

export function DotMatrix({ value, pad = 2, dot = 5, gap = 3, label, className }: DotMatrixProps) {
  const text = typeof value === "number" ? String(value).padStart(pad, "0") : value;
  const cell = dot + gap;
  const charWidth = 5 * cell;
  const width = text.length * (charWidth + cell) - cell - gap;
  const height = 7 * cell - gap;

  const dots: ReactElement[] = [];
  [...text].forEach((ch, ci) => {
    const glyph = GLYPHS[ch] ?? GLYPHS[" "];
    glyph.forEach((row, r) => {
      [...row].forEach((bit, c) => {
        if (bit !== "1") return;
        dots.push(
          <circle
            key={`${ci}-${r}-${c}`}
            cx={ci * (charWidth + cell) + c * cell + dot / 2}
            cy={r * cell + dot / 2}
            r={dot / 2}
            style={{ animationDelay: `${(ci * 5 + c) * 16}ms` }}
          />
        );
      });
    });
  });

  return (
    <svg
      className={`dot-matrix ${className ?? ""}`}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label ?? text}
    >
      {/* Keyed by value so the dots re-light when the number changes */}
      <g key={text}>{dots}</g>
    </svg>
  );
}
