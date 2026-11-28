import { LoaderCircle } from 'lucide-react';
import { NotFound } from './components/NotFound';
import { TripPage } from './features/itinerary/TripPage';
import { TripsPage } from './features/trips/TripsPage';
import { matchRoute, usePathname } from './lib/router';
import { useTrips } from './store/trips';

export default function App() {
  const route = matchRoute(usePathname());
  const hydrated = useTrips((s) => s.hydrated);
  const storageError = useTrips((s) => s.storageError);

  if (!hydrated) {
    return (
      <p className="flex items-center justify-center gap-2 py-24 text-slate-500">
        <LoaderCircle size={18} className="animate-spin" /> Đang tải dữ liệu…
      </p>
    );
  }
  return (
    <>
      {storageError && (
        <p role="alert" className="bg-red-600 px-4 py-2 text-center text-sm text-white">
          Trình duyệt không cho lưu dữ liệu (IndexedDB). Thay đổi sẽ mất khi tải lại trang — thử tắt
          chế độ ẩn danh hoặc dùng trình duyệt khác.
        </p>
      )}
      {route.name === 'trips' ? (
        <TripsPage />
      ) : route.name === 'trip' ? (
        <TripPage key={route.id} id={route.id} />
      ) : (
        <NotFound message="Không tìm thấy trang này." />
      )}
    </>
  );
}
