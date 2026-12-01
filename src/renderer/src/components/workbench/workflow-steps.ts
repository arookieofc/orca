import type { WorkflowNodeDef } from './workflow-presets'

export type WorkflowStepResult =
  | { ok: true; output: string }
  | { ok: false; output: string; checkFailed?: true }
export type WorkflowStepStatus = 'idle' | 'active' | 'pass' | 'attention' | 'skipped'
export type WorkflowStepUpdate = {
  status: WorkflowStepStatus
  output?: string
  error?: string
  startedAt?: number
  finishedAt?: number
}
export type FailedWorkflowCheck = { command: string; output: string }
const MAX_CHECK_REPAIRS = 2

export async function runWorkflowSteps(
  nodes: readonly WorkflowNodeDef[],
  startIndex: number,
  execute: (node: WorkflowNodeDef, failure?: FailedWorkflowCheck) => Promise<WorkflowStepResult>,
  update: (id: string, patch: WorkflowStepUpdate) => void,
  signal: AbortSignal
): Promise<{ index: number; output: string } | null> {
  const repairStep = (i: number) => {
    const node = nodes[i]
    if (node?.kind !== 'implement') {
      return undefined
    }
    // Existing YAML exports of the built-in pipeline predate repairFor.
    return node.repairFor ?? (node.id === 'fix-ci' && nodes[i - 1]?.id === 'ci' ? 'ci' : undefined)
  }
  const perform = async (
    node: WorkflowNodeDef,
    failure?: FailedWorkflowCheck
  ): Promise<WorkflowStepResult> => {
    signal.throwIfAborted()
    try {
      return await execute(node, failure)
    } catch (error) {
      signal.throwIfAborted()
      return { ok: false, output: error instanceof Error ? error.message : String(error) }
    }
  }
  for (let i = startIndex; i < nodes.length; i++) {
    signal.throwIfAborted()
    const node = nodes[i]
    const owner = repairStep(i)
    if (owner && nodes.some((step) => step.kind === 'verify' && step.id === owner)) {
      continue
    }
    const repair =
      node.kind === 'verify' ? nodes.find((_, idx) => repairStep(idx) === node.id) : undefined
    const logs: string[] = []
    const begin = {
      status: 'active',
      startedAt: Date.now(),
      error: undefined,
      output: undefined,
      finishedAt: undefined
    } as const
    update(node.id, begin)
    if (repair) {
      update(repair.id, {
        status: 'idle',
        startedAt: undefined,
        finishedAt: undefined,
        output: undefined,
        error: undefined
      })
    }
    let result = await perform(node)
    for (
      let attempt = 1;
      !result.ok && result.checkFailed && attempt <= MAX_CHECK_REPAIRS;
      attempt++
    ) {
      signal.throwIfAborted()
      const failure = {
        command: node.instruction?.trim() || 'pnpm check:changed',
        output: result.output
      }
      logs.push(`${failure.command}\n${failure.output}`, `Repair ${attempt}/${MAX_CHECK_REPAIRS}`)
      update(node.id, { status: 'active', output: logs.join('\n\n') })
      if (repair) {
        update(repair.id, { ...begin, startedAt: Date.now(), output: logs.at(-1) })
      }
      const fixed = await perform(
        repair ?? {
          id: `${node.id}-repair`,
          kind: 'implement',
          defaultLabel: 'Fix failed checks',
          defaultDescription: 'Fix the reported failure in this workspace.',
          agent: node.agent,
          model: node.model
        },
        failure
      )
      signal.throwIfAborted()
      if (repair) {
        update(repair.id, {
          status: fixed.ok ? 'pass' : 'attention',
          finishedAt: Date.now(),
          output: fixed.output
        })
      }
      if (!fixed.ok) {
        result = fixed
        break
      }
      logs.push(fixed.output)
      result = await perform(node)
    }
    signal.throwIfAborted()
    const output = [...logs, result.output].filter(Boolean).join('\n\n')
    if (!result.ok) {
      update(node.id, { status: 'attention', finishedAt: Date.now(), output, error: result.output })
      return { index: i, output }
    }
    update(node.id, { status: 'pass', finishedAt: Date.now(), output })
    if (repair && logs.length === 0) {
      update(repair.id, { status: 'skipped', finishedAt: Date.now() })
    }
  }
  return null
}
