"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { JSONContent } from "@tiptap/react";
import { api } from "@/lib/api";
import type { NoteDetail, NoteSummary, NotebookSummary, TagSummary } from "@/lib/types";
import { useAutosave, type SaveState } from "@/lib/use-autosave";
import { NoteEditor } from "@/components/editor/NoteEditor";
import { TagEditor } from "@/components/app/TagEditor";

type View =
  | { kind: "all" }
  | { kind: "notebook"; id: string }
  | { kind: "tag"; name: string }
  | { kind: "trash" };

type Draft = { id: string; title?: string; contentJson?: JSONContent };

const timeFmt = new Intl.DateTimeFormat("ko-KR", { hour: "numeric", minute: "2-digit" });

function saveLabel(state: SaveState, savedAt: Date | null) {
  switch (state) {
    case "pending":
      return "편집 중…";
    case "saving":
      return "저장 중…";
    case "saved":
      return savedAt ? `저장됨 · ${timeFmt.format(savedAt)}` : "저장됨";
    case "error":
      return "저장 실패, 5초 뒤 다시 시도합니다";
    default:
      return "";
  }
}

export function AppShell() {
  const [notebooks, setNotebooks] = useState<NotebookSummary[]>([]);
  const [tags, setTags] = useState<TagSummary[]>([]);
  const [view, setViewState] = useState<View>({ kind: "all" });
  const [query, setQuery] = useState("");
  const [notes, setNotes] = useState<NoteSummary[]>([]);
  const [current, setCurrent] = useState<NoteDetail | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const inTrash = view.kind === "trash";

  const refreshSidebar = useCallback(() => {
    api.listNotebooks().then(setNotebooks).catch((e) => setLoadError(String(e)));
    api.listTags().then(setTags).catch((e) => setLoadError(String(e)));
  }, []);

  const refreshNotes = useCallback(() => {
    api
      .listNotes({
        notebookId: view.kind === "notebook" ? view.id : null,
        tag: view.kind === "tag" ? view.name : null,
        trashed: view.kind === "trash",
        q: query,
      })
      .then((list) => {
        setNotes(list);
        setLoadError(null);
      })
      .catch((e) => setLoadError(String(e)));
  }, [view, query]);

  useEffect(refreshSidebar, [refreshSidebar]);
  useEffect(() => {
    const t = setTimeout(refreshNotes, 200);
    return () => clearTimeout(t);
  }, [refreshNotes]);

  // 목록의 한 줄을 고치고 최근 수정 순서를 다시 맞춘다.
  const patchListItem = useCallback((id: string, patch: Partial<NoteSummary>) => {
    setNotes((list) =>
      list
        .map((n) => (n.id === id ? { ...n, ...patch } : n))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    );
  }, []);

  // 제목·본문은 입력을 멈추고 1.5초 뒤에 한 번에 저장한다.
  const draft = useRef<Draft | null>(null);
  const { schedule, flush, state } = useAutosave(
    useCallback(
      async (change: Draft) => {
        const { id, ...data } = change;
        const res = await api.updateNote(id, data);
        // 저장하는 동안 새 입력이 없었다면 보낸 초안을 비운다.
        if (draft.current === change) draft.current = null;
        setSavedAt(new Date());
        patchListItem(id, {
          ...(data.title !== undefined ? { title: data.title } : {}),
          updatedAt: res.updatedAt,
        });
      },
      [patchListItem],
    ),
  );

  function edit(change: Omit<Draft, "id">) {
    if (!current || inTrash) return;
    const base = draft.current?.id === current.id ? draft.current : { id: current.id };
    draft.current = { ...base, ...change };
    schedule(draft.current);
  }

  // 휴지통을 드나들면 편집 가능 여부가 바뀌므로 열린 노트를 닫는다.
  function setView(next: View) {
    if ((next.kind === "trash") !== inTrash) {
      void flush();
      setCurrent(null);
    }
    setViewState(next);
  }

  // Ctrl/Cmd+S: 기다리지 않고 바로 저장
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void flush();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flush]);

  async function openNote(id: string) {
    if (current?.id === id) return;
    await flush();
    setCurrent(await api.getNote(id));
  }

  async function newNote() {
    await flush();
    const note = await api.createNote({
      notebookId: view.kind === "notebook" ? view.id : null,
      tags: view.kind === "tag" ? [view.name] : undefined,
    });
    if (inTrash) setView({ kind: "all" });
    setCurrent(note);
    refreshNotes();
    refreshSidebar();
  }

  async function newNotebook() {
    const name = window.prompt("새 노트북 이름");
    if (!name?.trim()) return;
    const nb = await api.createNotebook(name.trim());
    refreshSidebar();
    setView({ kind: "notebook", id: nb.id });
  }

  async function renameNotebook(nb: NotebookSummary) {
    const name = window.prompt("노트북 이름 바꾸기", nb.name);
    if (!name?.trim() || name.trim() === nb.name) return;
    await api.renameNotebook(nb.id, name.trim());
    refreshSidebar();
  }

  async function deleteNotebook(nb: NotebookSummary) {
    if (!window.confirm(`'${nb.name}' 노트북을 지울까요? 안에 있는 노트 ${nb.noteCount}개는 휴지통으로 갑니다.`)) return;
    await flush();
    await api.deleteNotebook(nb.id);
    if (current?.notebookId === nb.id) setCurrent(null);
    setView({ kind: "all" });
    refreshSidebar();
  }

  // 태그 저장은 순서대로 하나씩 보낸다. 빠르게 두 개를 달아도 뒤의 요청이 앞의 것을 덮지 않게 한다.
  const tagQueue = useRef<Promise<unknown>>(Promise.resolve());
  function changeTags(next: string[]) {
    if (!current) return;
    const id = current.id;
    setCurrent({ ...current, tags: next });
    tagQueue.current = tagQueue.current
      .catch(() => {})
      .then(async () => {
        const res = await api.updateNote(id, { tags: next });
        patchListItem(res.id, { tags: res.tags, updatedAt: res.updatedAt });
        refreshSidebar();
      });
  }

  async function moveToNotebook(notebookId: string | null) {
    if (!current) return;
    setCurrent({ ...current, notebookId });
    const res = await api.updateNote(current.id, { notebookId });
    patchListItem(res.id, { notebookId, updatedAt: res.updatedAt });
    if (view.kind === "notebook") refreshNotes();
    refreshSidebar();
  }

  async function trashOrRestore() {
    if (!current) return;
    await flush();
    await api.updateNote(current.id, { trashed: !inTrash });
    setCurrent(null);
    refreshNotes();
    refreshSidebar();
  }

  async function deleteForever() {
    if (!current || !window.confirm("이 노트를 영구히 지울까요? 되돌릴 수 없습니다.")) return;
    await api.deleteNote(current.id);
    setCurrent(null);
    refreshNotes();
    refreshSidebar();
  }

  const viewTitle =
    view.kind === "all"
      ? "모든 노트"
      : view.kind === "trash"
        ? "휴지통"
        : view.kind === "tag"
          ? `#${view.name}`
          : (notebooks.find((n) => n.id === view.id)?.name ?? "노트북");

  return (
    <div className="flex h-screen text-sm text-zinc-800">
      {/* 사이드바 */}
      <aside className="flex w-56 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-zinc-200 bg-zinc-50 p-3">
        <div className="mb-3 px-2 text-base font-semibold">알로노트</div>
        <button onClick={newNote} className="mb-3 rounded-md bg-emerald-600 px-3 py-2 font-medium text-white hover:bg-emerald-700">
          + 새 노트
        </button>
        <SidebarItem active={view.kind === "all"} onClick={() => setView({ kind: "all" })}>
          모든 노트
        </SidebarItem>

        <SectionHeader label="노트북" onAdd={newNotebook} addLabel="노트북 추가" />
        {notebooks.map((nb) => (
          <div key={nb.id} className="group relative">
            <SidebarItem
              active={view.kind === "notebook" && view.id === nb.id}
              onClick={() => setView({ kind: "notebook", id: nb.id })}
            >
              <span className="truncate">{nb.name}</span>
              <span className="text-xs text-zinc-400 group-hover:invisible">{nb.noteCount}</span>
            </SidebarItem>
            <div className="absolute top-1 right-1 hidden gap-0.5 group-hover:flex">
              <IconButton label={`${nb.name} 이름 바꾸기`} onClick={() => renameNotebook(nb)}>
                ✎
              </IconButton>
              <IconButton label={`${nb.name} 지우기`} onClick={() => deleteNotebook(nb)}>
                ×
              </IconButton>
            </div>
          </div>
        ))}

        <SectionHeader label="태그" />
        {tags.length === 0 && <p className="px-2 text-xs text-zinc-400">노트에 태그를 달면 여기에 보입니다.</p>}
        {tags.map((t) => (
          <SidebarItem
            key={t.id}
            active={view.kind === "tag" && view.name === t.name}
            onClick={() => setView({ kind: "tag", name: t.name })}
          >
            <span className="truncate">#{t.name}</span>
            <span className="text-xs text-zinc-400">{t.noteCount}</span>
          </SidebarItem>
        ))}

        <div className="mt-auto pt-3" />
        <SidebarItem active={inTrash} onClick={() => setView({ kind: "trash" })}>
          휴지통
        </SidebarItem>
      </aside>

      {/* 노트 목록 */}
      <section className="flex w-72 shrink-0 flex-col border-r border-zinc-200">
        <div className="space-y-2 border-b border-zinc-200 p-3">
          <div className="flex items-baseline justify-between px-1">
            <h2 className="truncate font-semibold">{viewTitle}</h2>
            <span className="text-xs text-zinc-400">{notes.length}개</span>
          </div>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="제목·본문·태그 검색"
            aria-label="노트 검색"
            className="w-full rounded-md border border-zinc-300 px-3 py-1.5 outline-none focus:border-emerald-600"
          />
        </div>
        {loadError && (
          <p className="m-3 rounded bg-red-50 p-2 text-xs text-red-700">
            데이터를 불러오지 못했습니다. DB 연결(README)을 확인하세요.
          </p>
        )}
        <ul className="flex-1 overflow-y-auto">
          {notes.map((n) => (
            <li key={n.id}>
              <button
                onClick={() => openNote(n.id)}
                className={`block w-full border-b border-zinc-100 px-4 py-3 text-left hover:bg-zinc-50 ${
                  current?.id === n.id ? "bg-emerald-50" : ""
                }`}
              >
                <div className="truncate font-medium">
                  <Highlighted text={n.title || "제목 없음"} query={query} />
                </div>
                <div className="line-clamp-2 text-xs text-zinc-500">
                  <Highlighted text={n.snippet} query={query} />
                </div>
                <div className="mt-1 flex items-center gap-2 text-[11px] text-zinc-400">
                  <span>{new Date(n.updatedAt).toLocaleString("ko-KR")}</span>
                  {n.tags.slice(0, 3).map((t) => (
                    <span key={t} className="truncate">
                      #{t}
                    </span>
                  ))}
                </div>
              </button>
            </li>
          ))}
          {notes.length === 0 && !loadError && (
            <li className="p-4 text-zinc-400">{query ? "검색 결과가 없습니다." : "노트가 없습니다."}</li>
          )}
        </ul>
      </section>

      {/* 편집 영역 */}
      <main className="flex min-w-0 flex-1 flex-col">
        {current ? (
          <>
            <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-6 py-2 text-xs text-zinc-500">
              <div className="flex items-center gap-3">
                <select
                  value={current.notebookId ?? ""}
                  onChange={(e) => moveToNotebook(e.target.value || null)}
                  disabled={inTrash}
                  aria-label="노트북 옮기기"
                  className="rounded border border-zinc-200 bg-white px-1.5 py-0.5"
                >
                  <option value="">노트북 없음</option>
                  {notebooks.map((nb) => (
                    <option key={nb.id} value={nb.id}>
                      {nb.name}
                    </option>
                  ))}
                </select>
                <span aria-live="polite" className={state === "error" ? "text-red-600" : ""}>
                  {saveLabel(state, savedAt)}
                </span>
              </div>
              <div className="flex gap-3">
                <button onClick={trashOrRestore} className="hover:text-emerald-700">
                  {inTrash ? "복원" : "휴지통으로"}
                </button>
                {inTrash && (
                  <button onClick={deleteForever} className="hover:text-red-600">
                    영구 삭제
                  </button>
                )}
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-10 py-6">
              {inTrash && (
                <p className="mb-4 rounded bg-amber-50 p-2 text-xs text-amber-800">
                  휴지통에 있는 노트는 고칠 수 없습니다. 복원한 뒤 편집하세요.
                </p>
              )}
              <input
                key={current.id}
                defaultValue={current.title}
                onChange={(e) => edit({ title: e.target.value })}
                readOnly={inTrash}
                placeholder="제목"
                aria-label="노트 제목"
                className="mb-2 w-full text-2xl font-semibold outline-none"
              />
              <TagEditor
                tags={current.tags}
                suggestions={tags.map((t) => t.name)}
                onChange={changeTags}
                disabled={inTrash}
              />
              <NoteEditor
                noteId={current.id}
                initialContent={current.contentJson}
                onChange={(doc) => edit({ contentJson: doc })}
                editable={!inTrash}
              />
            </div>
          </>
        ) : (
          <div className="m-auto text-zinc-400">노트를 고르거나 새 노트를 만드세요.</div>
        )}
      </main>
    </div>
  );
}

/** 검색어 낱말을 노란색으로 표시한다. */
function Highlighted({ text, query }: { text: string; query: string }) {
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return <>{text}</>;
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  return (
    <>
      {text.split(re).map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="rounded-sm bg-yellow-200 text-inherit">
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

function SectionHeader({ label, onAdd, addLabel }: { label: string; onAdd?: () => void; addLabel?: string }) {
  return (
    <div className="mt-4 mb-1 flex items-center justify-between px-2 text-xs font-semibold text-zinc-500">
      {label}
      {onAdd && (
        <button onClick={onAdd} className="text-zinc-500 hover:text-zinc-900" aria-label={addLabel}>
          +
        </button>
      )}
    </div>
  );
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className="rounded px-1 text-xs text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900"
    >
      {children}
    </button>
  );
}

function SidebarItem({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left ${
        active ? "bg-zinc-200 font-medium" : "hover:bg-zinc-100"
      }`}
    >
      {children}
    </button>
  );
}
