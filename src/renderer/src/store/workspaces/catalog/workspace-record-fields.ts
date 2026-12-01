/** Git worktrees per repo id, in listing order. */
export function selectWorktreesByRepo<TState extends { worktreesByRepo?: unknown }>(
  state: TState
): TState['worktreesByRepo'] {
  return state.worktreesByRepo
}

export function selectFolderWorkspaces<TState extends { folderWorkspaces?: unknown }>(
  state: TState
): TState['folderWorkspaces'] {
  return state.folderWorkspaces
}

/** True when any repo or folder workspace exists — the app has real content to work on. */
export function selectHasProjects<
  TState extends { repos?: readonly unknown[]; folderWorkspaces?: readonly unknown[] }
>(state: TState): boolean {
  return (state.repos?.length ?? 0) > 0 || (state.folderWorkspaces?.length ?? 0) > 0
}

/** Checkouts git reports that Orca does not track, per repo id. */
export function selectDetectedWorktreesByRepo<TState extends { detectedWorktreesByRepo?: unknown }>(
  state: TState
): TState['detectedWorktreesByRepo'] {
  return state.detectedWorktreesByRepo
}
