# 알로노트

에버노트를 모티브로 한 노트 앱입니다. 실시간 편집·자동저장, 웹 스크랩, 할일, 다양한 양식, 일정·프로젝트 관리, 에버노트 데이터 가져오기를 목표로 합니다.

지금 동작하는 것:

- **노트북**: 만들기, 이름 바꾸기, 지우기(안의 노트는 휴지통으로), 노트를 다른 노트북으로 옮기기
- **편집기**(Tiptap): 제목 1~3, 굵게·기울임·밑줄·취소선·형광펜, 링크, 글머리·번호·**할일(체크박스)** 목록, 인용, 코드 블록, 구분선, 되돌리기. `# `, `- `, `[ ] ` 같은 마크다운 단축 입력도 됩니다.
- **자동저장**: 입력을 멈추고 1.5초 뒤 저장합니다. 저장 상태(편집 중 / 저장 중 / 저장됨 · 시각 / 실패 후 재시도)가 위에 보이고, `Ctrl/Cmd+S`로 바로 저장할 수 있습니다. 다른 노트로 옮기거나 창을 닫을 때 남은 변경을 먼저 저장하고, 저장 전에 창을 닫으려 하면 확인 창이 뜹니다.
- **태그**: 노트마다 여러 개. Enter나 쉼표로 추가, 기존 태그 자동완성. 사이드바에서 태그별로 모아 봅니다.
- **검색**: 제목·본문·태그에서 찾고, 띄어 쓴 낱말이 모두 들어 있는 노트만 보여 줍니다. 목록에서 찾은 낱말을 노란색으로 표시합니다.
- **휴지통**: 복원, 영구 삭제

## 기술 스택

| 영역 | 선택 |
| --- | --- |
| 웹 프레임워크 | Next.js 16 (App Router) + TypeScript |
| 스타일 | Tailwind CSS 4 |
| 편집기 | Tiptap 3 (StarterKit) |
| 데이터베이스 | PostgreSQL 16 + Prisma 7 (`@prisma/adapter-pg`) |
| 입력 검증 | zod 4 |

## 처음 실행하기

```bash
npm install              # prisma generate도 함께 실행됩니다
docker compose up -d     # 로컬 PostgreSQL 실행
cp .env.example .env
npm run db:migrate       # 테이블 생성
npm run dev              # http://localhost:3000
```

Supabase 같은 호스팅 Postgres를 쓰려면 `.env`의 `DATABASE_URL`만 바꾸면 됩니다.

## 폴더 구조

```
prisma/schema.prisma         데이터 모델 (Notebook, Note, Tag, NoteTag)
prisma/migrations/           DB 마이그레이션
src/app/page.tsx             메인 화면
src/app/api/notes/           노트 목록·생성 / 조회·수정(자동저장)·삭제 API
src/app/api/notebooks/       노트북 목록·생성 API
src/app/api/health/          DB 연결 확인
src/components/app/          화면 레이아웃 (사이드바, 노트 목록, 편집 영역)
src/components/editor/       Tiptap 편집기
src/lib/                     DB 클라이언트, 자동저장 훅, API 클라이언트, 검증
```

## API 요약

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| GET | `/api/notes?notebookId=&tag=&q=&trashed=1` | 노트 목록 (제목·본문·태그 검색, 태그로 거르기) |
| POST | `/api/notes` | 노트 만들기 |
| GET | `/api/notes/:id` | 노트 하나 |
| PATCH | `/api/notes/:id` | 부분 수정. `{ trashed: true }`이면 휴지통으로, `{ tags: [...] }`이면 태그를 통째로 바꿈 |
| DELETE | `/api/notes/:id` | 영구 삭제 |
| GET / POST | `/api/notebooks` | 노트북 목록 / 만들기 |
| PATCH / DELETE | `/api/notebooks/:id` | 이름 바꾸기 / 지우기 (안의 노트는 휴지통으로) |
| GET | `/api/tags` | 태그 목록과 노트 수 |

노트 본문은 Tiptap JSON(`contentJson`)으로 저장하고, 검색용 평문(`contentText`)을 함께 저장합니다.

## 아직 정하지 않은 것 (추측으로 둔 부분)

- **로그인·사용자 구분이 없습니다.** 지금은 한 사람이 쓰는 앱으로 가정했습니다.
- **"실시간 편집"은 자동저장으로만 해석했습니다.** 여러 사람이 동시에 편집(Yjs 등)하는 기능은 아직 없습니다.
- 노트 양식(`NoteKind`: 일반, 할일, 웹 스크랩, 회의록, 프로젝트)은 처음 요구사항을 보고 임시로 정한 목록입니다.
- 자동저장 대기 시간은 1.5초로 정했습니다(요구사항 "1~2초"의 가운데).
- 노트북을 지우면 안의 노트는 지우지 않고 휴지통으로 보냅니다.
- 어느 노트에도 붙지 않은 태그는 자동으로 지웁니다. (에버노트는 남겨 둡니다.)
- 같은 노트를 두 창에서 동시에 고치면 나중에 저장한 쪽이 이깁니다. 충돌 감지는 아직 없습니다.
- 검색은 단순 부분 일치입니다. 노트가 많아지면 Postgres 전문 검색으로 바꿀 예정입니다.
