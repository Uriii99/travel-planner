import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * One pattern for every empty list (spec §6): a soft icon, one sentence, an optional
 * hint and up to two actions. Actions are passed as ready buttons so each screen keeps
 * its own handlers.
 */
export function EmptyState({
  icon: Icon,
  title,
  hint,
  actions,
}: {
  icon: LucideIcon;
  title: string;
  hint?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-card border border-dashed border-slate-300 bg-white/60 px-6 py-10 text-center">
      <Icon size={32} className="text-slate-500" aria-hidden="true" />
      <p className="mt-3 font-medium text-slate-700">{title}</p>
      {hint && <p className="mt-1 max-w-sm text-sm text-slate-500">{hint}</p>}
      {actions && <div className="mt-4 flex flex-wrap justify-center gap-2">{actions}</div>}
    </div>
  );
}
