import { create } from 'zustand'
import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID,
  getSshTargetIdForExecutionHost
} from '../../../../shared/execution-host/execution-host'
import { getFolderWorkspaceHostId } from '../../../../shared/folder-workspaces/folder-workspace-host-id'
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { isFolderRepo } from '../../../../shared/repository/repo-kind'
import type { Repo } from '../../../../shared/repository/repo-types'
import {
  evaluateCompletionGate,
  type HarnessPolicy
} from '../../../../shared/harness/harness-policy'
import { ipcOrRuntimeTargetForHostId } from '@/runtime/rpc/targets/runtime-client-target'
import type { RuntimeGitContext } from '@/runtime/source-control/git/runtime-git-client-context'
import { useAppStore } from '@/store/index'
import {
  executeWorkflowNode,
  readWorkflowGitStatus,
  type WorkflowHandoff
} from './workflow-node-executor'
import type { WorkflowAgentSelection } from './workflow-agent-turn'
import { runWorkflowSteps, type WorkflowStepStatus } from './workflow-steps'
import type { WorkflowNodeDef, WorkflowPreset } from './workflow-presets'

export type NodeRunLog = {
  nodeId: string
  kind: WorkflowNodeDef['kind']
  label: string
  status: WorkflowStepStatus
  meta?: string
  startedAt?: number
  finishedAt?: number
  output?: string
  error?: string
}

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

type WorkflowTarget = { repo?: Repo | null; folder?: FolderWorkspace; dirPath: string | null }
// The running job owns its target and retry point across workbench navigation.
const useRunStore = create<{
  record: WorkflowRunRecord | null
  controller: AbortController | null
  retry: (() => void) | null
}>(() => ({ record: null, controller: null, retry: null }))

function patchRun(patch: Partial<WorkflowRunRecord>): void {
  useRunStore.setState(({ record }) => (record ? { record: { ...record, ...patch } } : {}))
}

async function prepareWorkspace(
  target: WorkflowTarget,
  requirement: string
): Promise<RuntimeGitContext> {
  const { repo, folder } = target
  const app = useAppStore.getState()
  const host = repo
    ? getRepoExecutionHostId(repo)
    : folder
      ? getFolderWorkspaceHostId(folder, app.projectGroups)
      : LOCAL_EXECUTION_HOST_ID
  const route = ipcOrRuntimeTargetForHostId(host)
  if (!route) {
    throw new Error('The workflow workspace host is unavailable.')
  }
  const connectionId =
    repo?.connectionId ?? folder?.connectionId ?? getSshTargetIdForExecutionHost(host) ?? undefined
  if (!repo) {
    if (!target.dirPath) {
      throw new Error('Choose a workspace for this workflow.')
    }
    return {
      target: route,
      worktreeId: folder && folderWorkspaceKey(folder.id),
      worktreePath: target.dirPath,
      connectionId
    }
  }
  const slug = requirement
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28)
  const { worktree } = await app.createWorktree(
    repo.id,
    `wf-${slug || Date.now()}`,
    undefined,
    undefined,
    undefined,
    undefined,
    requirement.slice(0, 80),
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    { executionHostId: host, note: requirement }
  )
  patchRun({ branch: worktree.git?.branch })
  return { target: route, worktreeId: worktree.id, worktreePath: worktree.path, connectionId }
}

