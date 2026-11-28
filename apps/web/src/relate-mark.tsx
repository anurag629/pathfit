// P08.T12 (D-062): the Relate logomark, drawn inline from the two paths of
// docs/media/brand/relate-logomark.svg in that file's own two colors: navy on the light theme,
// white on the dark one. The file picks its color from the system setting, which the app's theme
// toggle can't reach, so the app draws the same paths and lets the theme pick. Nothing else may
// touch the mark: no filter, transform, opacity or other fill (brand.test.ts and brand.spec.ts).
export const RELATE_PATHS = [
  "M150.094 0C228.424 0 291.934 63.6447 291.934 142.142V229.849C291.934 234.903 287.837 239 282.783 239H198.854C193.8 239 189.703 234.903 189.703 229.849V142.142C189.703 120.259 171.93 102.449 150.094 102.449V0Z",
  "M141.84 0C63.5093 0 0 63.6447 0 142.142L0 229.849C0 234.903 4.09702 239 9.15095 239H93.0801C98.134 239 102.231 234.903 102.231 229.849V142.142C102.231 120.259 120.003 102.449 141.84 102.449V0Z",
] as const;

/** The mark at a size that keeps its 292 by 239 proportions. It sits beside the word "Relate". */
export function RelateMark({ height }: { height: number }) {
  const width = Math.round((height * 292) / 239);
  return (
    <svg
      className="relate-mark"
      width={width}
      height={height}
      viewBox="0 0 292 239"
      aria-hidden="true"
      focusable="false"
    >
      {RELATE_PATHS.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** The mascot, Archie, unmodified. The file in public/brand is the one in docs/media/brand. */
export const ARCHIE_SRC = "/brand/relate-archie-laptop.webp";
