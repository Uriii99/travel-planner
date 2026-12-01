import { useState } from 'react';

/**
 * Save guard for forms with TimeInput fields (review PR #26): `track(id)` goes to the
 * field's `onValidityChange`; `blockSave()` focuses the first field still holding an
 * unfinished time and returns true — the save handler then stops. Leaving the field
 * (mousedown on "Lưu") runs its check before the click, so the state is current.
 */
export function useTimeFields() {
  const [bad, setBad] = useState<Readonly<Record<string, boolean>>>({});
  return {
    track: (id: string) => (valid: boolean) =>
      setBad((b) => (!!b[id] === !valid ? b : { ...b, [id]: !valid })),
    blockSave: () => {
      const id = Object.keys(bad).find((k) => bad[k]);
      if (!id) return false;
      document.getElementById(id)?.focus();
      return true;
    },
  };
}
