/**
 * "Sổ Tay Chuyến Đi" brand mark — public/icons/brand-mark.svg, the single source shared with
 * the favicon and the PWA / iPhone home-screen icons (scripts/gen-icons.mjs renders those
 * PNGs from the same file), so the installed app looks exactly like the logo on the web.
 * An <img> (not inline SVG): one file to edit, no raw colours in components, CSP-clean.
 * Decorative: the app name is always written next to it.
 *
 * variant "tile" (default): the full app icon, for light surfaces (header).
 * variant "glyph": the notebook + pencil alone (brand-glyph.svg, derived from the same
 *   file) — for placing on the frosted-glass badge over the login photo.
 */
export function BrandMark({
  variant = 'tile',
  className = '',
}: {
  variant?: 'tile' | 'glyph';
  className?: string;
}) {
  return (
    <img
      src={variant === 'glyph' ? '/icons/brand-glyph.svg' : '/icons/brand-mark.svg'}
      alt=""
      aria-hidden="true"
      draggable={false}
      data-brand-mark=""
      className={className}
    />
  );
}
