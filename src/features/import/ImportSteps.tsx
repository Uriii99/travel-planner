export type ImportStepKey = 'source' | 'map' | 'preview';

const STEPS: { key: ImportStepKey; n: string; label: string }[] = [
  { key: 'source', n: '①', label: 'Nguồn' },
  { key: 'map', n: '②', label: 'Cột' },
  { key: 'preview', n: '③', label: 'Xem trước' },
];

/**
 * Step bar of the import dialog (spec §5.6): ① Nguồn ② Cột ③ Xem trước. Steps already
 * passed are buttons (go back); the current one is marked aria-current; later ones are
 * plain text — no jumping ahead without the data. "Cột" only exists for table sources:
 * pasted text / documents go ① → ③, so the numbers stay those of the full flow.
 */
export function ImportSteps({
  current,
  hasColumns,
  onGo,
}: {
  current: ImportStepKey;
  /** false once the source turned out not to be a table (no column step). */
  hasColumns: boolean;
  onGo: (step: ImportStepKey) => void;
}) {
  const steps = STEPS.filter((s) => s.key !== 'map' || hasColumns);
  const at = steps.findIndex((s) => s.key === current);
  return (
    <ol aria-label="Các bước nhập" className="flex flex-wrap items-center gap-1 text-sm">
      {steps.map((s, i) => {
        const text = `${s.n} ${s.label}`;
        return (
          <li key={s.key} className="flex items-center gap-1">
            {i > 0 && (
              <span aria-hidden="true" className="px-0.5 text-slate-300">
                ›
              </span>
            )}
            {i < at ? (
              <button
                type="button"
                onClick={() => onGo(s.key)}
                aria-label={`Quay lại bước ${s.label}`}
                className="min-h-9 rounded-chip px-2 font-medium text-brand-700 underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand-500/40"
              >
                {text}
              </button>
            ) : i === at ? (
              <span
                aria-current="step"
                className="rounded-chip bg-brand-50 px-2 py-1.5 font-semibold text-brand-800"
              >
                {text}
              </span>
            ) : (
              <span className="px-2 py-1.5 text-slate-500">{text}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
