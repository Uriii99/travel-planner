import { ExternalLink, LoaderCircle, LocateFixed, MapPin, RotateCw, Search, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { SectionBoundary } from '../../components/SectionBoundary';
import { labelCls } from '../../components/Dialog';
import { INPUT_CLS } from '../../components/ui';
import {
  GeoError,
  looksLikeUrl,
  PHOTON_PARTIAL_NOTE,
  PHOTON_SLOW_MSG,
  placeFromMapsLink,
  reversePlace,
  searchPlaces,
} from '../../lib/geo';
import { googleMapsUrl, opensOriginalSpot } from '../../lib/maps';
import { fold } from '../../lib/mapsQuery';
import type { Place } from '../../types/trip';

const PickMap = lazy(() => import('../map/PickMap'));

const DEBOUNCE_MS = 300;

type Props = {
  value: Place | null;
  onChange: (place: Place | null) => void;
  /** Name to use when a link or map click gives coordinates only. */
  fallbackName: string;
  /** A point to centre the pick-map on when nothing is chosen yet. */
  near: { lat: number; lng: number } | null;
  /** Skip the built-in "Địa điểm" label — the surrounding form already renders its own
      (F15: BookingForm showed "Địa điểm (tuỳ chọn)" right above a second "Địa điểm"). */
  hideLabel?: boolean;
};

type Lookup =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'results'; places: Place[]; note?: string; fromLink?: boolean }
  // Issue #59: the link names a place (and address) that could not be located.
  // `slow`: Photon did not answer — "try again", but pinning still works (PR #60 review).
  | { status: 'unlocated'; what: string; name: string; slow?: boolean }
  | { status: 'error'; message: string };

