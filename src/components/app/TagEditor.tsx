"use client";

import { useId, useState } from "react";

type Props = {
  tags: string[];
  /** 자동완성 후보 (이미 있는 태그 이름) */
  suggestions: string[];
  onChange: (tags: string[]) => void;
  disabled?: boolean;
};

/** 노트 위쪽의 태그 칩. Enter·쉼표로 추가, Backspace(빈 칸)·×로 삭제. */
export function TagEditor({ tags, suggestions, onChange, disabled }: Props) {
  const [input, setInput] = useState("");
  const listId = useId();

  function add(raw: string) {
    const name = raw.trim().replace(/^#+/, "").trim();
    setInput("");
    if (!name || tags.some((t) => t.toLowerCase() === name.toLowerCase())) return;
    onChange([...tags, name]);
  }

  return (
    <div className="mb-3 flex flex-wrap items-center gap-1.5 text-xs">
      {tags.map((t) => (
        <span key={t} className="flex items-center gap-1 rounded-full bg-zinc-100 py-0.5 pl-2.5 pr-1 text-zinc-700">
          #{t}
          {!disabled && (
            <button
              type="button"
              onClick={() => onChange(tags.filter((x) => x !== t))}
              aria-label={`태그 ${t} 빼기`}
              className="rounded-full px-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700"
            >
              ×
            </button>
          )}
        </span>
      ))}
      {!disabled && (
        <>
          <input
            value={input}
            list={listId}
            onChange={(e) => {
              const v = e.target.value;
              if (v.endsWith(",")) add(v.slice(0, -1));
              else setInput(v);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                add(input);
              } else if (e.key === "Backspace" && input === "" && tags.length) {
                onChange(tags.slice(0, -1));
              }
            }}
            onBlur={() => input.trim() && add(input)}
            placeholder={tags.length ? "태그 추가" : "+ 태그"}
            aria-label="태그 추가"
            className="w-24 rounded px-1.5 py-0.5 outline-none placeholder:text-zinc-400 focus:bg-zinc-50"
          />
          <datalist id={listId}>
            {suggestions
              .filter((s) => !tags.some((t) => t.toLowerCase() === s.toLowerCase()))
              .map((s) => (
                <option key={s} value={s} />
              ))}
          </datalist>
        </>
      )}
    </div>
  );
}
