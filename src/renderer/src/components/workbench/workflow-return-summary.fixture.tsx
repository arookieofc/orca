import { defineFixture } from '../../component-fixtures/component-fixture'
import { WorkflowVisitChanges } from './workflow-return-summary'
import type { WorkflowRunRecord } from './workflow-run-store'

const before: WorkflowRunRecord = {
  id: 'fixture',
  presetId: 'dev',
  requirement: 'Preserve review drafts',
  startedAt: 1,
  running: true,
  finished: false,
  nodes: [
    { nodeId: 'write', kind: 'implement', label: 'Implement', status: 'active' },
    { nodeId: 'ci', kind: 'verify', label: 'CI', status: 'idle' },
    { nodeId: 'commit', kind: 'commit', label: 'Commit', status: 'idle' }
  ]
}
const finished: WorkflowRunRecord = {
  ...before,
  running: false,
  finished: true,
  nodes: [
    { ...before.nodes[0], status: 'pass' },
    { ...before.nodes[1], status: 'pass', repair: { attempt: 1, phase: 'passed' } },
    {
      ...before.nodes[2],
      status: 'pass',
      commit: { oid: 'eca905f3', subject: 'Preserve review drafts' }
    }
  ]
}
const blocked: WorkflowRunRecord = {
  ...before,
  running: false,
  error: 'A draft was lost',
  nodes: [
    finished.nodes[0],
    { ...before.nodes[1], status: 'attention', repair: { attempt: 2, phase: 'checkFailed' } },
    before.nodes[2]
  ]
}

export const repaired = defineFixture({
  width: 520,
  render: () => <WorkflowVisitChanges before={before} returned={finished} current={finished} />
})
export const needsAttention = defineFixture({
  width: 320,
  render: () => <WorkflowVisitChanges before={before} returned={blocked} current={blocked} />
})
