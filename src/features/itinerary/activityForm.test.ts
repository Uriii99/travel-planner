import { describe, expect, it } from 'vitest';
import type { Activity } from '../../types/trip';
import { fromFormValues, toFormValues, type ActivityFormValues } from './activityForm';

const blank = (patch: Partial<ActivityFormValues> = {}): ActivityFormValues => ({
  ...toFormValues(undefined, 'd1'),
  ...patch,
});

describe('toFormValues', () => {
  it('starts a new activity empty on the given day', () => {
    expect(blank()).toMatchObject({
      title: '',
      category: 'sight',
      cost: '',
      dayId: 'd1',
      place: null,
    });
  });

  it('fills from an existing activity', () => {
    const a: Activity = {
      id: 'a1',
      title: 'Chợ đêm',
      startTime: '19:00',
      category: 'food',
      plannedCost: 150000,
      status: 'planned',
      place: { name: 'Chợ Đà Lạt', lat: 11.94, lng: 108.43 },
    };
    expect(toFormValues(a, 'd2')).toMatchObject({
      title: 'Chợ đêm',
      startTime: '19:00',
      endTime: '',
      cost: '150000',
      dayId: 'd2',
      place: a.place,
    });
  });
});

describe('fromFormValues', () => {
  it('parses Vietnamese money shorthand and trims text', () => {
    const r = fromFormValues(blank({ title: '  Cà phê  ', cost: '50k', note: ' view đồi ' }));
    expect(r).toEqual({
      ok: true,
      input: {
        title: 'Cà phê',
        startTime: undefined,
        endTime: undefined,
        category: 'sight',
        plannedCost: 50000,
        note: 'view đồi',
        link: undefined,
        place: undefined,
      },
    });
  });

  it('returns explicit undefined for cleared fields so a patch removes them', () => {
    const r = fromFormValues(blank({ title: 'x' }));
    expect(r.ok && Object.keys(r.input)).toEqual(
      expect.arrayContaining(['startTime', 'endTime', 'plannedCost', 'note', 'link', 'place']),
    );
  });

  it('requires a title', () => {
    expect(fromFormValues(blank({ title: '  ' }))).toMatchObject({
      ok: false,
      errors: { title: expect.any(String) },
    });
  });

  it('rejects unreadable money and an end time before the start time', () => {
    const r = fromFormValues(
      blank({ title: 'x', cost: 'abc', startTime: '10:00', endTime: '09:00' }),
    );
    expect(r).toMatchObject({
      ok: false,
      errors: { cost: expect.any(String), time: expect.any(String) },
    });
  });

  it('names an unnamed place after the activity', () => {
    const place = { name: '  ', lat: 11.9, lng: 108.4 };
    const r = fromFormValues(blank({ title: 'Cà phê', place }));
    expect(r.ok && r.input.place).toEqual({ name: 'Cà phê', lat: 11.9, lng: 108.4 });
  });

  it('rejects an end time equal to the start time', () => {
    expect(
      fromFormValues(blank({ title: 'x', startTime: '09:00', endTime: '09:00' })),
    ).toMatchObject({ ok: false, errors: { time: expect.any(String) } });
  });

  it('accepts a zero cost', () => {
    const r = fromFormValues(blank({ title: 'x', cost: '0' }));
    expect(r.ok && r.input.plannedCost).toBe(0);
  });

  it('normalises web links and rejects other schemes', () => {
    const ok = fromFormValues(blank({ title: 'x', link: 'booking.com/h' }));
    expect(ok.ok && ok.input.link).toBe('https://booking.com/h');
    expect(fromFormValues(blank({ title: 'x', link: 'javascript:alert(1)' }))).toMatchObject({
      ok: false,
      errors: { link: expect.any(String) },
    });
  });
});
