import { db } from "@/lib/db";
import { parseBody } from "@/lib/http";
import { updateNotebookSchema } from "@/lib/validation";

// 노트북 이름·스택 바꾸기
export async function PATCH(req: Request, ctx: RouteContext<"/api/notebooks/[id]">) {
  const { id } = await ctx.params;
  const parsed = await parseBody(req, updateNotebookSchema);
  if ("error" in parsed) return parsed.error;
  const { count } = await db.notebook.updateMany({ where: { id }, data: parsed.data });
  if (!count) return Response.json({ error: "노트북을 찾을 수 없습니다." }, { status: 404 });
  return Response.json(await db.notebook.findUnique({ where: { id } }));
}

// 노트북 삭제. 안의 노트는 지우지 않고 휴지통으로 보낸다. [추측] 실수로 노트를 잃지 않도록 정한 동작
export async function DELETE(_req: Request, ctx: RouteContext<"/api/notebooks/[id]">) {
  const { id } = await ctx.params;
  await db.$transaction([
    db.note.updateMany({ where: { notebookId: id, trashedAt: null }, data: { trashedAt: new Date() } }),
    db.notebook.deleteMany({ where: { id } }),
  ]);
  return new Response(null, { status: 204 });
}
