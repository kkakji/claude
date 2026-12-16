"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type SaveState = "idle" | "pending" | "saving" | "saved" | "error";

/** 입력을 멈춘 뒤 저장까지 기다리는 시간(ms). 요구사항 "1~2초"의 가운데 값. */
export const AUTOSAVE_DELAY_MS = 1500;

/**
 * 변경이 멈추고 delay(ms)가 지나면 save를 부른다.
 * 저장 중에 또 바뀌면 끝난 뒤 한 번 더 저장한다. 페이지를 떠날 때 남은 변경을 내보내고,
 * 아직 저장되지 않은 변경이 있으면 브라우저의 "떠나시겠습니까?" 확인을 띄운다.
 */
export function useAutosave<T>(save: (value: T) => Promise<void>, delay = AUTOSAVE_DELAY_MS) {
  const [state, setState] = useState<SaveState>("idle");
  const pending = useRef<{ value: T } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef(false);
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  const flushRef = useRef<() => Promise<void>>(async () => {});
  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (inFlight.current || !pending.current) return;
    const { value } = pending.current;
    pending.current = null;
    inFlight.current = true;
    setState("saving");
    try {
      await saveRef.current(value);
      inFlight.current = false;
      if (pending.current) void flushRef.current();
      else setState("saved");
    } catch {
      inFlight.current = false;
      // 실패한 값은 더 새 변경이 없을 때만 되살려 5초 뒤 다시 시도한다.
      if (!pending.current) pending.current = { value };
      setState("error");
      timer.current = setTimeout(() => void flushRef.current(), 5000);
    }
  }, []);
  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  const schedule = useCallback(
    (value: T) => {
      pending.current = { value };
      setState("pending");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), delay);
    },
    [delay, flush],
  );

  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      if (!pending.current && !inFlight.current) return;
      void flush();
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("beforeunload", onLeave);
      void flush();
    };
  }, [flush]);

  return { schedule, flush, state };
}
