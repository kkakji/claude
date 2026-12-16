import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { parseBody } from "@/lib/http";
import { extractText } from "@/lib/tiptap-text";
import { replaceNoteTags, tagNames, tagNamesInclude } from "@/lib/tags";
import { createNoteSchema } from "@/lib/validation";
import type { Prisma } from "@/generated/prisma/client";

/**
 * 노트 목록: ?notebookId=...&tag=태그이름&q=검색어&trashed=1
 * 검색어는 띄어쓰기로 나눈 낱말이 모두 (제목·본문·태그 중 어디에든) 들어 있는 노트를 찾는다.
 */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const notebookId = params.get("notebookId");
  const tag = params.get("tag")?.trim();
  const words = (params.get("q") ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 10);
  const trashed = params.get("trashed") === "1";

  const where: Prisma.NoteWhereInput = {
    trashedAt: trashed ? { not: null } : null,
    ...(notebookId ? { notebookId } : {}),
    AND: [
      ...(tag ? [{ tags: { some: { tag: { name: { equals: tag, mode: "insensitive" as const } } } } }] : []),
      ...words.map((w) => ({
        OR: [
          { title: { contains: w, mode: "insensitive" as const } },
          { contentText: { contains: w, mode: "insensitive" as const } },
          { tags: { some: { tag: { name: { contains: w, mode: "insensitive" as const } } } } },
        ],
      })),
    ],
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
      ...tagNamesInclude,
    },
    take: 200,
  });

  return Response.json(
    notes.map(({ contentText, tags, ...n }) => ({
      ...n,
      tags: tagNames({ tags }),
      snippet: makeSnippet(contentText, words),
    })),
  );
}

/** 검색어가 있으면 처음 걸린 곳 주변을, 없으면 앞부분을 보여 준다. */
function makeSnippet(text: string, words: string[], size = 140) {
  const flat = text.replace(/\s+/g, " ");
  const lower = flat.toLowerCase();
  const hit = words.map((w) => lower.indexOf(w.toLowerCase())).filter((i) => i >= 0).sort((a, b) => a - b)[0];
  if (hit === undefined || hit < size / 2) return flat.slice(0, size);
  const start = hit - 30;
  return "…" + flat.slice(start, start + size);
}

export async function POST(req: Request) {
  const parsed = await parseBody(req, createNoteSchema);
  if ("error" in parsed) return parsed.error;
  const { contentJson, tags, ...rest } = parsed.data;

  const note = await db.$transaction(async (tx) => {
    const created = await tx.note.create({
      data: {
        ...rest,
        ...(contentJson !== undefined
          ? { contentJson: contentJson as Prisma.InputJsonValue, contentText: extractText(contentJson) }
          : {}),
      },
    });
    if (tags) await replaceNoteTags(tx, created.id, tags);
    return tx.note.findUniqueOrThrow({ where: { id: created.id }, include: tagNamesInclude });
  });
  return Response.json({ ...note, tags: tagNames(note) }, { status: 201 });
}
