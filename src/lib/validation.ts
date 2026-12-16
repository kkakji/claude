import { z } from "zod";

export const noteKinds = ["NOTE", "TODO", "WEB_CLIP", "MEETING", "PROJECT"] as const;

export const createNoteSchema = z.object({
  title: z.string().max(500).optional(),
  kind: z.enum(noteKinds).optional(),
  notebookId: z.string().nullable().optional(),
  contentJson: z.unknown().optional(),
  sourceUrl: z.url().nullable().optional(),
  /** 태그 이름 목록. 주면 노트의 태그를 이 목록으로 통째로 바꾼다. */
  tags: z.array(z.string().max(100)).max(100).optional(),
});

export const updateNoteSchema = createNoteSchema.extend({
  trashed: z.boolean().optional(),
});

export const createNotebookSchema = z.object({
  name: z.string().min(1).max(200),
  stack: z.string().max(200).nullable().optional(),
});

export const updateNotebookSchema = createNotebookSchema.partial();
