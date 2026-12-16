import { Parser } from "htmlparser2";
import type { ImportedAttachment } from "./types.ts";

/** ENML에 나오는 HTML 태그 중 그대로 옮길 것. 나머지는 태그만 버리고 안의 글자는 살린다. */
const ALLOWED_TAGS = new Set([
  "a", "abbr", "acronym", "address", "area", "b", "bdo", "big", "blockquote", "br",
  "caption", "center", "cite", "code", "col", "colgroup", "dd", "del", "dfn", "div",
  "dl", "dt", "em", "font", "h1", "h2", "h3", "h4", "h5", "h6", "hr", "i", "img",
  "ins", "kbd", "li", "map", "ol", "p", "pre", "q", "s", "samp", "small", "span",
  "strike", "strong", "sub", "sup", "table", "tbody", "td", "tfoot", "th", "thead",
  "tr", "tt", "u", "ul", "var",
]);

/** 안의 내용까지 통째로 버릴 태그. ENML에서 금지지만 실제 파일에 섞여 오기도 한다. */
const DROPPED_WITH_CONTENT = new Set([
  "script", "style", "iframe", "object", "embed", "applet", "form", "input",
  "button", "select", "textarea", "head", "title", "meta", "link", "base",
]);

const VOID_TAGS = new Set(["br", "hr", "img", "col", "area"]);

const BLOCK_TAGS = new Set([
  "address", "blockquote", "center", "dd", "div", "dl", "dt", "h1", "h2", "h3", "h4",
  "h5", "h6", "hr", "li", "ol", "p", "pre", "table", "tr", "ul",
]);

const ALLOWED_ATTRS = new Set([
  "style", "class", "href", "title", "alt", "src", "width", "height", "align",
  "valign", "colspan", "rowspan", "border", "cellpadding", "cellspacing", "color",
  "face", "size", "dir", "lang", "start", "type", "name", "target", "rel",
]);

const SAFE_URL = /^(https?:|mailto:|tel:|evernote:|attachment:|#|\/)/i;

export interface EnmlResult {
  html: string;
  text: string;
  checklist: { total: number; checked: number };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderAttrs(attrs: Record<string, string>): string {
  let out = "";
  for (const [rawName, value] of Object.entries(attrs)) {
    const name = rawName.toLowerCase();
    if (!ALLOWED_ATTRS.has(name)) continue;
    if ((name === "href" || name === "src") && !SAFE_URL.test(value.trim())) continue;
    if (name === "style" && /expression\s*\(|url\s*\(\s*['"]?\s*javascript:/i.test(value)) continue;
    out += ` ${name}="${escapeHtml(value)}"`;
  }
  return out;
}

/**
 * ENML(<en-note> 문서)을 HTML로 바꾼다.
 * - <en-media>는 첨부 hash로 찾아 이미지(<img>)나 파일 링크(<a>)로 바꾼다.
 * - <en-todo>는 체크박스로 바꾼다.
 * - <en-crypt>는 암호문을 data 속성에 보관한 자리표시로 바꾼다.
 */
export function enmlToHtml(
  enml: string,
  attachmentsByHash: Map<string, ImportedAttachment>,
  resolveUrl: (attachment: ImportedAttachment) => string,
): EnmlResult {
  let html = "";
  let text = "";
  const checklist = { total: 0, checked: 0 };
  /** 열린 태그마다 닫을 때 내보낼 문자열. */
  const closers: string[] = [];
  let dropDepth = 0;
  let cryptDepth = 0;

  const pushText = (s: string) => {
    text += s;
  };
  const newline = () => {
    if (text && !text.endsWith("\n")) text += "\n";
  };

  const parser = new Parser(
    {
      onopentag(rawName, attrs) {
        const name = rawName.toLowerCase();
        if (dropDepth > 0 || DROPPED_WITH_CONTENT.has(name)) {
          dropDepth++;
          closers.push("");
          return;
        }
        if (cryptDepth > 0) {
          cryptDepth++;
          closers.push("");
          return;
        }

        if (name === "en-note") {
          closers.push("");
          return;
        }

        if (name === "en-todo") {
          const checked = attrs.checked === "true";
          checklist.total++;
          if (checked) checklist.checked++;
          html += `<input type="checkbox" disabled${checked ? " checked" : ""}>`;
          pushText(checked ? "[x] " : "[ ] ");
          closers.push("");
          return;
        }

        if (name === "en-media") {
          const hash = (attrs.hash ?? "").toLowerCase();
          const att = attachmentsByHash.get(hash);
          if (!att) {
            html += `<span data-missing-attachment="${escapeHtml(hash)}"></span>`;
          } else {
            const url = escapeHtml(resolveUrl(att));
            const label = att.fileName ?? hash;
            if (att.mimeType.startsWith("image/")) {
              const w = attrs.width ?? (att.width != null ? String(att.width) : undefined);
              const h = attrs.height ?? (att.height != null ? String(att.height) : undefined);
              html +=
                `<img src="${url}" alt="${escapeHtml(label)}" data-attachment-hash="${hash}"` +
                (w ? ` width="${escapeHtml(w)}"` : "") +
                (h ? ` height="${escapeHtml(h)}"` : "") +
                ">";
            } else {
              html +=
                `<a href="${url}" data-attachment-hash="${hash}"` +
                ` data-mime-type="${escapeHtml(att.mimeType)}">${escapeHtml(label)}</a>`;
              pushText(label);
            }
          }
          closers.push("");
          return;
        }

        if (name === "en-crypt") {
          cryptDepth = 1;
          const hint = attrs.hint ? ` data-hint="${escapeHtml(attrs.hint)}"` : "";
          const cipher = attrs.cipher ? ` data-cipher="${escapeHtml(attrs.cipher)}"` : "";
          html += `<span data-encrypted="true"${hint}${cipher} data-ciphertext="`;
          closers.push(`">[암호화된 내용]</span>`);
          return;
        }

        if (!ALLOWED_TAGS.has(name)) {
          closers.push("");
          return;
        }

        if (BLOCK_TAGS.has(name)) newline();
        if (name === "br") pushText("\n");
        html += `<${name}${renderAttrs(attrs)}>`;
        closers.push(VOID_TAGS.has(name) ? "" : `</${name}>`);
      },
      ontext(data) {
        if (dropDepth > 0) return;
        if (cryptDepth > 0) {
          html += escapeHtml(data.trim());
          return;
        }
        html += escapeHtml(data);
        pushText(data);
      },
      onclosetag(rawName) {
        const name = rawName.toLowerCase();
        const closer = closers.pop() ?? "";
        if (dropDepth > 0) {
          dropDepth--;
          return;
        }
        if (cryptDepth > 0) {
          cryptDepth--;
          if (cryptDepth > 0) return;
        }
        html += closer;
        if (BLOCK_TAGS.has(name)) newline();
        else if (name === "td" || name === "th") pushText("\t");
      },
    },
    { decodeEntities: true, recognizeSelfClosing: true, lowerCaseTags: true },
  );

  parser.write(stripPrologue(enml));
  parser.end();

  return {
    html: html.trim(),
    text: text.replace(/[ \t ]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim(),
    checklist,
  };
}

/** <?xml ...?>와 <!DOCTYPE ...>를 떼어 낸다. */
function stripPrologue(enml: string): string {
  return enml.replace(/^\s*<\?xml[^>]*\?>/i, "").replace(/^\s*<!DOCTYPE[^>]*>/i, "");
}
