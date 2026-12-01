import { isTuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent-config'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import type { AgentLaunchResult } from '../../../../shared/agent-launch/contracts/agent-launch-intent'
import {
  agentPickerLaunchInputs,
  type AgentPickerDraft
} from '../../../../shared/agent-launch/picker/agent-launch-picker'
import { createStructuredAgentSessionOperationId } from '../../../../shared/agent-session/lifecycle/operations/structured-agent-session-mutation'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { delayUnlessAborted } from '../../../../shared/concurrency/abort-aware-delay'
import type {
  PipelineAgentResult,
  ReadPipelineAgentResult
} from '../../../../shared/rpc-contract/github/github-pipeline-params'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'
import type { RuntimeGitContext } from '@/runtime/source-control/git/runtime-git-client-context'
import type { WorkflowNodeDef } from './workflow-presets'

export type WorkflowAgentSelection = { agent: TuiAgent; draft?: AgentPickerDraft }

export async function runWorkflowAgentTurn(
  workspace: RuntimeGitContext,
  selection: WorkflowAgentSelection,
  node: WorkflowNodeDef,
  text: string,
  signal: AbortSignal
): Promise<string> {
  signal.throwIfAborted()
  const agent = node.agent ?? selection.agent
  if (!isTuiAgent(agent)) {
    throw new Error(`Unknown workflow agent: ${agent}`)
  }
  const draft = selection.draft?.agent === agent ? selection.draft : undefined
  const inputs = draft ? agentPickerLaunchInputs(draft) : undefined
  const model = node.model ? { model: node.model } : undefined
  const { target } = workspace
  const launch = await callRuntimeRpc<AgentLaunchResult>(
    target,
    'agent.launch',
    {
      target: {
        kind: 'existing',
        worktree: workspace.worktreeId
          ? toRuntimeWorktreeSelector(workspace.worktreeId)
          : `path:${workspace.worktreePath}`
      },
      agent,
      surface: draft?.surface,
      agentArgs: inputs?.agentArgs,
      sessionOptions: model ? { ...inputs?.sessionOptions, ...model } : inputs?.sessionOptions,
      chatOptions: model ? { ...inputs?.chatSessionOptions, ...model } : inputs?.chatSessionOptions,
      prompt: { delivery: 'submit', text },
      operationId: createStructuredAgentSessionOperationId(createNonSecureContextUuid),
      presentation: 'background'
    },
    { timeoutMs: 180_000 }
  )

  const { outcome, prompt } = launch
  let settled = false
  try {
    let request: ReadPipelineAgentResult
    if (outcome.kind === 'structured' && prompt?.outcome === 'journaled') {
      request = { kind: 'structured', sessionId: outcome.sessionId, messageId: prompt.messageId }
    } else if (outcome.kind === 'terminal' && prompt?.outcome === 'handed-to-terminal') {
      request = { kind: 'terminal', terminal: outcome.handle }
    } else {
      throw new Error(launch.warning || `${agent} did not receive the workflow prompt.`)
    }
    const deadline = Date.now() + 30 * 60_000
    while (Date.now() < deadline) {
      signal.throwIfAborted()
      const result = await callRuntimeRpc<PipelineAgentResult>(
        target,
        'pipeline.agent.result',
        request,
        { signal }
      )
      signal.throwIfAborted()
      if (result.state !== 'running') {
        settled = true
        if (result.state === 'failed') {
          throw new Error(result.output || `${agent} failed.`)
        }
        return result.output
      }
      await delayUnlessAborted(2_000, signal)
    }
    throw new Error(`${agent} did not finish this step within 30 minutes.`)
  } finally {
    if (!settled) {
      // A stopped or unobservable turn must not continue editing while a retry starts.
      await (outcome.kind === 'structured'
        ? callRuntimeRpc(target, 'agentSession.close', { sessionId: outcome.sessionId })
        : callRuntimeRpc(target, 'terminal.close', { terminal: outcome.handle }))
    }
  }
}
