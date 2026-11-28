import { defineMethod } from '../../core'
import { getNodeRelayOrchestrator } from '../../../node-relay/relay-orchestrator'
import {
  completeLocalVerifyJob,
  pollLocalVerifyJobs
} from '../../../node-relay/relay-local-verify-queue'
import {
  NodeRelayChainIdParams,
  NodeRelayDeleteTemplateParams,
  NodeRelayGetStateParams,
  NodeRelayLocalVerifyCompleteParams,
  NodeRelayLocalVerifyPollParams,
  NodeRelayManualHandoffParams,
  NodeRelaySaveTemplateParams,
  NodeRelayStartChainParams,
  NodeRelayUpdateConfigParams,
  NodeRelayWorkerAckParams,
  NodeRelayWorkerHeartbeatParams,
  NodeRelayWorkerNackParams,
  NodeRelayWorkerPullParams
} from '../../../../../shared/rpc-contract/node-relay-params'

export const NODE_RELAY_METHODS = [
  defineMethod({
    name: 'nodeRelay.getState',
    permission: 'workspace',
    params: NodeRelayGetStateParams,
    handler: () => getNodeRelayOrchestrator().getState()
  }),

  defineMethod({
    name: 'nodeRelay.updateConfig',
    permission: 'workspace',
    params: NodeRelayUpdateConfigParams,
    handler: async (params) => ({ config: await getNodeRelayOrchestrator().updateConfig(params) })
  }),

  defineMethod({
    name: 'nodeRelay.saveTemplate',
    permission: 'workspace',
    params: NodeRelaySaveTemplateParams,
    handler: async (params) => ({ template: await getNodeRelayOrchestrator().saveTemplate(params) })
  }),

  defineMethod({
    name: 'nodeRelay.deleteTemplate',
    permission: 'workspace',
    params: NodeRelayDeleteTemplateParams,
    handler: async (params) => ({ ok: await getNodeRelayOrchestrator().deleteTemplate(params.id) })
  }),

  defineMethod({
    name: 'nodeRelay.startChain',
    permission: 'workspace',
    params: NodeRelayStartChainParams,
    handler: async (params) => ({ chain: await getNodeRelayOrchestrator().startChain(params) })
  }),

  defineMethod({
    name: 'nodeRelay.cancelChain',
    permission: 'workspace',
    params: NodeRelayChainIdParams,
    handler: async (params) => ({ chain: await getNodeRelayOrchestrator().cancelChain(params.id) })
  }),

  defineMethod({
    name: 'nodeRelay.retryStage',
    permission: 'workspace',
    params: NodeRelayChainIdParams,
    handler: async (params) => ({
      chain: await getNodeRelayOrchestrator().retryCurrentStage(params.id)
    })
  }),

  defineMethod({
    name: 'nodeRelay.manualHandoff',
    permission: 'workspace',
    params: NodeRelayManualHandoffParams,
    handler: async (params) => ({ chain: await getNodeRelayOrchestrator().manualHandoff(params) })
  }),

  defineMethod({
    name: 'nodeRelay.deleteChain',
    permission: 'workspace',
    params: NodeRelayChainIdParams,
    handler: async (params) => ({ ok: await getNodeRelayOrchestrator().deleteChain(params.id) })
  }),

  defineMethod({
    name: 'nodeRelay.workerPull',
    permission: 'workspace',
    params: NodeRelayWorkerPullParams,
    handler: async (params) => ({
      task: await (await getNodeRelayOrchestrator().getActiveBroker()).pullTask(params)
    })
  }),

  defineMethod({
    name: 'nodeRelay.workerHeartbeat',
    permission: 'workspace',
    params: NodeRelayWorkerHeartbeatParams,
    handler: async (params) => ({
      task: await (await getNodeRelayOrchestrator().getActiveBroker()).heartbeatTask(params)
    })
  }),

  defineMethod({
    name: 'nodeRelay.workerAck',
    permission: 'workspace',
    params: NodeRelayWorkerAckParams,
    handler: async (params) => {
      const orch = getNodeRelayOrchestrator()
      const task = await (
        await orch.getActiveBroker()
      ).ackTask({
        ...params,
        artifacts: (params.artifacts ?? []).map((a) => ({
          ...a,
          createdAt: a.createdAt ?? Date.now()
        }))
      })
      await orch.tick()
      return { task }
    }
  }),

  defineMethod({
    name: 'nodeRelay.workerNack',
    permission: 'workspace',
    params: NodeRelayWorkerNackParams,
    handler: async (params) => {
      const orch = getNodeRelayOrchestrator()
      const task = await (await orch.getActiveBroker()).nackTask(params)
      await orch.tick()
      return { task }
    }
  }),

  defineMethod({
    name: 'nodeRelay.localVerifyPoll',
    permission: 'workspace',
    params: NodeRelayLocalVerifyPollParams,
    handler: () => ({ jobs: pollLocalVerifyJobs() })
  }),

  defineMethod({
    name: 'nodeRelay.localVerifyComplete',
    permission: 'workspace',
    params: NodeRelayLocalVerifyCompleteParams,
    handler: (params) => ({
      ok: completeLocalVerifyJob(params.jobId, {
        passed: params.passed,
        exitCode: params.exitCode,
        output: params.output,
        ...(params.error ? { error: params.error } : {})
      })
    })
  })
]