function startWorkflow(
  getNodeLabel: (node: WorkflowNodeDef) => string,
  harnessPolicy: HarnessPolicy,
  target: WorkflowTarget,
  preset: WorkflowPreset,
  text: string,
  selection: WorkflowAgentSelection
) {
  const requirement = text.trim()
  if (!requirement || useRunStore.getState().controller) {
    return
  }
  const nodes = preset.nodes.map((node): NodeRunLog => ({
    nodeId: node.id,
    kind: node.kind,
    label: getNodeLabel(node),
    status: 'idle',
    meta:
      node.kind === 'cli' || node.kind === 'verify'
        ? node.instruction
        : [
            node.agent ?? selection.agent,
            node.model ??
              (node.agent && node.agent !== selection.agent
                ? undefined
                : selection.draft?.choices.model)
          ]
            .filter(Boolean)
            .join(' · ')
  }))
  const startedAt = Date.now()
  useRunStore.setState({
    record: {
      id: `wf-${startedAt}`,
      presetId: preset.id,
      requirement,
      startedAt,
      nodes,
      running: true,
      finished: false
    }
  })
  let workspace: RuntimeGitContext | undefined
  let prepared = false
  let nextIndex = 0
  const handoff: WorkflowHandoff = {}
  const isolatedGit = Boolean(target.repo && !isFolderRepo(target.repo))
  const run = async () => {
    if (useRunStore.getState().controller) {
      return
    }
    const controller = new AbortController()
    const { signal } = controller
    useRunStore.setState({ controller, retry: null })
    patchRun({ running: true, error: undefined, finishedAt: undefined })
    try {
      workspace ??= await prepareWorkspace(target, requirement)
      const context = workspace
      patchRun({
        worktreeId: context.worktreeId ?? undefined,
        worktreePath: context.worktreePath
      })
      signal.throwIfAborted()
      if (!prepared && !isolatedGit && preset.nodes.some((node) => node.kind === 'commit')) {
        const initial = await readWorkflowGitStatus(context)
        if (initial.entries.length) {
          throw new Error(
            'This folder already has uncommitted changes. Start with a clean checkout so the workflow commits only its own work.'
          )
        }
      }
      prepared = true
      const failed = await runWorkflowSteps(
        preset.nodes,
        nextIndex,
        (node, failure) =>
          executeWorkflowNode({
            node,
            workspace: context,
            requirement,
            handoff,
            selection,
            harnessPolicy,
            failure,
            signal,
            isolatedGit
          }),
        (id, patch) => {
          useRunStore.setState(({ record }) =>
            record
              ? {
                  record: {
                    ...record,
                    nodes: record.nodes.map((n) => (n.nodeId === id ? { ...n, ...patch } : n))
                  }
                }
              : {}
          )
        },
        signal
      )
      if (failed) {
        nextIndex = failed.index
        throw new Error(failed.output)
      }
      nextIndex = preset.nodes.length
      if (harnessPolicy.rules.commitPerFeature.mode === 'block') {
        const status = await readWorkflowGitStatus(context)
        const gate = evaluateCompletionGate(status.entries.length > 0, harnessPolicy)
        if (!gate.allowed) {
          throw new Error(gate.reason)
        }
      }
      signal.throwIfAborted()
      patchRun({ finished: true })
    } catch (error) {
      if (signal.aborted) {
        const record = useRunStore.getState().record
        if (record) {
          patchRun({
            nodes: record.nodes.map((n) =>
              n.status === 'active' ? { ...n, status: 'idle', finishedAt: Date.now() } : n
            )
          })
        }
      } else {
        patchRun({ error: error instanceof Error ? error.message : String(error) })
        useRunStore.setState({ retry: () => void run() })
      }
    } finally {
      patchRun({ running: false, finishedAt: Date.now() })
      useRunStore.setState({ controller: null })
    }
  }
  void run()
}

export function useWorkflowRunner(
  getNodeLabel: (node: WorkflowNodeDef) => string,
  harnessPolicy: HarnessPolicy,
  target: WorkflowTarget
) {
  const activeRun = useRunStore((state) => state.record)
  const start = (preset: WorkflowPreset, text: string, selection: WorkflowAgentSelection) =>
    startWorkflow(getNodeLabel, harnessPolicy, target, preset, text, selection)
  return {
    activeRun,
    start,
    retryFailed: () => useRunStore.getState().retry?.(),
    stop: () => useRunStore.getState().controller?.abort(),
    clearRun: () => {
      if (!useRunStore.getState().controller) {
        useRunStore.setState({ record: null, retry: null })
      }
    }
  }
}
