import { CircleCheck, CircleX, LoaderCircle, Map as MapIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { HealthResponse } from './types/api';

type HealthState = { status: 'loading' } | { status: 'done'; data: HealthResponse };

async function fetchHealth(signal: AbortSignal): Promise<HealthResponse> {
  try {
    const res = await fetch('/api/health', { signal });
    if (!res.headers.get('content-type')?.includes('application/json')) {
      return { ok: false, error: `API trả về lỗi ${res.status}` };
    }
    const data = (await res.json()) as HealthResponse;
    return res.ok || !data.ok ? data : { ok: false, error: `API trả về lỗi ${res.status}` };
  } catch {
    return { ok: false, error: 'Không kết nối được API' };
  }
}

export default function App() {
  const [health, setHealth] = useState<HealthState>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(controller.signal).then((data) => {
      if (!controller.signal.aborted) setHealth({ status: 'done', data });
    });
    return () => controller.abort();
  }, []);

  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white">
          <MapIcon size={22} />
        </span>
        <div>
          <h1 className="text-2xl font-bold">Travel Planner</h1>
          <p className="text-sm text-slate-500">Lên kế hoạch và theo dõi hành trình</p>
        </div>
      </div>

      <section className="mt-8 rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-medium text-slate-500">Trạng thái hệ thống</h2>
        <HealthStatus health={health} />
      </section>
    </main>
  );
}

function HealthStatus({ health }: { health: HealthState }) {
  if (health.status === 'loading') {
    return (
      <p className="mt-2 flex items-center gap-2 text-slate-600">
        <LoaderCircle size={18} className="animate-spin" /> Đang kiểm tra…
      </p>
    );
  }
  const { data } = health;
  if (!data.ok) {
    return (
      <p className="mt-2 flex items-center gap-2 text-red-600">
        <CircleX size={18} /> {data.error}
      </p>
    );
  }
  return (
    <p className="mt-2 flex items-center gap-2 text-emerald-600">
      <CircleCheck size={18} /> API và database hoạt động
    </p>
  );
}
