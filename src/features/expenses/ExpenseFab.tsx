import { useState } from 'react';
import { Z } from '../../lib/z';
import { useSync } from '../../store/sync';
import type { Trip } from '../../types/trip';
import { ExpenseForm, type ExpensePrefill } from './ExpenseForm';

/**
 * Floating "+ Chi tiêu" button + its form, shared by the trip page and the trips list
 * (review 1.7: the FAB belongs on EVERY screen, not just inside a trip). Hidden while a
 * sync conflict banner is up — otherwise it sits exactly on top of the resolution
 * buttons on a phone (review 1.2).
 */
export function ExpenseFab({ trip }: { trip: Trip }) {
  const [prefill, setPrefill] = useState<ExpensePrefill | null>(null);
  const hasConflicts = useSync((st) => Object.keys(st.conflicts).length > 0);
  return (
    <>
      <button
        onClick={() => setPrefill({})}
        style={{ zIndex: Z.fab, display: hasConflicts ? 'none' : undefined }}
        className="fixed bottom-16 right-3 flex h-14 items-center gap-1.5 rounded-full bg-rose-600 px-5 font-semibold text-white shadow-lg active:bg-rose-700"
        aria-label="Ghi chi tiêu"
      >
        <span className="text-xl leading-none">+</span>
        Chi tiêu
      </button>
      {prefill && <ExpenseForm trip={trip} prefill={prefill} onClose={() => setPrefill(null)} />}
    </>
  );
}
