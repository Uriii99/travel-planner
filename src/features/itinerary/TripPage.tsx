import { ArrowLeft } from 'lucide-react';
import { NotFound } from '../../components/NotFound';
import { formatDateRange } from '../../lib/dates';
import { linkClick } from '../../lib/router';
import { useTrip } from '../../store/trips';

export function TripPage({ id }: { id: string }) {
  const trip = useTrip(id);
  if (!trip) return <NotFound message="Không tìm thấy chuyến đi này." />;

  return (
    <header className="sticky top-0 z-[1000] border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4">
        <a
          href="/"
          onClick={linkClick('/')}
          className="rounded-lg p-1.5 hover:bg-slate-100"
          title="Danh sách chuyến đi"
        >
          <ArrowLeft size={18} />
        </a>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{trip.name}</div>
          <div className="text-xs text-slate-500">
            {formatDateRange(trip.startDate, trip.endDate)} · {trip.days.length} ngày
          </div>
        </div>
      </div>
    </header>
  );
}
