"use client";

import { EditorContent, useEditor, useEditorState, type Editor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";
import Highlight from "@tiptap/extension-highlight";

type Props = {
  /** 노트가 바뀔 때 편집기를 새로 만들기 위한 키 */
  noteId: string;
  initialContent: JSONContent;
  onChange: (doc: JSONContent) => void;
  editable?: boolean;
};

export function NoteEditor({ noteId, initialContent, onChange, editable = true }: Props) {
  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
        }),
        TaskList,
        TaskItem.configure({ nested: true }),
        Highlight,
        Placeholder.configure({ placeholder: "여기에 내용을 적으세요. '[ ] '로 할일, '# '로 제목을 만들 수 있습니다." }),
      ],
      content: initialContent,
      editable,
      immediatelyRender: false,
      editorProps: {
        attributes: {
          class: "prose-note min-h-[60vh] outline-none",
          "aria-label": "노트 본문",
        },
      },
      onUpdate: ({ editor }) => onChange(editor.getJSON()),
    },
    [noteId, editable],
  );

  return (
    <div>
      {editor && editable && <Toolbar editor={editor} />}
      <EditorContent editor={editor} />
    </div>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  // 툴바는 선택 상태만 구독해서, 글자를 칠 때마다 편집기 전체가 다시 그려지지 않게 한다.
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      highlight: e.isActive("highlight"),
      code: e.isActive("code"),
      h1: e.isActive("heading", { level: 1 }),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      task: e.isActive("taskList"),
      quote: e.isActive("blockquote"),
      codeBlock: e.isActive("codeBlock"),
      link: e.isActive("link"),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  const chain = () => editor.chain().focus();

  function setLink() {
    const prev = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("링크 주소", prev ?? "https://");
    if (url === null) return;
    if (url.trim() === "") chain().extendMarkRange("link").unsetLink().run();
    else chain().extendMarkRange("link").setLink({ href: url.trim() }).run();
  }

  const groups: { label: string; title: string; active?: boolean; disabled?: boolean; run: () => void }[][] = [
    [
      { label: "↶", title: "되돌리기 (Ctrl+Z)", disabled: !s.canUndo, run: () => chain().undo().run() },
      { label: "↷", title: "다시 실행 (Ctrl+Shift+Z)", disabled: !s.canRedo, run: () => chain().redo().run() },
    ],
    [
      { label: "H1", title: "제목 1", active: s.h1, run: () => chain().toggleHeading({ level: 1 }).run() },
      { label: "H2", title: "제목 2", active: s.h2, run: () => chain().toggleHeading({ level: 2 }).run() },
      { label: "H3", title: "제목 3", active: s.h3, run: () => chain().toggleHeading({ level: 3 }).run() },
    ],
    [
      { label: "B", title: "굵게 (Ctrl+B)", active: s.bold, run: () => chain().toggleBold().run() },
      { label: "I", title: "기울임 (Ctrl+I)", active: s.italic, run: () => chain().toggleItalic().run() },
      { label: "U", title: "밑줄 (Ctrl+U)", active: s.underline, run: () => chain().toggleUnderline().run() },
      { label: "S", title: "취소선", active: s.strike, run: () => chain().toggleStrike().run() },
      { label: "형광", title: "형광펜", active: s.highlight, run: () => chain().toggleHighlight().run() },
      { label: "</>", title: "인라인 코드", active: s.code, run: () => chain().toggleCode().run() },
      { label: "링크", title: "링크", active: s.link, run: setLink },
    ],
    [
      { label: "•", title: "글머리 목록", active: s.bullet, run: () => chain().toggleBulletList().run() },
      { label: "1.", title: "번호 목록", active: s.ordered, run: () => chain().toggleOrderedList().run() },
      { label: "☑", title: "할일 목록", active: s.task, run: () => chain().toggleTaskList().run() },
      { label: "❝", title: "인용", active: s.quote, run: () => chain().toggleBlockquote().run() },
      { label: "{ }", title: "코드 블록", active: s.codeBlock, run: () => chain().toggleCodeBlock().run() },
      { label: "―", title: "구분선", run: () => chain().setHorizontalRule().run() },
    ],
  ];

  return (
    <div
      role="toolbar"
      aria-label="서식"
      className="sticky top-0 z-10 -mx-2 mb-3 flex flex-wrap items-center gap-1 border-b border-zinc-100 bg-white/95 px-2 py-1.5 backdrop-blur"
    >
      {groups.map((g, i) => (
        <div key={i} className="flex items-center gap-0.5 border-r border-zinc-200 pr-1 last:border-r-0">
          {g.map((b) => (
            <button
              key={b.title}
              type="button"
              title={b.title}
              aria-label={b.title}
              aria-pressed={b.active}
              disabled={b.disabled}
              onMouseDown={(e) => e.preventDefault()}
              onClick={b.run}
              className={`min-w-7 rounded px-1.5 py-1 text-xs ${
                b.active ? "bg-emerald-100 text-emerald-800" : "text-zinc-600 hover:bg-zinc-100"
              } disabled:opacity-30`}
            >
              {b.label}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
