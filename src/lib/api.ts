import type { NoteDetail, NoteSummary, NotebookSummary } from "./types";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export const api = {
  listNotebooks: () => request<NotebookSummary[]>("/api/notebooks"),
  createNotebook: (name: string) =>
    request<NotebookSummary>("/api/notebooks", { method: "POST", body: JSON.stringify({ name }) }),
  listNotes: (opts: { notebookId?: string | null; q?: string; trashed?: boolean }) => {
    const p = new URLSearchParams();
    if (opts.notebookId) p.set("notebookId", opts.notebookId);
    if (opts.q) p.set("q", opts.q);
    if (opts.trashed) p.set("trashed", "1");
    return request<NoteSummary[]>(`/api/notes?${p}`);
  },
  getNote: (id: string) => request<NoteDetail>(`/api/notes/${id}`),
  createNote: (data: { notebookId?: string | null }) =>
    request<NoteDetail>("/api/notes", { method: "POST", body: JSON.stringify(data) }),
  updateNote: (id: string, data: Partial<Pick<NoteDetail, "title" | "contentJson" | "notebookId">> & { trashed?: boolean }) =>
    request<{ id: string; updatedAt: string }>(`/api/notes/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  deleteNote: (id: string) => request<void>(`/api/notes/${id}`, { method: "DELETE" }),
};
