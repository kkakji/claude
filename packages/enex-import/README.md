# @allonote/enex-import

에버노트 내보내기 파일(`.enex`)을 읽어 알로노트로 옮길 노트 데이터로 바꾸는 독립 모듈입니다.
앱 뼈대(Next.js, Prisma)에는 아직 연결하지 않았습니다.

## 다루는 것

| ENEX | 결과(`ImportedNote`) |
| --- | --- |
| `<title>` | `title` (비어 있으면 "제목 없음") |
| `<content>` (ENML) | `html` (정리된 HTML), `text` (검색용 평문) |
| `<tag>` | `tags` (중복 제거) |
| `<created>`, `<updated>` | `createdAt`, `updatedAt` (ISO 8601) |
| `<note-attributes>` | `author`, `sourceUrl` (웹 스크랩 원본 주소) |
| `<resource>` | `attachments` (Buffer 데이터, MIME, 파일 이름, 크기, MD5 hash) |
| `<task>` (Evernote v10) | `tasks` (제목, 완료 여부, 마감일) |

본문 변환 규칙:

- `<en-media>`는 첨부의 MD5로 찾아 이미지면 `<img>`, 그 밖에는 파일 링크 `<a>`로 바꿉니다. 주소는 기본으로 `attachment:<hash>`이고 `resolveResourceUrl` 옵션으로 바꿀 수 있습니다.
- `<en-todo>`는 체크박스(`<input type="checkbox" disabled>`)로 바꾸고 `checklist`에 전체·완료 개수를 담습니다.
- `<en-crypt>`는 풀지 않고, 암호문과 힌트를 `data-` 속성에 담은 자리표시로 남깁니다.
- `script`, `iframe`, `on*` 속성, `javascript:` 링크 등은 버립니다. 모르는 태그는 태그만 벗기고 글자는 살립니다.

## 사용법

```ts
import { parseEnex, parseEnexFile } from "@allonote/enex-import";

// 작은 파일: 문자열 전체
const notes = parseEnex(xmlString);

// 큰 파일: 노트를 하나씩 스트림으로
for await (const note of parseEnexFile("/path/to/notebook.enex", {
  resolveResourceUrl: (att) => `/api/attachments/${att.hash}`,
})) {
  // note.title, note.html, note.attachments ...
}
```

업로드 요청 본문처럼 조각으로 들어오는 데이터는 `parseEnexStream(asyncIterable)`을 씁니다.

## 테스트

```sh
npm install
npm test        # node:test + tsx
npm run typecheck
```

`test/fixtures/sample.enex`는 직접 만든 가짜 샘플입니다. 실제 에버노트 데이터는 이 공개 저장소에 올리지 마세요.

## 앱에 연결할 때 남은 일

- 앱의 노트 본문은 Tiptap JSON(`Note.contentJson`)이므로, `html`을 `@tiptap/html`의 `generateJSON`으로 바꿔 넣습니다. 체크박스는 Tiptap TaskList 형태로 옮기는 처리가 더 필요합니다.
- 첨부 `data`를 저장소에 올린 뒤, 그 주소를 `resolveResourceUrl`로 넘깁니다.
- ENEX에는 노트북 이름이 없으므로 파일 이름을 노트북 이름으로 씁니다.
