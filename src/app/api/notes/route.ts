import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { parseBody } from "@/lib/http";
import { extractText } from "@/lib/tiptap-text";
import { createNoteSchema } from "@/lib/validation";
import type { Prisma } from "@/generated/prisma/client";

// 노트 목록: ?notebookId=...&q=검색어&trashed=1
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const notebookId = params.get("notebookId");
  const q = params.get("q")?.trim();
  const trashed = params.get("trashed") === "1";

  const where: Prisma.NoteWhereInput = {
    trashedAt: trashed ? { not: null } : null,
    ...(notebookId ? { notebookId } : {}),
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { contentText: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const notes = await db.note.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      kind: true,
      notebookId: true,
      contentText: true,
      updatedAt: true,
    },
    take: 200,
  });

  return Response.json(
    notes.map(({ contentText, ...n }) => ({ ...n, snippet: contentText.slice(0, 140) })),
  );
}

export async function POST(req: Request) {
  const parsed = await parseBody(req, createNoteSchema);
  if ("error" in parsed) return parsed.error;
  const { contentJson, ...rest } = parsed.data;

  const note = await db.note.create({
    data: {
      ...rest,
      ...(contentJson !== undefined
        ? { contentJson: contentJson as Prisma.InputJsonValue, contentText: extractText(contentJson) }
        : {}),
    },
  });
  return Response.json(note, { status: 201 });
}
