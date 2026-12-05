import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ActivityCard } from './ActivityCard';
import type { Activity } from '../../types/trip';

type Props = {
  activity: Activity;
  index: number;
  /** 0-based day index — the order dot takes the day's colour (decision 1b). */
  dayIndex: number;
  /** First / last card of the day: no rail above / below the order dot. */
  first?: boolean;
  last?: boolean;
  selected: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onDelete?: () => void;
  onLogExpense?: () => void;
};

/** Activity card that can be dragged by its grip handle (mouse, touch or keyboard). */
export function SortableActivityCard(props: Props) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: props.activity.id });

  return (
    <ActivityCard
      {...props}
      containerRef={setNodeRef}
      containerProps={{
        // CSSOM style (not an inline style attribute), so it is allowed by our CSP.
        style: { transform: CSS.Translate.toString(transform), transition },
      }}
      handleRef={setActivatorNodeRef}
      handleProps={{ ...attributes, ...listeners }}
      dragging={isDragging}
    />
  );
}
