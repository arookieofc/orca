import { create } from 'zustand'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'

const HIDDEN_PRESETS_STORAGE_KEY = 'orca.workbench.hiddenPresets.v1'

function loadHiddenPresetIds(): string[] {
  try {
    const raw = window.localStorage.getItem(HIDDEN_PRESETS_STORAGE_KEY)
    if (!raw) {
      return []
    }
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : []
  } catch {
    return []
  }
}

function saveHiddenPresetIds(ids: readonly string[]): void {
  try {
    window.localStorage.setItem(HIDDEN_PRESETS_STORAGE_KEY, JSON.stringify(ids))
  } catch {
    // Ignore storage quota errors.
  }
}

export type WorkflowTargetChoice = {
  repoId: string | null
  dirPath: string | null
  folderId?: string
  hostId?: ExecutionHostId
}

export function workflowTargetKey(
  host: ExecutionHostId,
  kind: 'folder' | 'repo' | 'path',
  id: string
): string {
  return JSON.stringify([host, kind, id])
}

type WorkflowSelectionState = {
  targetHostId?: ExecutionHostId
  selectedWorkflowId: string
  refreshToken: number
  hiddenPresetIds: string[]
  targetRepoId: string | null
  targetFolderId: string | null
  targetDir: string | null
  setSelectedWorkflowId: (id: string) => void
  triggerWorkflowRefresh: () => void
  hidePreset: (id: string) => void
  restoreHiddenPresets: () => void
  setTarget: (target: WorkflowTargetChoice) => void
}

export const useWorkflowSelectionStore = create<WorkflowSelectionState>((set) => ({
  selectedWorkflowId: 'dev-e2e',
  refreshToken: 0,
  hiddenPresetIds: loadHiddenPresetIds(),
  targetRepoId: null,
  targetFolderId: null,
  targetDir: null,
  setSelectedWorkflowId: (id) => set({ selectedWorkflowId: id }),
  triggerWorkflowRefresh: () => set((s) => ({ refreshToken: s.refreshToken + 1 })),
  hidePreset: (id) =>
    set((s) => {
      if (s.hiddenPresetIds.includes(id)) {
        return s
      }
      const next = [...s.hiddenPresetIds, id]
      saveHiddenPresetIds(next)
      return { hiddenPresetIds: next }
    }),
  restoreHiddenPresets: () => {
    saveHiddenPresetIds([])
    set({ hiddenPresetIds: [] })
  },
  setTarget: ({ repoId, dirPath, folderId, hostId }) =>
    set((s) => ({
      targetRepoId: repoId,
      targetHostId: hostId,
      targetFolderId: folderId ?? null,
      targetDir: dirPath,
      refreshToken: s.refreshToken + 1
    }))
}))
