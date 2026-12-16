import { db } from "@/lib/db";
import { parseBody } from "@/lib/http";
import { createNotebookSchema } from "@/lib/validation";

export async function GET() {
  const notebooks = await db.notebook.findMany({
    orderBy: [{ stack: "asc" }, { name: "asc" }],
    include: { _count: { select: { notes: { where: { trashedAt: null } } } } },
  });
  return Response.json(
    notebooks.map(({ _count, ...nb }) => ({ ...nb, noteCount: _count.notes })),
  );
}

export async function POST(req: Request) {
  const parsed = await parseBody(req, createNotebookSchema);
  if ("error" in parsed) return parsed.error;
  const notebook = await db.notebook.create({ data: parsed.data });
  return Response.json(notebook, { status: 201 });
}
