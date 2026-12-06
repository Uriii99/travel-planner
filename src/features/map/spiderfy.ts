/**
 * Spiderfy: fan co-located markers out into a small circle so every stop stays visible
 * and clickable. Two activities at the exact same coordinates (check-in + check-out at one
 * hotel, boat + swim at one beach) would otherwise stack on the same pixel, the later one
 * hiding the earlier at EVERY zoom level — the offset is in screen pixels because the
 * overlap is zoom-independent. Single stops keep offset [0, 0], i.e. zero visual change.
 *
 * Layout: members are evenly distributed on a circle starting at the top; the radius grows
 * with the headcount so neighbour discs (28 px) always keep a few px of air between them.
 * `centres` are the exact coordinates of the fanned groups — TripMap drops a small
 * non-interactive dot at each, anchoring the true geographic position the ring surrounds.
 */
export function spiderfy<P extends { lat: number; lng: number }>(
  points: { id: string; place: P }[],
): { offsets: globalThis.Map<string, [number, number]>; centres: P[] } {
  const byCoord = new globalThis.Map<string, { ids: string[]; place: P }>();
  for (const p of points) {
    const key = `${p.place.lat},${p.place.lng}`;
    const group = byCoord.get(key);
    if (group) group.ids.push(p.id);
    else byCoord.set(key, { ids: [p.id], place: p.place });
  }
  const offsets = new globalThis.Map<string, [number, number]>();
  const centres: P[] = [];
  for (const { ids, place } of byCoord.values()) {
    if (ids.length === 1) {
      offsets.set(ids[0]!, [0, 0]);
      continue;
    }
    centres.push(place);
    const k = ids.length;
    // Chord between neighbours = 2R·sin(π/k); keep it ≥ 32 px (28 px disc + 4 px air).
    const r = Math.max(22, 16 / Math.sin(Math.PI / k));
    ids.forEach((id, j) => {
      const angle = -Math.PI / 2 + (j * 2 * Math.PI) / k;
      // `|| 0` normalises -0 (a tiny negative cosine rounding up): symmetric pairs must
      // compare equal in tests and diff equal in the DOM.
      offsets.set(id, [Math.round(r * Math.cos(angle)) || 0, Math.round(r * Math.sin(angle)) || 0]);
    });
  }
  return { offsets, centres };
}
