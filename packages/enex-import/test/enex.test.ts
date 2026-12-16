import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnex, parseEnexFile, parseEnexStream, parseEnexDate, enmlToHtml } from "../src/index.ts";

const fixture = fileURLToPath(new URL("./fixtures/sample.enex", import.meta.url));
const xml = readFileSync(fixture, "utf8");

test("노트 개수, 제목, 태그, 날짜, 작성자를 읽는다", () => {
  const [a, b] = parseEnex(xml);
  assert.equal(a!.title, "회의 메모 & 할 일");
  assert.deepEqual(a!.tags, ["업무", "회의"]);
  assert.equal(a!.createdAt, "2024-01-05T01:30:00.000Z");
  assert.equal(a!.updatedAt, "2024-01-06T10:45:12.000Z");
  assert.equal(a!.author, "샘플 작성자");
  assert.equal(b!.title, "웹 스크랩 예시");
  assert.equal(b!.sourceUrl, "https://example.com/article");
  assert.deepEqual(b!.tags, []);
});

test("첨부를 디코딩하고 MD5로 본문 en-media와 연결한다", () => {
  const [a] = parseEnex(xml);
  const [img, txt] = a!.attachments;
  assert.equal(img!.mimeType, "image/png");
  assert.equal(img!.fileName, "pixel.png");
  assert.equal(img!.width, 1);
  assert.equal(img!.data.subarray(1, 4).toString(), "PNG");
  assert.equal(txt!.data.toString("utf8"), "샘플 첨부 파일입니다.\n");
  assert.match(a!.html, new RegExp(`<img src="attachment:${img!.hash}"`));
  assert.match(a!.html, new RegExp(`<a href="attachment:${txt!.hash}"[^>]*>메모.txt</a>`));
});

test("resolveResourceUrl로 첨부 주소를 바꿀 수 있다", () => {
  const [a] = parseEnex(xml, { resolveResourceUrl: (att) => `/files/${att.fileName}` });
  assert.match(a!.html, /<img src="\/files\/pixel.png"/);
});

test("en-todo를 체크박스로 바꾸고 개수를 센다", () => {
  const [a] = parseEnex(xml);
  assert.match(a!.html, /<input type="checkbox" disabled checked>자료 공유/);
  assert.match(a!.html, /<input type="checkbox" disabled>일정 확정/);
  assert.deepEqual(a!.checklist, { total: 2, checked: 1 });
  assert.match(a!.text, /\[x\] 자료 공유\n\[ \] 일정 확정/);
});

test("v10 할 일(task)을 읽는다", () => {
  const [a] = parseEnex(xml);
  assert.deepEqual(a!.tasks, [{
    title: "보고서 제출",
    completed: false,
    dueAt: "2024-01-10T09:00:00.000Z",
    createdAt: "2024-01-05T01:31:00.000Z",
    updatedAt: "2024-01-05T01:31:00.000Z",
  }]);
});

test("위험한 태그·속성·링크를 걸러 낸다", () => {
  const [a] = parseEnex(xml);
  assert.doesNotMatch(a!.html, /script|javascript:|onclick/i);
  assert.match(a!.html, /<a href="https:\/\/example.com\/doc">좋은 링크<\/a>/);
});

test("암호화 블록은 암호문을 보관한 자리표시로 남긴다", () => {
  const [a] = parseEnex(xml);
  assert.match(a!.html, /data-encrypted="true" data-hint="비밀번호 힌트" data-cipher="AES" data-ciphertext="RU5DMEVOQzA="/);
  assert.doesNotMatch(a!.text, /RU5DMEVOQzA/);
});

test("&nbsp; 같은 HTML 엔티티와 표를 처리한다", () => {
  const [a, b] = parseEnex(xml);
  assert.match(a!.text, /나 다/);
  assert.match(b!.html, /<table><tr><td>칸1<\/td><td>칸2<\/td><\/tr><\/table>/);
  assert.match(b!.text, /칸1\t칸2/);
});

test("스트림을 아주 작은 조각으로 나눠도 결과가 같다(UTF-8 경계 포함)", async () => {
  const bytes = readFileSync(fixture);
  async function* chunks() {
    for (let i = 0; i < bytes.length; i += 7) yield bytes.subarray(i, i + 7);
  }
  const streamed = [];
  for await (const n of parseEnexStream(chunks())) streamed.push(n);
  assert.deepEqual(streamed, parseEnex(xml));
});

test("파일에서 바로 읽는다", async () => {
  const notes = [];
  for await (const n of parseEnexFile(fixture)) notes.push(n.title);
  assert.deepEqual(notes, ["회의 메모 & 할 일", "웹 스크랩 예시"]);
});

test("빈 제목과 없는 첨부를 다룬다", () => {
  const [n] = parseEnex(`<en-export><note><title></title><content><![CDATA[<en-note><en-media hash="deadbeef" type="image/png"/></en-note>]]></content></note></en-export>`);
  assert.equal(n!.title, "제목 없음");
  assert.equal(n!.createdAt, null);
  assert.match(n!.html, /data-missing-attachment="deadbeef"/);
});

test("ENEX 날짜 형식", () => {
  assert.equal(parseEnexDate("20261216T012646Z"), "2026-12-16T01:26:46.000Z");
  assert.equal(parseEnexDate("2026-12-16"), null);
  assert.equal(parseEnexDate(undefined), null);
});

test("enmlToHtml은 알 수 없는 태그를 벗기고 글자는 남긴다", () => {
  const r = enmlToHtml("<en-note><foo>안녕<b>하세요</b></foo></en-note>", new Map(), () => "");
  assert.equal(r.html, "안녕<b>하세요</b>");
});
