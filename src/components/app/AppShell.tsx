"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { JSONContent } from "@tiptap/react";
import { api } from "@/lib/api";
import type { NoteDetail, NoteSummary, NotebookSummary } from "@/lib/types";
import { useAutosave, type SaveState } from "@/lib/use-autosave";
import { NoteEditor } from "@/components/editor/NoteEditor";

type View = { kind: "all" } | { kind: "notebook"; id: string } | { kind: "trash" };

const saveLabel: Record<SaveState, string> = {
  idle: "",
  pending: "편집 중…",
  saving: "저장 중…",
  saved: "저장됨",
  error: "저장 실패, 다시 시도합니다",
};

export function AppShell() {
  const [notebooks, setNotebooks] = useState<NotebookSummary[]>([]);
  const [view, setView] = useState<View>({ kind: "all" });
  const [query, setQuery] = useState("");
  const [notes, setNotes] = useState<NoteSummary[]>([]);
  const [current, setCurrent] = useState<NoteDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refreshNotebooks = useCallback(() => {
    api.listNotebooks().then(setNotebooks).catch((e) => setLoadError(String(e)));
  }, []);

  const refreshNotes = useCallback(() => {
    api
      .listNotes({
        notebookId: view.kind === "notebook" ? view.id : null,
        trashed: view.kind === "trash",
        q: query,
      })
      .then((list) => {
        setNotes(list);
        setLoadError(null);
      })
      .catch((e) => setLoadError(String(e)));
  }, [view, query]);

  useEffect(refreshNotebooks, [refreshNotebooks]);
  useEffect(() => {
    const t = setTimeout(refreshNotes, 200);
    return () => clearTimeout(t);
  }, [refreshNotes]);

  const { schedule, flush, state } = useAutosave(
    useCallback(
      async (change: { id: string; title?: string; contentJson?: JSONContent }) => {
        const { id, ...data } = change;
        const res = await api.updateNote(id, data);
        setNotes((list) =>
          list.map((n) =>
            n.id === id ? { ...n, ...(data.title !== undefined ? { title: data.title } : {}), updatedAt: res.updatedAt } : n,
          ),
        );
      },
      [],
    ),
  );

  async function openNote(id: string) {
    await flush();
    setCurrent(await api.getNote(id));
  }

  async function newNote() {
    await flush();
    const note = await api.createNote({ notebookId: view.kind === "notebook" ? view.id : null });
    setCurrent(note);
    refreshNotes();
    refreshNotebooks();
  }

  async function newNotebook() {
    const name = window.prompt("새 노트북 이름");
    if (!name?.trim()) return;
    const nb = await api.createNotebook(name.trim());
    refreshNotebooks();
    setView({ kind: "notebook", id: nb.id });
  }

  async function trashCurrent() {
    if (!current) return;
    await flush();
    await api.updateNote(current.id, { trashed: view.kind !== "trash" });
    setCurrent(null);
    refreshNotes();
    refreshNotebooks();
  }

  // 제목과 본문은 마지막 값을 하나로 합쳐서 저장한다.
  const draft = useRef<{ id: string; title?: string; contentJson?: JSONContent } | null>(null);
  function edit(change: { title?: string; contentJson?: JSONContent }) {
    if (!current) return;
    const base = draft.current?.id === current.id ? draft.current : { id: current.id };
    draft.current = { ...base, ...change };
    schedule(draft.current);
  }

  return (
    <div className="flex h-screen text-sm text-zinc-800">
      {/* 사이드바 */}
      <aside className="flex w-56 shrink-0 flex-col gap-1 border-r border-zinc-200 bg-zinc-50 p-3">
        <div className="mb-3 px-2 text-base font-semibold">알로노트</div>
        <button onClick={newNote} className="mb-3 rounded-md bg-emerald-600 px-3 py-2 font-medium text-white hover:bg-emerald-700">
          + 새 노트
        </button>
        <SidebarItem active={view.kind === "all"} onClick={() => setView({ kind: "all" })}>
          모든 노트
        </SidebarItem>
        <div className="mt-3 flex items-center justify-between px-2 text-xs font-semibold text-zinc-500">
          노트북
          <button onClick={newNotebook} className="text-zinc-500 hover:text-zinc-900" aria-label="노트북 추가">
            +
          </button>
        </div>
        {notebooks.map((nb) => (
          <SidebarItem
            key={nb.id}
            active={view.kind === "notebook" && view.id === nb.id}
            onClick={() => setView({ kind: "notebook", id: nb.id })}
          >
            <span className="truncate">{nb.name}</span>
            <span className="text-xs text-zinc-400">{nb.noteCount}</span>
          </SidebarItem>
        ))}
        <div className="mt-auto" />
        <SidebarItem active={view.kind === "trash"} onClick={() => setView({ kind: "trash" })}>
          휴지통
        </SidebarItem>
      </aside>

      {/* 노트 목록 */}
      <section className="flex w-72 shrink-0 flex-col border-r border-zinc-200">
        <div className="border-b border-zinc-200 p-3">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="노트 검색"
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
                <div className="truncate font-medium">{n.title || "제목 없음"}</div>
                <div className="line-clamp-2 text-xs text-zinc-500">{n.snippet}</div>
                <div className="mt-1 text-[11px] text-zinc-400">{new Date(n.updatedAt).toLocaleString("ko-KR")}</div>
              </button>
            </li>
          ))}
          {notes.length === 0 && !loadError && <li className="p-4 text-zinc-400">노트가 없습니다.</li>}
        </ul>
      </section>

      {/* 편집 영역 */}
      <main className="flex min-w-0 flex-1 flex-col">
        {current ? (
          <>
            <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-2 text-xs text-zinc-500">
              <span aria-live="polite">{saveLabel[state]}</span>
              <button onClick={trashCurrent} className="hover:text-red-600">
                {view.kind === "trash" ? "복원" : "휴지통으로"}
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-10 py-6">
              <input
                key={current.id}
                defaultValue={current.title}
                onChange={(e) => edit({ title: e.target.value })}
                placeholder="제목"
                className="mb-4 w-full text-2xl font-semibold outline-none"
              />
              <NoteEditor
                noteId={current.id}
                initialContent={current.contentJson}
                onChange={(doc) => edit({ contentJson: doc })}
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

function SidebarItem({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left ${
        active ? "bg-zinc-200 font-medium" : "hover:bg-zinc-100"
      }`}
    >
      {children}
    </button>
  );
}
