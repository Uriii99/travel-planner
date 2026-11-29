import { LoaderCircle } from 'lucide-react';
import { useEffect } from 'react';
import { NotFound } from './components/NotFound';
import { SyncBadge } from './components/SyncBadge';
import { Toaster } from './components/Toaster';
import { LoginPage } from './features/auth/LoginPage';
import { TripPage } from './features/itinerary/TripPage';
import { TripsPage } from './features/trips/TripsPage';
import { matchRoute, usePathname } from './lib/router';
import { useAuth } from './store/auth';
import { startSync } from './store/sync';
import { useTrips } from './store/trips';

export default function App() {
  const route = matchRoute(usePathname());
  const hydrated = useTrips((s) => s.hydrated);
  const storageError = useTrips((s) => s.storageError);
  const authStatus = useAuth((s) => s.status);
  const serverError = useAuth((s) => s.serverError);
  const check = useAuth((s) => s.check);

  useEffect(() => {
    void check();
  }, [check]);

  // Sync starts once both the local data and the session are ready.
  useEffect(() => {
    if (hydrated && authStatus === 'authed') startSync();
  }, [hydrated, authStatus]);

  if (!hydrated || authStatus === 'unknown') {
    return (
      <p className="flex items-center justify-center gap-2 py-24 text-slate-500">
        <LoaderCircle size={18} className="animate-spin" /> Đang tải dữ liệu…
      </p>
    );
  }
  // A server-side failure is neither "logged out" nor "offline" (review 1.10): say what
  // happened and offer a retry instead of silently dumping the user onto the login form.
  if (serverError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-paper px-4 text-center">
        <p className="font-medium text-slate-700">Máy chủ đang gặp sự cố</p>
        <p className="text-sm text-slate-500">
          Dữ liệu trên máy này vẫn an toàn. Thử lại sau ít phút.
        </p>
        <button
          onClick={() => {
            useAuth.setState({ serverError: false, status: 'unknown' });
            void check();
          }}
          className="rounded-xl bg-brand-600 px-5 py-2.5 font-medium text-white hover:bg-brand-700"
        >
          Thử lại
        </button>
      </div>
    );
  }
  if (authStatus === 'guest') return <LoginPage />;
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
      <SyncBadge />
      <Toaster />
    </>
  );
}