export function PlaceField({ value, onChange, fallbackName, near, hideLabel }: Props) {
  const [query, setQuery] = useState('');
  const [lookup, setLookup] = useState<Lookup>({ status: 'idle' });
  const [picking, setPicking] = useState(false);
  // Issue #4: once a place is chosen the search box is hidden — it read as a stray second
  // empty field. It comes back after ✕ (no place) or "Đổi địa điểm" on the place card.
  const [changing, setChanging] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const showSearch = !value || changing;
  const reverseAbort = useRef<AbortController | null>(null);
  const latest = useRef(value);
  // Issue #2: a link that only names the place (no coordinates, no sure match). The user
  // then chooses among suggestions or searches by that name — and the chosen place keeps
  // the pasted link (mapsUrl), so "Google Maps" opens exactly what was shared.
  // `name` = the place name read from the link: typing on keeps the link only while the
  // text still holds that name ("… Đà Lạt" yes, another place no — review PR #31).
  // `address` = the rest of the link's text (issue #59), kept if the user pins it on the map.
  // `pinned` = this link was already pinned on the map by pickOnMap (not merely the same
  // URL as the current place: a re-pasted link starts afresh — PR #60 review).
  const pendingLink = useRef<{
    url: string;
    name: string;
    address: string;
    pinned?: boolean;
    /** The map was opened by "Ghim … trên bản đồ" for this link. */
    armed?: boolean;
  } | null>(null);
  // Read at the moment a link resolves (after the debounce), so always the newest values.
  const live = useRef({ onChange, fallbackName });
  useEffect(() => {
    latest.current = value;
    live.current = { onChange, fallbackName };
  });

  // "Thử lại" after a slow map service: the same link again (the text did not change, so
  // `query` alone would never re-run the lookup — PR #60 review).
  const [retry, setRetry] = useState(0);

  // Typing searches Photon; pasting a Google Maps link reads its coordinates.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLookup({ status: 'loading' });
      try {
        if (looksLikeUrl(q)) {
          const found = await placeFromMapsLink(q, live.current.fallbackName, controller.signal);
          if ('place' in found) {
            pendingLink.current = null;
            live.current.onChange(found.place);
            setQuery('');
            setLookup({ status: 'idle' });
            setChanging(false); // a pasted link is a choice too (#4)
          } else {
            pendingLink.current = { url: q, name: found.query, address: found.address };
            // Issue #59: say what the link holds (name AND address) and that it was not
            // located for sure — never "only a name" when there is a full address.
            const what = found.address ? `${found.query}, ${found.address}` : found.query;
            if (found.candidates.length > 0) {
              setLookup({
                status: 'results',
                places: found.candidates,
                note: `${found.partial ? `${PHOTON_PARTIAL_NOTE} ` : ''}Chưa chắc vị trí của “${what}” — chọn đúng địa điểm, hoặc ghim trên bản đồ:`,
                fromLink: true,
              });
            } else {
              // Nothing relevant: no unrelated suggestions — pin it on the map, or search.
              setLookup({ status: 'unlocated', what, name: found.query, slow: found.partial });
            }
          }
        } else {
          setLookup({
            status: 'results',
            places: await searchPlaces(q, controller.signal),
            // Still about the link: keep "ghim trên bản đồ" on offer (PR #60 review).
            ...(pendingLink.current
              ? {
                  note: 'Tìm theo tên trong link — chọn đúng địa điểm (vẫn giữ link):',
                  fromLink: true,
                }
              : {}),
          });
        }
      } catch (e) {
        if (controller.signal.aborted) return;
        // Only our own messages are shown; anything else (network, bad JSON…) is generic.
        setLookup({
          status: 'error',
          message: e instanceof GeoError ? e.message : 'Không tìm được, kiểm tra mạng rồi thử lại',
        });
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, retry]);

  useEffect(() => () => reverseAbort.current?.abort(), []);

  const choose = (place: Place) => {
    const link = pendingLink.current?.url;
    pendingLink.current = null;
    onChange(link && !place.mapsUrl ? { ...place, mapsUrl: link } : place);
    setQuery('');
    setLookup({ status: 'idle' });
    setChanging(false);
  };

  const stopChanging = () => {
    pendingLink.current = null;
    setChanging(false);
    setQuery('');
    setLookup({ status: 'idle' });
  };

  // "Đổi địa điểm": the search box appears and gets the keyboard.
  useEffect(() => {
    if (changing) searchRef.current?.focus();
  }, [changing]);

  // From a link that could not be located (issue #59): open the pick-map; the pin keeps
  // the link's name, address and URL (pickOnMap).
  const pinLinkOnMap = () => {
    if (pendingLink.current) pendingLink.current.armed = true;
    setPicking(true);
    setQuery('');
    setLookup({ status: 'idle' });
  };

  const searchLinkName = (name: string) => {
    setQuery(name);
    setLookup({ status: 'loading' });
  };

  // A named place (from search or a link) keeps its name, address and link; only its point
  // moves — by a drag or a click on the map (issue #95). A place that is only an earlier
  // click (`pin: 'click'`, saved with the place) is placed again, so its address follows the
  // new point; a named place is marked `pin: 'moved'` so the card can say what may no longer
  // match (PR #96 review).
  // A place saved before `pin` existed counts as a named place: it cannot be told apart from a
  // searched place that happens to carry the title as its name (PR #96 review).
  const clickOnly = !!value && !value.mapsUrl && value.pin === 'click';
  const moveTo = (lat: number, lng: number) => {
    if (!value) return;
    if (clickOnly) return placeAt(lat, lng);
    reverseAbort.current?.abort();
    // A link pinned by hand stays 'click' (its note below says the link opens Google's spot).
    onChange({ ...value, lat, lng, pin: value.pin === 'click' ? 'click' : 'moved' });
  };
  // Same rule as the card's "Google Maps (vị trí gốc)" (opensOriginalSpot): a link whose pin
  // was set on our map, moved or pinned by hand (PR #96 review).
  const movedNote = !value?.pin
    ? null
    : value.mapsUrl
      ? value.pin === 'moved'
        ? 'Đã dời ghim — link Google Maps vẫn mở vị trí gốc.'
        : 'Đã ghim tay — link Google Maps vẫn mở vị trí gốc.'
      : value.pin === 'moved' && value.address
        ? 'Đã dời ghim — địa chỉ có thể không khớp vị trí mới.'
        : null;

  const pickOnMap = (lat: number, lng: number) => {
    const link = pendingLink.current;
    // Only a map opened by "Ghim … trên bản đồ" pins the link: a plain "Chọn trên bản đồ"
    // click is a place of its own — never the link's name, address and URL (PR #60 review).
    if (link?.armed) {
      // A reverse lookup from an earlier plain click must not replace the link's address.
      reverseAbort.current?.abort();
      // Google's own name and address are better than a reverse lookup of the click; the
      // link stays pending so a second click can still nudge the pin — moving only the
      // point, so a name edited in the card is kept (PR #60 review).
      if (link.pinned && value?.mapsUrl === link.url) {
        onChange({ ...value, lat, lng });
        return;
      }
      onChange({
        name: link.name,
        lat,
        lng,
        ...(link.address ? { address: link.address } : {}),
        mapsUrl: link.url,
        // The link had no location: its point is the user's click (PR #96 review).
        pin: 'click',
      });
      link.pinned = true;
      // Like choose(): no stale search text or results when "Đổi địa điểm" reopens it.
      setQuery('');
      setLookup({ status: 'idle' });
      setChanging(false);
      return;
    }
    if (value && !changing) return moveTo(lat, lng);
    placeAt(lat, lng);
    // A click in "Đổi địa điểm" is a choice, like a search pick: the mode closes, so the new
    // pin can be dragged and the hint fits again (PR #96 review).
    if (changing) {
      setChanging(false);
      setQuery('');
      setLookup({ status: 'idle' });
    }
  };

  // A place of its own at the clicked point. Only a click place keeps its (maybe edited)
  // name; a searched place replaced via "Đổi địa điểm" does not lend its name to the new
  // point (PR #96 review).
  const placeAt = (lat: number, lng: number) => {
    const name = clickOnly ? value.name : fallbackName;
    onChange({ name, lat, lng, pin: 'click' });
    // Best effort: fill in the address of the clicked point.
    reverseAbort.current?.abort();
    const controller = new AbortController();
    reverseAbort.current = controller;
    reversePlace(lat, lng, controller.signal)
      .then((found) => {
        const current = latest.current;
        if (!found || controller.signal.aborted || !current) return;
        if (current.lat !== lat || current.lng !== lng) return;
        onChange({ ...current, address: found.address ?? found.name });
      })
      .catch(() => {});
  };

  const showDropdown = query.trim().length >= 2 && lookup.status !== 'idle';

  return (
    <div>
      {!hideLabel && <div className={labelCls}>Địa điểm</div>}

      {value && (
        <div className="mb-2 flex items-start gap-2 rounded-chip border border-brand-200 bg-brand-50/60 p-2.5">
          <MapPin size={16} className="mt-2 shrink-0 text-brand-700" />
          <div className="min-w-0 flex-1">
            <input
              value={value.name}
              maxLength={200}
              onChange={(e) => onChange({ ...value, name: e.target.value })}
              aria-label="Tên địa điểm"
              className="w-full rounded-chip border border-transparent bg-transparent px-1.5 py-1 text-sm font-medium outline-none hover:border-brand-200 focus:border-brand-400 focus:bg-white"
            />
            <div className="truncate px-1.5 text-xs text-slate-500">
              {value.address ? `${value.address} · ` : ''}
              {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
              {value.mapsUrl ? ' · từ link Google Maps' : ''}
            </div>
            {movedNote && <div className="px-1.5 text-xs text-amber-800">{movedNote}</div>}
            {!changing && (
              <button
                type="button"
                onClick={() => {
                  // A new place now: map clicks no longer pin the old link (PR #60 review).
                  pendingLink.current = null;
                  setChanging(true);
                }}
                className="mt-1 inline-flex min-h-9 items-center rounded-chip px-1.5 text-xs font-medium text-brand-700 hover:bg-white"
              >
                Đổi địa điểm
              </button>
            )}
          </div>
          <a
            href={googleMapsUrl(value)}
            target="_blank"
            rel="noopener"
            className="rounded-chip p-1.5 text-slate-500 hover:bg-white"
            title={`Xem trên Google Maps${opensOriginalSpot(value) ? ' (vị trí gốc)' : ''}`}
          >
            <ExternalLink size={16} />
          </a>
          <button
            type="button"
            onClick={() => {
              onChange(null);
              stopChanging();
            }}
            className="rounded-chip p-1.5 text-slate-500 hover:bg-white hover:text-red-600"
            title="Xóa địa điểm"
            aria-label="Xóa địa điểm"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {showSearch && (
        <div className="relative">
          <Search
            size={16}
            className="pointer-events-none absolute top-2.5 left-3 text-slate-500"
          />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              const pending = pendingLink.current;
              if (pending && !fold(e.target.value).includes(fold(pending.name)))
                pendingLink.current = null; // searching for something else now
              // Old results no longer match: Enter must not pick one before the new search.
              setLookup({ status: e.target.value.trim().length < 2 ? 'idle' : 'loading' });
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault(); // don't submit the activity form
              if (lookup.status === 'results' && lookup.places[0]) choose(lookup.places[0]);
            }}
            placeholder={
              value ? 'Đổi địa điểm: tìm hoặc dán link' : 'Tìm địa điểm hoặc dán link Google Maps'
            }
            aria-label="Tìm địa điểm"
            autoComplete="off"
            className={`${INPUT_CLS} pl-9`}
          />
          {showDropdown && (
            <div className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-chip border border-slate-200 bg-white shadow-lg">
              {lookup.status === 'loading' && (
                <p className="flex items-center gap-2 px-3 py-2 text-sm text-slate-500">
                  <LoaderCircle size={14} className="animate-spin" />
                  {looksLikeUrl(query) ? 'Đang đọc link…' : 'Đang tìm…'}
                </p>
              )}
              {lookup.status === 'error' && (
                <p className="px-3 py-2 text-sm text-red-600">{lookup.message}</p>
              )}
              {lookup.status === 'results' && lookup.note && lookup.places.length > 0 && (
                <p className="bg-amber-50 px-3 py-2 text-xs text-amber-900">{lookup.note}</p>
              )}
              {lookup.status === 'results' && lookup.places.length === 0 && (
                <p className="px-3 py-2 text-sm text-slate-500">
                  Không thấy kết quả. Thử tên khác, dán link Google Maps hoặc chọn trên bản đồ.
                </p>
              )}
              {lookup.status === 'unlocated' && (
                <div className="bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  <p>
                    {lookup.slow
                      ? `${PHOTON_SLOW_MSG}. Hoặc ghim “${lookup.name}” trên bản đồ ngay — giữ tên, địa chỉ và link.`
                      : `Không tìm được vị trí của “${lookup.what}” từ link. Ghim trên bản đồ để giữ tên, địa chỉ và link.`}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={pinLinkOnMap}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-chip px-2 font-medium text-brand-700 hover:bg-white"
                    >
                      <LocateFixed size={14} aria-hidden="true" />
                      Ghim “{lookup.name}” trên bản đồ
                    </button>
                    {lookup.slow && (
                      <button
                        type="button"
                        onClick={() => setRetry((n) => n + 1)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-chip px-2 text-slate-700 hover:bg-white"
                      >
                        <RotateCw size={14} aria-hidden="true" />
                        Thử lại
                      </button>
                    )}
                    {/* A 1-character name cannot be searched (2+ like typing): no button that
                        would only make this panel vanish (PR #60 review). */}
                    {lookup.name.trim().length >= 2 && (
                      <button
                        type="button"
                        onClick={() => searchLinkName(lookup.name)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-chip px-2 text-slate-700 hover:bg-white"
                      >
                        <Search size={14} aria-hidden="true" />
                        Tìm theo tên “{lookup.name}”
                      </button>
                    )}
                  </div>
                </div>
              )}
              {lookup.status === 'results' &&
                lookup.places.map((p) => (
                  <button
                    key={`${p.name}|${p.lat}|${p.lng}`}
                    type="button"
                    onClick={() => choose(p)}
                    className="block w-full border-b border-slate-100 px-3 py-2 text-left last:border-0 hover:bg-brand-50"
                  >
                    <div className="text-sm font-medium">{p.name}</div>
                    {p.address && (
                      <div className="truncate text-xs text-slate-500">{p.address}</div>
                    )}
                  </button>
                ))}
              {lookup.status === 'results' && lookup.fromLink && (
                <button
                  type="button"
                  onClick={pinLinkOnMap}
                  className="flex min-h-11 w-full items-center gap-1.5 px-3 text-left text-sm font-medium text-brand-700 hover:bg-brand-50"
                >
                  <LocateFixed size={14} aria-hidden="true" />
                  Không có ở trên — ghim trên bản đồ
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {changing && value && (
        <button
          type="button"
          onClick={stopChanging}
          className="mt-1 inline-flex min-h-9 items-center rounded-chip px-1.5 text-xs text-slate-500 hover:bg-slate-100"
        >
          Thôi, giữ “{value.name}”
        </button>
      )}

      <button
        type="button"
        onClick={() => {
          // Closing the map opened by "Ghim … trên bản đồ" without pinning: that link is
          // given up — a later map click must not save its name/URL elsewhere (PR #60
          // review). A link already pinned stays, so reopening can still nudge it.
          const link = pendingLink.current;
          if (picking && link?.armed && !link.pinned) pendingLink.current = null;
          setPicking((v) => !v);
        }}
        aria-expanded={picking}
        className="mt-2 inline-flex items-center gap-1.5 rounded-chip px-1.5 py-1 text-sm text-brand-700 hover:bg-brand-50"
      >
        <LocateFixed size={14} />
        {picking ? 'Ẩn bản đồ' : 'Chọn trên bản đồ'}
      </button>
      {picking && (
        <div className="mt-1">
          <SectionBoundary label="bản đồ chọn điểm">
            <Suspense fallback={<div className="h-60 rounded-chip bg-slate-100" />}>
              <PickMap
                value={value}
                near={near}
                onPick={pickOnMap}
                // No drag while "Đổi địa điểm" is open: that pin is the old place, and a new
                // one is chosen by a click or the search (PR #96 review).
                onMove={changing ? undefined : pickOnMap}
              />
            </Suspense>
          </SectionBoundary>
          <p className="mt-1 text-xs text-slate-500">
            {!value
              ? 'Bấm vào bản đồ để đặt điểm.'
              : changing
                ? 'Bấm vào bản đồ để đặt điểm mới.'
                : clickOnly
                  ? 'Kéo ghim hoặc bấm vào bản đồ để chỉnh vị trí — địa chỉ cập nhật theo điểm mới.'
                  : 'Kéo ghim hoặc bấm vào bản đồ để chỉnh vị trí — tên và địa chỉ giữ nguyên.'}
          </p>
        </div>
      )}
    </div>
  );
}
