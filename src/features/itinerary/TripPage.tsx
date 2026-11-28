import { ArrowLeft, List, Map as MapIcon, Plus } from 'lucide-react';
import { useState } from 'react';
import { NotFound } from '../../components/NotFound';
import { formatDateRange, todayInVietnam } from '../../lib/dates';
import { linkClick } from '../../lib/router';
import {
  addActivity,
  deleteActivity,
  moveActivity,
  setDayTitle,
  sortDayByTime,
  updateActivity,
  type ActivityInput,
} from '../../store/tripOps';
import { useTrip, useTrips } from '../../store/trips';
import type { Activity, Trip } from '../../types/trip';
import { ActivityDialog } from './ActivityDialog';
import { ActivityCard } from './ActivityCard';
import { DayHeader, Segment, type ListView } from './DayHeader';
import { DayTabs } from './DayTabs';

export function TripPage({ id }: { id: string }) {
  const trip = useTrip(id);
  if (!trip) return <NotFound message="Không tìm thấy chuyến đi này." />;
  return (
    <>
      <TripHeader trip={trip} />
      <main className="mx-auto max-w-7xl px-4 py-4 pb-24 lg:pb-8">
        <Itinerary trip={trip} />
      </main>
    </>
  );
}

function TripHeader({ trip }: { trip: Trip }) {
  return (
    <header className="sticky top-0 z-[1000] border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4">
        <a
          href="/"
          onClick={linkClick('/')}
          className="rounded-lg p-1.5 hover:bg-slate-100"
          title="Danh sách chuyến đi"
          aria-label="Danh sách chuyến đi"
        >
          <ArrowLeft size={18} />
        </a>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-semibold">{trip.name}</h1>
          <div className="text-xs text-slate-500">
            {formatDateRange(trip.startDate, trip.endDate)} · {trip.days.length} ngày
          </div>
        </div>
      </div>
    </header>
  );
}

function initialDay(trip: Trip): number {
  const i = trip.days.findIndex((d) => d.date === todayInVietnam());
  return Math.max(i, 0);
}

function Itinerary({ trip }: { trip: Trip }) {
  const updateTrip = useTrips((s) => s.updateTrip);
  const update = (fn: (t: Trip) => Trip) => updateTrip(trip.id, fn);

  const [dayIndexRaw, setDayIndex] = useState(() => initialDay(trip));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<ListView>('cards');
  const [pane, setPane] = useState<'list' | 'map'>('list');
  const [editing, setEditing] = useState<{ activity?: Activity } | null>(null);

  const dayIndex = Math.min(dayIndexRaw, trip.days.length - 1);
  const day = trip.days[dayIndex]!;

  const saveActivity = (input: ActivityInput, toDayId: string) => {
    const current = editing?.activity;
    if (!current) {
      update((t) => addActivity(t, toDayId, input));
      return;
    }
    update((t) => {
      const updated = updateActivity(t, current.id, input);
      return toDayId === day.id ? updated : moveActivity(updated, current.id, toDayId);
    });
    if (toDayId !== day.id) setSelectedId(null);
  };

  const selectDay = (i: number) => {
    setDayIndex(i);
    setSelectedId(null);
  };

  return (
    <>
      <div className="mb-3 grid grid-cols-2 rounded-lg bg-slate-200/70 p-1 lg:hidden">
        <Segment active={pane === 'list'} onClick={() => setPane('list')}>
          <List size={14} />
          Lịch trình
        </Segment>
        <Segment active={pane === 'map'} onClick={() => setPane('map')}>
          <MapIcon size={14} />
          Bản đồ
        </Segment>
      </div>

      <DayTabs days={trip.days} current={dayIndex} today={todayInVietnam()} onSelect={selectDay} />

      <div className="lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-4">
        <section className={pane === 'map' ? 'hidden lg:block' : ''}>
          <DayHeader
            day={day}
            index={dayIndex}
            view={view}
            onViewChange={setView}
            onRename={(title) => update((t) => setDayTitle(t, day.id, title))}
            onSortByTime={() => update((t) => sortDayByTime(t, day.id))}
          />
          <div className="space-y-2">
            {day.activities.map((a, i) => (
              <ActivityCard
                key={a.id}
                activity={a}
                index={i}
                selected={a.id === selectedId}
                onSelect={() => setSelectedId(a.id)}
                onEdit={() => setEditing({ activity: a })}
              />
            ))}
            {day.activities.length === 0 && (
              <p className="py-6 text-center text-sm text-slate-500">
                Chưa có hoạt động nào trong ngày này.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setEditing({})}
            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 py-3 text-sm font-medium text-slate-500 hover:border-blue-400 hover:text-blue-600"
          >
            <Plus size={16} />
            Thêm hoạt động
          </button>
        </section>
        <section className={pane === 'list' ? 'hidden lg:block' : ''}>
          <div className="lg:sticky lg:top-18">
            <div className="h-[calc(100dvh-220px)] rounded-xl border border-slate-200 bg-slate-200 lg:h-[calc(100dvh-110px)]" />
          </div>
        </section>
      </div>

      {editing && (
        <ActivityDialog
          days={trip.days}
          dayId={day.id}
          activity={editing.activity}
          onClose={() => setEditing(null)}
          onSave={saveActivity}
          onDelete={() =>
            editing.activity && update((t) => deleteActivity(t, editing.activity!.id))
          }
        />
      )}
    </>
  );
}
