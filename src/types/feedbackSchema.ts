import { z } from 'zod';

/** Issue #99: one in-app report ("Góp ý / Báo lỗi"), checked the same way on both sides. */
export const FEEDBACK_MAX_CHARS = 2000;
export const FEEDBACK_MAX_ERRORS = 20;
/** Reports per user per window — enforced by the worker, quoted by the dialog's 429 text. */
export const FEEDBACK_LIMIT = 5;
export const FEEDBACK_WINDOW_MS = 60 * 60 * 1000;

/** What "Kèm thông tin kỹ thuật" sends — every field bounded, no trip content. */
export const feedbackTechSchema = z.object({
  browser: z.string().max(300),
  screen: z.string().max(40),
  installed: z.boolean(),
  /** Current path with trip ids masked ("/trip/…"). */
  route: z.string().max(200),
  online: z.boolean(),
  /** Sync status as the user reads it ("Đã lưu", "Offline — …"). */
  sync: z.string().max(60),
  errors: z.array(z.string().max(300)).max(FEEDBACK_MAX_ERRORS),
  // Optional: a tab still running the previous build sends reports without these.
  /** Commit the build came from ("local" outside git). */
  build: z.string().max(20).optional(),
  /** Real display size and pixel ratio, e.g. "1920×1080 · 1.25×" (not the window). */
  display: z.string().max(60).optional(),
  /** A newer build is installed and waiting for this tab to reload. */
  pendingUpdate: z.boolean().optional(),
});

export const feedbackSchema = z
  .object({
    type: z.enum(['bug', 'idea']),
    description: z.string().max(FEEDBACK_MAX_CHARS),
    /** App release, sent even without the technical details. */
    version: z.string().max(20),
    /** Sent from the full-app error screen: the error that was just shown. */
    crash: z.string().max(500).optional(),
    tech: feedbackTechSchema.optional(),
  })
  // From the error screen the description may be empty: the crash already says what broke.
  .refine((f) => f.description.trim() !== '' || (f.crash ?? '').trim() !== '', {
    path: ['description'],
  });

export type FeedbackTech = z.infer<typeof feedbackTechSchema>;
export type Feedback = z.infer<typeof feedbackSchema>;
