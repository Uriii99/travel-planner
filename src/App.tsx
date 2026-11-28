import { LoaderCircle } from 'lucide-react';
import { NotFound } from './components/NotFound';
import { TripPage } from './features/itinerary/TripPage';
import { TripsPage } from './features/trips/TripsPage';
import { matchRoute, usePathname } from './lib/router';
import { useTrips } from './store/trips';

export default function App() {
  const route = matchRoute(usePathname());
  const hydrated = useTrips((s) => s.hydrated);

  if (!hydrated) {
    return (
      <p className="flex items-center justify-center gap-2 py-24 text-slate-500">
        <LoaderCircle size={18} className="animate-spin" /> Đang tải dữ liệu…
      </p>
    );
  }
  if (route.name === 'trips') return <TripsPage />;
  if (route.name === 'trip') return <TripPage key={route.id} id={route.id} />;
  return <NotFound message="Không tìm thấy trang này." />;
}
