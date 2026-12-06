import { Check } from 'lucide-react';

export type ImportStepKey = 'source' | 'map' | 'preview';

const STEPS: { key: ImportStepKey; n: number; label: string }[] = [
  { key: 'source', n: 1, label: 'Nguồn' },
  { key: 'map', n: 2, label: 'Cột' },
  { key: 'preview', n: 3, label: 'Xem trước' },
];

/**
 * Step bar of the import dialog (spec §5.6): numbered circles joined by a connector —
 * passed steps are solid-quiet with a ✓ and act as buttons (go back); the current one is
 * the bright-aqua "đang chọn" block used app-wide and marked aria-current; later ones are
 * outlined and inert — no jumping ahead without the data. State never rides on colour
 * alone: ✓ for done, the ring+fill weight for current. "Cột" only exists for table
 * sources: pasted text / documents go ① → ③, so the numbers stay those of the full flow.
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
    <ol aria-label="Các bước nhập" className="flex flex-wrap items-center gap-y-1">
      {steps.map((s, i) => {
        const done = i < at;
        const here = i === at;
        const circle = done
          ? 'bg-brand-200 text-brand-800'
          : here
            ? 'bg-brand-400 font-bold text-brand-900'
            : 'border border-field bg-white text-slate-500';
        const inner = (
          <>
            <span
              aria-hidden="true"
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs ${circle}`}
            >
              {done ? <Check size={15} strokeWidth={2.5} /> : s.n}
            </span>
            {/* The circle is decorative; screen readers get the number and the done state
                as text instead (review PR #55): "Bước 1: Nguồn (xong)". */}
            <span className="sr-only">Bước {s.n}: </span>
            <span
              className={
                done
                  ? 'font-medium text-brand-800'
                  : here
                    ? 'font-semibold text-brand-900'
                    : 'text-slate-500'
              }
            >
              {s.label}
            </span>
            {done && <span className="sr-only"> (xong)</span>}
          </>
        );
        return (
          <li key={s.key} className="flex items-center">
            {i > 0 && (
              <span
                aria-hidden="true"
                className={`mx-2 h-0.5 w-5 rounded-full sm:w-8 ${done || here ? 'bg-brand-200' : 'bg-slate-200'}`}
              />
            )}
            {done ? (
              <button
                type="button"
                onClick={() => onGo(s.key)}
                aria-label={`Quay lại bước ${s.label}`}
                className="flex min-h-9 items-center gap-2 rounded-btn px-1.5 text-sm outline-none hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-700"
              >
                {inner}
              </button>
            ) : (
              <span
                aria-current={here ? 'step' : undefined}
                className="flex items-center gap-2 px-1.5 py-1.5 text-sm"
              >
                {inner}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
