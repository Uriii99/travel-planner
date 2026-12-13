import { useEffect } from 'react';
import { Button } from './components/Button';
import { NotFound } from './components/NotFound';
import { StartSkeleton } from './components/StartSkeleton';
import { cachedUserId, isEphemeralUser } from './lib/userKey';
import { SyncBadge } from './components/SyncBadge';
import { Toaster } from './components/Toaster';
import { VersionStamp } from './components/VersionStamp';
import { LoginPage } from './features/auth/LoginPage';
import { TripPage } from './features/itinerary/TripPage';
import { TripsPage } from './features/trips/TripsPage';
import { matchRoute, usePathname } from './lib/router';
import { useFreshStart } from './lib/useFreshStart';
import { updatedNote } from './lib/updatedNote';
import { APP_VERSION } from './lib/version';
import { useAuth } from './store/auth';
import { startSync } from './store/sync';
import { showToast } from './store/toast';
import { useTrips } from './store/trips';

export default function App() {
  const route = matchRoute(usePathname());
  const hydrated = useTrips((s) => s.hydrated);
  const storageError = useTrips((s) => s.storageError);
  const authStatus = useAuth((s) => s.status);
  const serverError = useAuth((s) => s.serverError);
  const check = useAuth((s) => s.check);
  const openLocal = useAuth((s) => s.openLocal);

  useEffect(() => {
    void check();
  }, [check]);

  // S3: back after a long absence → the page that makes sense now (not one left days ago).
  useFreshStart(hydrated && authStatus === 'authed');

  // Sync starts once both the local data and the session are ready.
  useEffect(() => {
    if (hydrated && authStatus === 'authed') startSync();
  }, [hydrated, authStatus]);

  // "Tải lại" on the update bar just reloads: once the new release is up, confirm it.
  useEffect(() => {
    if (!hydrated || authStatus !== 'authed') return;
    const note = updatedNote(APP_VERSION);
    if (note) showToast(note);
  }, [hydrated, authStatus]);

  if (!hydrated || authStatus === 'unknown') return <StartSkeleton />;
  // A server-side failure is neither "logged out" nor "offline" (review 1.10): say what
  // happened and offer a retry instead of silently dumping the user onto the login form.
  // With an account cached on this device, its local data can be opened right away
  // (T4, spec §3.2: on the road the plan must stay readable).
  if (serverError) {
    // Not on a device signed in without "Ghi nhớ trên máy này" (S2, shared machine).
    const hasLocal = cachedUserId() !== null && !isEphemeralUser();
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-paper px-4 text-center">
        <p className="font-medium text-slate-700">Máy chủ đang gặp sự cố</p>
        <p className="max-w-sm text-sm text-slate-500">
          Dữ liệu trên máy này vẫn an toàn.{' '}
          {hasLocal
            ? 'Mở dữ liệu trên máy để xem và sửa tiếp — sẽ tự gửi khi máy chủ ổn.'
            : 'Thử lại sau ít phút.'}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {hasLocal && (
            <Button className="min-h-11 rounded-xl px-5" onClick={openLocal}>
              Mở dữ liệu trên máy
            </Button>
          )}
          <Button
            variant={hasLocal ? 'secondary' : 'primary'}
            className="min-h-11 rounded-xl px-5"
            onClick={() => {
              useAuth.setState({ serverError: false, status: 'unknown' });
              void check();
            }}
          >
            Thử lại
          </Button>
        </div>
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
      <Toaster atEdge={route.name !== 'trip'} />
      <VersionStamp />
    </>
  );
}
