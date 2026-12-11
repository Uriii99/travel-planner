import { Loader2, LocateFixed } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { Z } from '../../lib/z';
import { showToast } from '../../store/toast';
import { locateOnce, showMyPosition, type LocateError } from './myLocation';

const MESSAGE: Record<LocateError, string> = {
  denied:
    'Chưa cho phép xem vị trí. Bật quyền vị trí cho trang này trong cài đặt trình duyệt rồi thử lại.',
  timeout: 'Chưa lấy được vị trí. Giữ nguyên khung bản đồ — thử lại sau ít phút.',
  unavailable: 'Thiết bị không lấy được vị trí.',
};

/** Position found, but the basemap is not loaded, so no dot could be drawn. */
const CENTRED =
  'Đã chuyển bản đồ tới vị trí của bạn. Nền bản đồ chưa tải nên chưa vẽ được chấm vị trí.';

/**
 * "Vị trí của tôi": asks for the position only on a press, shows it on the map, and says why
 * it could not. The button is a real button (keyboard, screen reader) with a 44 px target.
 */
export function MyLocationButton({
  map,
  basemapReady,
}: {
  map: MapLibreMap | null;
  /** The map's 'load' has fired: the dot can be drawn. */
  basemapReady: boolean;
}) {
  const [locating, setLocating] = useState(false);
  // A fix can arrive up to 10 s later, after the day / tab changed and this map was removed:
  // then do nothing — no drawing on a dead map, no toast on an unrelated screen (review phase-9).
  const mounted = useRef(true);
  const ready = useRef(basemapReady);
  useEffect(() => {
    ready.current = basemapReady;
  }, [basemapReady]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return (
    <button
      type="button"
      // Busy is aria-disabled, not disabled: a disabled button drops keyboard focus to
      // <body> mid-press (review phase-9).
      disabled={!map}
      aria-disabled={locating || undefined}
      aria-label={locating ? 'Đang lấy vị trí' : 'Vị trí của tôi'}
      aria-busy={locating || undefined}
      onClick={() => {
        if (!map || locating) return;
        setLocating(true);
        locateOnce()
          .then(
            (p) => {
              if (!mounted.current) return;
              // A drawing problem is not the device's fault: only locate errors map to
              // MESSAGE (review phase-9).
              try {
                if (showMyPosition(map, p, ready.current) === 'centred') showToast(CENTRED);
              } catch {
                showToast(CENTRED);
              }
            },
            (e: LocateError) => {
              if (mounted.current) showToast(MESSAGE[e] ?? MESSAGE.unavailable);
            },
          )
          .finally(() => {
            if (mounted.current) setLocating(false);
          });
      }}
      style={{ zIndex: Z.mapControl }}
      className="absolute right-3 top-3 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-brand-800 shadow-md hover:bg-slate-50 disabled:opacity-60 aria-disabled:opacity-60"
    >
      {locating ? (
        <Loader2 size={20} className="animate-spin" aria-hidden="true" />
      ) : (
        <LocateFixed size={20} aria-hidden="true" />
      )}
    </button>
  );
}
