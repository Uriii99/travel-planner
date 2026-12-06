import { z } from 'zod';

/** Server-side validation for checklist templates (GĐ4) — capped like everything else. */
const item = z.object({
  text: z.string().min(1).max(500),
  group: z.string().max(200).optional(),
  note: z.string().max(500).optional(),
});

export const templateSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().min(1).max(200),
  items: z.array(item).max(200),
});

export type ChecklistTemplate = z.infer<typeof templateSchema>;
