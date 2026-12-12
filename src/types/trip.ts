export type Trip = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  budget?: number;
  days: Day[];
  bookings: Booking[];
  expenses: Expense[];
  checklist: ChecklistItem[];
  version: number;
  updatedAt: string;
};

export type Day = { id: string; date: string; title?: string; activities: Activity[] };

export type ActivityCategory = 'sight' | 'food' | 'move' | 'stay' | 'shopping' | 'other';
export type ActivityStatus = 'planned' | 'done' | 'skipped';

export type Activity = {
  id: string;
  title: string;
  startTime?: string;
  endTime?: string;
  place?: Place;
  category: ActivityCategory;
  plannedCost?: number;
  status: ActivityStatus;
  note?: string;
  journal?: string;
  link?: string;
};

export type Place = {
  name: string;
  lat: number;
  lng: number;
  address?: string;
  mapsUrl?: string;
  /** How the pin was set (PR #96 review): 'click' = a click on the pick map (a plain click,
   *  so a move looks the address up again; or a link pinned by hand, which keeps its name,
   *  address and link but has no original spot); 'moved' = a searched or linked place whose pin was moved, so
   *  its address or link may no longer match the point. Absent: untouched. */
  pin?: 'click' | 'moved';
};

export type BookingType = 'flight' | 'train' | 'bus' | 'hotel' | 'rental' | 'other';

export type Booking = {
  id: string;
  type: BookingType;
  title: string;
  start: string;
  end?: string;
  code?: string;
  place?: Place;
  cost?: number;
  /** How the booking is planned to be paid (#79). Not set: the expense takes the last hand-logged method. */
  payment?: PaymentMethod;
  note?: string;
};

export type ExpenseCategory = 'food' | 'transport' | 'stay' | 'ticket' | 'shopping' | 'other';
export type PaymentMethod = 'cash' | 'transfer' | 'card';

export type Expense = {
  id: string;
  date: string;
  amount: number;
  category: ExpenseCategory;
  paymentMethod: PaymentMethod;
  note?: string;
  activityId?: string;
  /** Set when the entry was logged from a booking's one-tap "Ghi chi" action — the link
   *  is what stops the offer from repeating, so the same money never lands twice. */
  bookingId?: string;
  /** Where the entry came from: 'import' = "đã thanh toán" rows of an itinerary import
   *  (GĐ 5). Absent on hand-logged entries and on all data written before UI-3. */
  source?: 'import';
  /** Paid once, used over several days (a 3-night stay, a 3-day rental): the report and
   *  "Hôm nay" spread the amount evenly over this many days from `date`. Absent = one day.
   *  The entry itself stays ONE payment (list, totals, CSV). */
  spreadDays?: number;
  /** A fixed cost — settled ahead (a booking's "Ghi chi", or ticked by hand): left out of
   *  "Phát sinh mỗi ngày". Absent = fixed only while linked to a booking (lib/expenseGroups). */
  fixed?: boolean;
  createdAt: string;
};

export type ChecklistItem = {
  id: string;
  text: string;
  group?: string;
  /** Small note under the item ("loại gấp gọn", "mua size 50+ cho bé") — optional. */
  note?: string;
  checked: boolean;
};
