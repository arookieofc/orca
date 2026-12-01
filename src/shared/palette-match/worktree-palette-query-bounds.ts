import { isClipboardTextByteLengthOverLimit } from '../clipboard/clipboard-text'

export const WORKTREE_PALETTE_QUERY_MAX_BYTES = 2 * 1024

// Why: shorter queries are search intent, not a chosen worktree name.
export const WORKTREE_PALETTE_CREATE_MIN_QUERY_LENGTH = 2

export function isWorktreePaletteQueryTooLarge(
  query: string,
  maxBytes = WORKTREE_PALETTE_QUERY_MAX_BYTES
): boolean {
  return isClipboardTextByteLengthOverLimit(query, maxBytes)
}
