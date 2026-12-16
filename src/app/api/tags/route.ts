import { db } from "@/lib/db";

// 태그 목록과 휴지통에 없는 노트 수
export async function GET() {
  const tags = await db.tag.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { notes: { where: { note: { trashedAt: null } } } } } },
  });
  return Response.json(tags.map(({ _count, ...t }) => ({ ...t, noteCount: _count.notes })));
}
