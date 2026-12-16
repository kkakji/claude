import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { Parser } from "htmlparser2";
import { parseEnexDate } from "./date.ts";
import { enmlToHtml } from "./enml.ts";
import type { ImportedAttachment, ImportedNote, ImportedTask, ParseOptions } from "./types.ts";

interface RawResource {
  data: string[];
  mime: string;
  width: string;
  height: string;
  fileName: string;
  sourceUrl: string;
}

interface RawTask {
  title: string;
  status: string;
  dueDate: string;
  created: string;
  updated: string;
}

interface RawNote {
  title: string;
  content: string;
  created: string;
  updated: string;
  tags: string[];
  author: string;
  sourceUrl: string;
  resources: RawResource[];
  tasks: RawTask[];
}

const defaultResolveUrl = (a: ImportedAttachment) => `attachment:${a.hash}`;

/**
 * ENEX를 조각 단위로 받아 노트가 하나 끝날 때마다 onNote를 부른다.
 * 첨부가 많은 큰 내보내기 파일도 한 번에 메모리에 올리지 않고 처리할 수 있다.
 */
export class EnexStreamParser {
  private parser: Parser;
  private path: string[] = [];
  private note: RawNote | null = null;
  private resource: RawResource | null = null;
  private task: RawTask | null = null;
  private tagBuf = "";
  private decoder = new TextDecoder("utf-8");

  constructor(
    private readonly onNote: (note: ImportedNote) => void,
    private readonly options: ParseOptions = {},
  ) {
    this.parser = new Parser(
      {
        onopentag: (name) => this.open(name),
        ontext: (data) => this.text(data),
        onclosetag: (name) => this.close(name),
      },
      { xmlMode: true, decodeEntities: true },
    );
  }

  write(chunk: string | Uint8Array): void {
    const s = typeof chunk === "string" ? chunk : this.decoder.decode(chunk, { stream: true });
    this.parser.write(s);
  }

  end(): void {
    const rest = this.decoder.decode();
    if (rest) this.parser.write(rest);
    this.parser.end();
  }

  private open(name: string) {
    this.path.push(name);
    const parent = this.path[this.path.length - 2];
    if (name === "note" && parent === "en-export") {
      this.note = {
        title: "", content: "", created: "", updated: "", tags: [], author: "",
        sourceUrl: "", resources: [], tasks: [],
      };
    } else if (name === "resource" && parent === "note") {
      this.resource = { data: [], mime: "", width: "", height: "", fileName: "", sourceUrl: "" };
    } else if (name === "task" && parent === "note") {
      this.task = { title: "", status: "", dueDate: "", created: "", updated: "" };
    } else if (name === "tag" && parent === "note") {
      this.tagBuf = "";
    }
  }

  private text(data: string) {
    const n = this.note;
    if (!n) return;
    const p = this.path;
    const cur = p[p.length - 1];
    const parent = p[p.length - 2];

    if (parent === "note") {
      switch (cur) {
        case "title": n.title += data; return;
        case "content": n.content += data; return;
        case "created": n.created += data; return;
        case "updated": n.updated += data; return;
        case "tag": this.tagBuf += data; return;
      }
      return;
    }
    if (parent === "note-attributes" && p[p.length - 3] === "note") {
      if (cur === "author") n.author += data;
      else if (cur === "source-url") n.sourceUrl += data;
      return;
    }
    const r = this.resource;
    if (r && parent === "resource") {
      switch (cur) {
        case "data": r.data.push(data); return;
        case "mime": r.mime += data; return;
        case "width": r.width += data; return;
        case "height": r.height += data; return;
      }
      return;
    }
    if (r && parent === "resource-attributes") {
      if (cur === "file-name") r.fileName += data;
      else if (cur === "source-url") r.sourceUrl += data;
      return;
    }
    const t = this.task;
    if (t && parent === "task") {
      switch (cur) {
        case "title": t.title += data; return;
        case "taskStatus": t.status += data; return;
        case "dueDate": t.dueDate += data; return;
        case "created": t.created += data; return;
        case "updated": t.updated += data; return;
      }
    }
  }

  private close(name: string) {
    this.path.pop();
    const parent = this.path[this.path.length - 1];
    if (!this.note) return;
    if (name === "tag" && parent === "note") {
      const tag = this.tagBuf.trim();
      if (tag && !this.note.tags.includes(tag)) this.note.tags.push(tag);
    } else if (name === "resource" && this.resource && parent === "note") {
      this.note.resources.push(this.resource);
      this.resource = null;
    } else if (name === "task" && this.task && parent === "note") {
      this.note.tasks.push(this.task);
      this.task = null;
    } else if (name === "note" && parent === "en-export") {
      const raw = this.note;
      this.note = null;
      this.onNote(buildNote(raw, this.options));
    }
  }
}

function toInt(value: string): number | null {
  const n = Number.parseInt(value.trim(), 10);
  return Number.isFinite(n) ? n : null;
}

function buildAttachment(r: RawResource): ImportedAttachment {
  const data = Buffer.from(r.data.join(""), "base64");
  return {
    hash: createHash("md5").update(data).digest("hex"),
    mimeType: r.mime.trim() || "application/octet-stream",
    fileName: r.fileName.trim() || null,
    sourceUrl: r.sourceUrl.trim() || null,
    width: toInt(r.width),
    height: toInt(r.height),
    size: data.length,
    data,
  };
}

function buildNote(raw: RawNote, options: ParseOptions): ImportedNote {
  const attachments = raw.resources.map(buildAttachment);
  const byHash = new Map(attachments.map((a) => [a.hash, a]));
  const body = enmlToHtml(raw.content, byHash, options.resolveResourceUrl ?? defaultResolveUrl);
  const tasks: ImportedTask[] = raw.tasks.map((t) => ({
    title: t.title.trim(),
    completed: t.status.trim().toLowerCase() === "completed",
    dueAt: parseEnexDate(t.dueDate),
    createdAt: parseEnexDate(t.created),
    updatedAt: parseEnexDate(t.updated),
  }));
  return {
    title: raw.title.trim() || "제목 없음",
    html: body.html,
    text: body.text,
    tags: raw.tags,
    createdAt: parseEnexDate(raw.created),
    updatedAt: parseEnexDate(raw.updated),
    author: raw.author.trim() || null,
    sourceUrl: raw.sourceUrl.trim() || null,
    attachments,
    tasks,
    checklist: body.checklist,
  };
}

/** ENEX 문자열 전체를 읽어 노트 배열로 돌려준다. */
export function parseEnex(xml: string, options: ParseOptions = {}): ImportedNote[] {
  const notes: ImportedNote[] = [];
  const p = new EnexStreamParser((n) => notes.push(n), options);
  p.write(xml);
  p.end();
  return notes;
}

/** 조각 스트림(파일, 업로드 요청 본문 등)에서 노트를 하나씩 꺼낸다. */
export async function* parseEnexStream(
  source: AsyncIterable<string | Uint8Array>,
  options: ParseOptions = {},
): AsyncGenerator<ImportedNote> {
  const queue: ImportedNote[] = [];
  const p = new EnexStreamParser((n) => queue.push(n), options);
  for await (const chunk of source) {
    p.write(chunk);
    while (queue.length) yield queue.shift()!;
  }
  p.end();
  while (queue.length) yield queue.shift()!;
}

/** 디스크의 .enex 파일을 스트림으로 읽는다. */
export function parseEnexFile(path: string, options: ParseOptions = {}): AsyncGenerator<ImportedNote> {
  return parseEnexStream(createReadStream(path), options);
}
