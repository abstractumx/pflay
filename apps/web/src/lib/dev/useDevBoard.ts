"use client";

import { useSyncExternalStore } from "react";
import type { DevBoard } from "./types";

// One poll of GET /api/dev/board for the whole Development sector: every page, the status bar and the nav column
// read the same snapshot. Polling starts with the first reader and stops with the last; the server caches 15 s, so
// a poll every 15 s streams every fresh build. Client-side navigation keeps the last snapshot.

export interface DevBoardState { data: DevBoard | null; error: string | null; at: number | null }
const POLL_MS = 15_000;
const SERVER: DevBoardState = { data: null, error: null, at: null };

let state: DevBoardState = SERVER;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

async function load() {
  try {
    const res = await fetch("/api/dev/board", { cache: "no-store" });
    const body = await res.json();
    state = res.ok ? { data: body as DevBoard, error: null, at: Date.now() } : { ...state, error: body?.error ?? `HTTP ${res.status}` };
  } catch (e) {
    state = { ...state, error: e instanceof Error ? e.message : String(e) };
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    void load();
    timer = setInterval(load, POLL_MS);
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}
const idle = () => () => {};

// `enabled: false` reads the last snapshot without starting a poll (the nav outside the sector).
export function useDevBoard(enabled = true): DevBoardState {
  return useSyncExternalStore(enabled ? subscribe : idle, () => state, () => SERVER);
}
