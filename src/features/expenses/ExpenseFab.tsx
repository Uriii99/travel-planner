import { useState } from 'react';
import { FAB_FREE_CLS } from '../../components/ui';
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
        className={FAB_FREE_CLS}
        aria-label="Ghi chi tiêu"
      >
        <span className="text-xl leading-none">+</span>
        Chi tiêu
      </button>
      {prefill && <ExpenseForm trip={trip} prefill={prefill} onClose={() => setPrefill(null)} />}
    </>
  );
}
