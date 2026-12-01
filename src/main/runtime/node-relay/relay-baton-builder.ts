import type {
  RelayChainRun,
  RelayStageDefinition
} from '../../../shared/node-relay/node-relay-types'

export function buildStageBatonPayload(
  chain: RelayChainRun,
  stage: RelayStageDefinition,
  rejectionReason?: string | null
): Record<string, unknown> {
  return {
    chain_id: chain.id,
    chain_name: chain.name,
    hop_index: chain.hopCount + 1,
    stage_id: stage.id,
    stage_name: stage.name,
    goal: chain.goal,
    instruction: stage.instruction,
    acceptance: chain.acceptance ?? null,
    handoff_from_previous: chain.lastSummary
      ? {
          summary: chain.lastSummary,
          output: chain.lastOutput ?? null
        }
      : null,
    rejection_reason: rejectionReason ?? null,
    artifacts: chain.artifacts
  }
}
