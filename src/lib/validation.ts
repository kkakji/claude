import { z } from "zod";

export const noteKinds = ["NOTE", "TODO", "WEB_CLIP", "MEETING", "PROJECT"] as const;

export const createNoteSchema = z.object({
  title: z.string().max(500).optional(),
  kind: z.enum(noteKinds).optional(),
  notebookId: z.string().nullable().optional(),
  contentJson: z.unknown().optional(),
  sourceUrl: z.url().nullable().optional(),
});

export const updateNoteSchema = createNoteSchema.extend({
  trashed: z.boolean().optional(),
});

export const createNotebookSchema = z.object({
  name: z.string().min(1).max(200),
  stack: z.string().max(200).nullable().optional(),
});
