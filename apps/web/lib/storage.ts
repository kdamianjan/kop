'use client';

/**
 * Storage that never throws. Some in-app browsers (Messenger, Facebook and similar) block
 * localStorage; then values are kept in memory for the life of the page.
 */
const memory = new Map<string, string>();

function local(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function safeGet(key: string): string | null {
  try {
    const value = local()?.getItem(key);
    if (value !== null && value !== undefined) return value;
  } catch {
    // fall through to memory
  }
  return memory.get(key) ?? null;
}

export function safeSet(key: string, value: string): void {
  memory.set(key, value);
  try {
    local()?.setItem(key, value);
  } catch {
    // blocked storage: the memory copy is enough for this visit
  }
}
