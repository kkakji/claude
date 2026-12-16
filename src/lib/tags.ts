import type { Prisma } from "@/generated/prisma/client";

export const MAX_TAG_LENGTH = 50;

/** 앞의 '#'과 공백을 떼고, 대소문자만 다른 중복을 지운다. */
export function normalizeTagNames(names: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of names) {
    const name = raw.trim().replace(/^#+/, "").trim().slice(0, MAX_TAG_LENGTH);
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

/**
 * 노트의 태그를 names로 통째로 바꾼다. 이미 있는 태그는 대소문자를 무시하고 재사용하고,
 * 어느 노트에도 붙지 않게 된 태그는 지운다. [추측] 에버노트는 빈 태그를 남겨 두지만, 목록이 지저분해져서 지우기로 함.
 */
export async function replaceNoteTags(tx: Prisma.TransactionClient, noteId: string, names: string[]) {
  const wanted = normalizeTagNames(names);
  const tagIds: string[] = [];
  if (wanted.length) {
    const found = async () =>
      tx.tag.findMany({
        where: { OR: wanted.map((name) => ({ name: { equals: name, mode: "insensitive" as const } })) },
        select: { id: true, name: true },
      });
    let existing = await found();
    const missing = wanted.filter((n) => !existing.some((t) => t.name.toLowerCase() === n.toLowerCase()));
    if (missing.length) {
      // 다른 요청이 같은 태그를 동시에 만들어도 충돌하지 않게 skipDuplicates를 쓴다.
      await tx.tag.createMany({ data: missing.map((name) => ({ name })), skipDuplicates: true });
      existing = await found();
    }
    for (const name of wanted) {
      const t = existing.find((x) => x.name === name) ?? existing.find((x) => x.name.toLowerCase() === name.toLowerCase());
      if (t && !tagIds.includes(t.id)) tagIds.push(t.id);
    }
  }
  await tx.noteTag.deleteMany({ where: { noteId } });
  if (tagIds.length) {
    await tx.noteTag.createMany({ data: tagIds.map((tagId) => ({ noteId, tagId })), skipDuplicates: true });
  }
  await tx.tag.deleteMany({ where: { notes: { none: {} } } });
}

/** 응답에 넣을 태그 이름 목록 (이름순) */
export const tagNamesInclude = {
  tags: { select: { tag: { select: { name: true } } }, orderBy: { tag: { name: "asc" } } },
} satisfies Prisma.NoteInclude;

export function tagNames(note: { tags: { tag: { name: string } }[] }) {
  return note.tags.map((t) => t.tag.name);
}
