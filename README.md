# 알로노트

에버노트를 모티브로 한 노트 앱입니다. 실시간 편집·자동저장, 웹 스크랩, 할일, 다양한 양식, 일정·프로젝트 관리, 에버노트 데이터 가져오기를 목표로 합니다.

지금은 **첫 뼈대** 단계입니다. 노트북·노트 목록·검색·휴지통과 Tiptap 편집기, 자동저장이 동작합니다.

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
| GET | `/api/notes?notebookId=&q=&trashed=1` | 노트 목록 (제목·본문 검색) |
| POST | `/api/notes` | 노트 만들기 |
| GET | `/api/notes/:id` | 노트 하나 |
| PATCH | `/api/notes/:id` | 부분 수정. `{ trashed: true }`이면 휴지통으로 |
| DELETE | `/api/notes/:id` | 영구 삭제 |
| GET / POST | `/api/notebooks` | 노트북 목록 / 만들기 |

노트 본문은 Tiptap JSON(`contentJson`)으로 저장하고, 검색용 평문(`contentText`)을 함께 저장합니다.

## 아직 정하지 않은 것 (추측으로 둔 부분)

- **로그인·사용자 구분이 없습니다.** 지금은 한 사람이 쓰는 앱으로 가정했습니다.
- **"실시간 편집"은 자동저장으로만 해석했습니다.** 여러 사람이 동시에 편집(Yjs 등)하는 기능은 아직 없습니다.
- 노트 양식(`NoteKind`: 일반, 할일, 웹 스크랩, 회의록, 프로젝트)은 처음 요구사항을 보고 임시로 정한 목록입니다.
- 검색은 단순 부분 일치입니다. 노트가 많아지면 Postgres 전문 검색으로 바꿀 예정입니다.
