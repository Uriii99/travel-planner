/**
 * "Sổ Tay Kế Hoạch" brand mark: a ring-bound notebook with a tick (a plan done) and an
 * amber bookmark ribbon, on the brand-teal rounded tile. Inline SVG coloured by token
 * classes (no style attribute — CSP). The PWA icons are drawn from the SAME geometry
 * (scripts/gen-icons.mjs, 48-unit grid) — change both together.
 */
export function BrandMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" className={className}>
      <rect width="48" height="48" rx="11" className="fill-brand-600" />
      {/* notebook */}
      <rect x="14" y="10" width="21" height="28" rx="3" className="fill-white" />
      {/* binding rings, straddling the left edge */}
      {[14.8, 20.8, 26.8, 32.8].map((y) => (
        <rect key={y} x="11" y={y} width="6" height="2.4" rx="1.2" className="fill-brand-200" />
      ))}
      {/* bookmark ribbon */}
      <path d="M28 10h4.5v8.5l-2.25-1.8-2.25 1.8z" className="fill-amber-400" />
      {/* tick */}
      <path
        d="M19.5 24.5l3.5 3.5 6.5-7"
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-brand-600"
      />
    </svg>
  );
}
