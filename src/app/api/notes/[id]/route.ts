import { db } from "@/lib/db";
import { parseBody } from "@/lib/http";
import { extractText } from "@/lib/tiptap-text";
import { updateNoteSchema } from "@/lib/validation";
import type { Prisma } from "@/generated/prisma/client";

export async function GET(_req: Request, ctx: RouteContext<"/api/notes/[id]">) {
  const { id } = await ctx.params;
  const note = await db.note.findUnique({ where: { id } });
  if (!note) return Response.json({ error: "노트를 찾을 수 없습니다." }, { status: 404 });
  return Response.json(note);
}

// 자동저장이 호출하는 부분 수정
export async function PATCH(req: Request, ctx: RouteContext<"/api/notes/[id]">) {
  const { id } = await ctx.params;
  const parsed = await parseBody(req, updateNoteSchema);
  if ("error" in parsed) return parsed.error;
  const { contentJson, trashed, ...rest } = parsed.data;

  const data: Prisma.NoteUncheckedUpdateInput = { ...rest };
  if (contentJson !== undefined) {
    data.contentJson = contentJson as Prisma.InputJsonValue;
    data.contentText = extractText(contentJson);
  }
  if (trashed !== undefined) data.trashedAt = trashed ? new Date() : null;

  const exists = await db.note.findUnique({ where: { id }, select: { id: true } });
  if (!exists) return Response.json({ error: "노트를 찾을 수 없습니다." }, { status: 404 });

  const note = await db.note.update({ where: { id }, data });
  return Response.json({ id: note.id, updatedAt: note.updatedAt });
}

// 영구 삭제 (휴지통 이동은 PATCH { trashed: true })
export async function DELETE(_req: Request, ctx: RouteContext<"/api/notes/[id]">) {
  const { id } = await ctx.params;
  await db.note.deleteMany({ where: { id } });
  return new Response(null, { status: 204 });
}
