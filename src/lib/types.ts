import type { JSONContent } from "@tiptap/react";

export type NotebookSummary = {
  id: string;
  name: string;
  stack: string | null;
  noteCount: number;
};

export type NoteSummary = {
  id: string;
  title: string;
  kind: string;
  notebookId: string | null;
  snippet: string;
  tags: string[];
  updatedAt: string;
};

export type TagSummary = {
  id: string;
  name: string;
  noteCount: number;
};

export type NoteDetail = {
  id: string;
  title: string;
  kind: string;
  notebookId: string | null;
  contentJson: JSONContent;
  sourceUrl: string | null;
  trashedAt: string | null;
  tags: string[];
  updatedAt: string;
};
