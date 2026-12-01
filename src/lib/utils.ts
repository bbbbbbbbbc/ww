import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Safely parses a fetch Response body as JSON without throwing
 * SyntaxError when a proxy, dev server restart, or 404 returns HTML/plain text.
 */
export async function safeJson<T = any>(res: Response): Promise<T | null> {
  try {
    const text = await res.text();
    if (!text) return null;
    const trimmed = text.trim();
    if (!trimmed || trimmed.startsWith('<')) return null;
    return JSON.parse(trimmed) as T;
  } catch {
    return null;
  }
}
