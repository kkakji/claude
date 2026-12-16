import { db } from "@/lib/db";
import { parseBody } from "@/lib/http";
import { extractText } from "@/lib/tiptap-text";
import { replaceNoteTags, tagNames, tagNamesInclude } from "@/lib/tags";
import { updateNoteSchema } from "@/lib/validation";
import type { Prisma } from "@/generated/prisma/client";

const notFound = () => Response.json({ error: "노트를 찾을 수 없습니다." }, { status: 404 });

export async function GET(_req: Request, ctx: RouteContext<"/api/notes/[id]">) {
  const { id } = await ctx.params;
  const note = await db.note.findUnique({ where: { id }, include: tagNamesInclude });
  if (!note) return notFound();
  return Response.json({ ...note, tags: tagNames(note) });
}

// 자동저장이 호출하는 부분 수정. 보낸 필드만 바꾼다.
export async function PATCH(req: Request, ctx: RouteContext<"/api/notes/[id]">) {
  const { id } = await ctx.params;
  const parsed = await parseBody(req, updateNoteSchema);
  if ("error" in parsed) return parsed.error;
  const { contentJson, trashed, tags, ...rest } = parsed.data;

  const data: Prisma.NoteUncheckedUpdateInput = { ...rest };
  if (contentJson !== undefined) {
    data.contentJson = contentJson as Prisma.InputJsonValue;
    data.contentText = extractText(contentJson);
  }
  if (trashed !== undefined) data.trashedAt = trashed ? new Date() : null;
  if (tags) data.updatedAt = new Date();

  const result = await db.$transaction(async (tx) => {
    const exists = await tx.note.findUnique({ where: { id }, select: { id: true } });
    if (!exists) return null;
    if (tags) await replaceNoteTags(tx, id, tags);
    return tx.note.update({ where: { id }, data, include: tagNamesInclude });
  });
  if (!result) return notFound();
  return Response.json({ id: result.id, updatedAt: result.updatedAt, tags: tagNames(result) });
}

// 영구 삭제 (휴지통 이동은 PATCH { trashed: true })
export async function DELETE(_req: Request, ctx: RouteContext<"/api/notes/[id]">) {
  const { id } = await ctx.params;
  await db.$transaction(async (tx) => {
    await tx.note.deleteMany({ where: { id } });
    await tx.tag.deleteMany({ where: { notes: { none: {} } } });
  });
  return new Response(null, { status: 204 });
}
