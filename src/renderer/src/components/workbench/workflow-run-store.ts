import { createStore, type StoreApi } from 'zustand'
import type { WorkflowNodeDef } from './workflow-presets'
import type { WorkflowStepUpdate } from './workflow-steps'

export type NodeRunLog = {
  nodeId: string
  kind: WorkflowNodeDef['kind']
  label: string
  meta?: string
} & WorkflowStepUpdate

export type WorkflowRunRecord = {
  id: string
  presetId: string
  requirement: string
  startedAt: number
  finishedAt?: number
  worktreeId?: string
  worktreePath?: string
  branch?: string
  nodes: NodeRunLog[]
  finished: boolean
  running: boolean
  error?: string
}

type RunState = {
  record: WorkflowRunRecord | null
  lastSeen: WorkflowRunRecord | null
  controller: AbortController | null
  retry: (() => void) | null
}

export type WorkflowRunStore = StoreApi<RunState>
const projects = new Map<string, WorkflowRunStore>()

export function getWorkflowRunStore(scopeKey: string): WorkflowRunStore {
  let store = projects.get(scopeKey)
  if (!store) {
    store = createStore<RunState>(() => ({
      record: null,
      lastSeen: null,
      controller: null,
      retry: null
    }))
    projects.set(scopeKey, store)
  }
  return store
}
