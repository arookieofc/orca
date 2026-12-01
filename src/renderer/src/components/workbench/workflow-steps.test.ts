import { describe, expect, it } from 'vitest'
import type { WorkflowNodeDef } from './workflow-presets'
import { runWorkflowSteps, type WorkflowStepResult } from './workflow-steps'

const steps: WorkflowNodeDef[] = [
  {
    id: 'test',
    kind: 'verify',
    defaultLabel: 'Test',
    defaultDescription: '',
    instruction: 'run tests'
  },
  { id: 'fix', kind: 'implement', defaultLabel: 'Fix', defaultDescription: '', repairFor: 'test' },
  { id: 'docs', kind: 'implement', defaultLabel: 'Update docs', defaultDescription: '' },
  { id: 'commit', kind: 'commit', defaultLabel: 'Commit', defaultDescription: '' }
]

describe('workflow verification before commit', () => {
  it.each([
    {
      remainingFailures: 0,
      expected: ['test', 'docs', 'commit'],
      lastCheck: 'pass',
      repair: 'skipped'
    },
    {
      remainingFailures: 1,
      expected: ['test', 'fix', 'test', 'docs', 'commit'],
      lastCheck: 'pass',
      repair: 'pass'
    },
    {
      remainingFailures: 3,
      expected: ['test', 'fix', 'test', 'fix', 'test'],
      lastCheck: 'attention',
      repair: 'pass'
    }
  ])(
    'handles $remainingFailures failing checks',
    async ({ remainingFailures, expected, lastCheck, repair }) => {
      const executed: string[] = []
      const failures: unknown[] = []
      const states = new Map<string, string>()
      const result = await runWorkflowSteps(
        steps,
        0,
        async (node, failure): Promise<WorkflowStepResult> => {
          executed.push(node.id)
          if (node.kind === 'verify' && remainingFailures-- > 0) {
            return { ok: false, output: 'expected 42, received 41', checkFailed: true }
          }
          if (node.id === 'fix') {
            failures.push(failure)
          }
          return { ok: true, output: 'done' }
        },
        (id, patch) => states.set(id, patch.status),
        new AbortController().signal
      )

      expect(failures).toEqual(
        expected
          .filter((id) => id === 'fix')
          .map(() => ({
            command: 'run tests',
            output: 'expected 42, received 41'
          }))
      )
      expect(executed).toEqual(expected)
      expect(states.get('test')).toBe(lastCheck)
      expect(states.get('fix')).toBe(repair)
      expect(result?.index ?? null).toBe(lastCheck === 'attention' ? 0 : null)
    }
  )
})
