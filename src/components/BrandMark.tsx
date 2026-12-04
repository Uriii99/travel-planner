/**
 * "Sổ Tay Kế Hoạch" brand mark — public/icons/brand-mark.svg, the single source shared with
 * the favicon and the PWA / iPhone home-screen icons (scripts/gen-icons.mjs renders those
 * PNGs from the same file), so the installed app looks exactly like the logo on the web.
 * An <img> (not inline SVG): one file to edit, no raw colours in components, CSP-clean.
 * Decorative: the app name is always written next to it.
 */
export function BrandMark({ className = '' }: { className?: string }) {
  return (
    <img
      src="/icons/brand-mark.svg"
      alt=""
      aria-hidden="true"
      draggable={false}
      data-brand-mark=""
      className={className}
    />
  );
}
