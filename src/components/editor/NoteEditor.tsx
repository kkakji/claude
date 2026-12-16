"use client";

import { EditorContent, useEditor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";

type Props = {
  /** 노트가 바뀔 때 편집기를 새로 만들기 위한 키 */
  noteId: string;
  initialContent: JSONContent;
  onChange: (doc: JSONContent) => void;
};

// 최소 편집기. 툴바·할일 체크박스 등은 '노트 편집과 자동저장' 작업에서 채운다.
export function NoteEditor({ noteId, initialContent, onChange }: Props) {
  const editor = useEditor(
    {
      extensions: [StarterKit],
      content: initialContent,
      immediatelyRender: false,
      editorProps: {
        attributes: {
          class: "prose-note min-h-[60vh] outline-none",
          "aria-label": "노트 본문",
        },
      },
      onUpdate: ({ editor }) => onChange(editor.getJSON()),
    },
    [noteId],
  );

  return <EditorContent editor={editor} />;
}
