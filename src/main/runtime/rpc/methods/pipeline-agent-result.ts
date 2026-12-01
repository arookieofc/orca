import { structuredAgentSessionTurnFailureLine } from '../../../../shared/agent-session/requests/structured-agent-session-turn-failure'
import { structuredAgentSessionTurnAssistantMessage } from '../../../../shared/agent-session/requests/structured-agent-session-latest-request'
import { resolveChatAutomationRun } from '../../../automations/observation/automation-chat-run-observation'
import { mainAgentDoneAt } from '../../../../shared/agent-status/lifecycle/main-agent-status'
import type {
  PipelineAgentResult,
  ReadPipelineAgentResult
} from '../../../../shared/rpc-contract/github/github-pipeline-params'
import { makePaneKey } from '../../../../shared/workspace-layout/stable-pane-id'
import type { RpcContext } from '../core'
import { requireInstalledStructuredHost } from './structured-sessions/creation/structured-agent-session-gate'

export async function readPipelineAgentResult(
  request: ReadPipelineAgentResult,
  ctx: RpcContext
): Promise<PipelineAgentResult> {
  if (request.kind === 'structured') {
    const { sessionId, messageId } = request
    const host = await requireInstalledStructuredHost(ctx, sessionId)
    const queued = await host.queuedSendAnswer(sessionId, messageId)
    const snapshot = await host.automationRun(sessionId, messageId, [messageId])
    const { observation: result, turnItem } = resolveChatAutomationRun(
      snapshot,
      messageId,
      host.sessionAgent(sessionId) ?? 'Agent',
      queued
    )
    if (!result) {
      return { state: 'running' }
    }
    if (result.status !== 'completed') {
      const cause =
        turnItem && structuredAgentSessionTurnFailureLine(snapshot.items, turnItem.itemId)
      return { state: 'failed', output: cause || result.error || 'Agent failed.' }
    }
    return {
      state: 'completed',
      output: turnItem
        ? structuredAgentSessionTurnAssistantMessage(snapshot.items, turnItem.itemId).trim()
        : ''
    }
  }

  // A workflow launches a fresh terminal for one prompt. Its idle shell or initial session boundary cannot settle the step.
  const { runtime } = ctx
  const terminal = await runtime.showTerminal(request.terminal)
  const pane = makePaneKey(terminal.tabId, terminal.leafId)
  const rows = runtime
    .getAgentStatusRowsForPane(pane)
    .filter((row) => !row.providerSessionOnly && !row.sessionBoundary)
  const row = rows.find((entry) => entry.state === 'done')
  const endedAt = row && mainAgentDoneAt(row)
  if (row && endedAt && rows.every((entry) => entry.state === 'done')) {
    const verdict = row.mainAgent?.outcome
    const reply =
      runtime.getAcceptedAgentReply(pane, endedAt) ||
      (!row.lastAssistantMessageIsToolOutput && row.lastAssistantMessage) ||
      ''
    if (row.interrupted || (verdict && verdict !== 'success')) {
      return {
        state: 'failed',
        output: row.mainAgent?.failure?.message || `Agent turn ended (${verdict ?? 'interrupted'}).`
      }
    }
    if (verdict === 'success' || (reply && row.turnEndDisposition !== 'ambiguous')) {
      return { state: 'completed', output: reply }
    }
  }
  if (terminal.exitCause || terminal.verdict === 'exited') {
    return { state: 'failed', output: 'Agent exited before reporting a completed turn.' }
  }
  return { state: 'running' }
}
