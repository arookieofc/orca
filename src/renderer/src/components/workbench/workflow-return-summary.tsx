import { useLayoutEffect, useState } from 'react'
import { ArrowRight, GitCommitHorizontal } from 'lucide-react'
import { useOrcaWindowForegroundFocused } from '@/attention/use-orca-window-foreground-focused'
import { isOrcaWindowForegroundFocused } from '@/attention/orca-window-foreground-focus'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import type { NodeRunLog, WorkflowRunRecord, WorkflowRunStore } from './workflow-run-store'

function RepairPath({ node }: { node: NodeRunLog }) {
  const t = useTranslate()
  const repair = node.repair
  if (!repair) {
    return null
  }
  const checks = {
    fixing: t('workbench.return.noRecheck', 'Not rechecked'),
    fixFailed: t('workbench.return.noRecheck', 'Not rechecked'),
    rechecking: t('workbench.return.rechecking', 'Recheck started'),
    passed: t('workbench.return.recheckPassed', 'Recheck passed'),
    checkFailed: t('workbench.return.recheckFailed', 'Recheck failed')
  }
  const stages = {
    check: t('workbench.return.checkFailed', '{{step}} failed', { step: node.label }),
    repair:
      repair.phase === 'fixFailed'
        ? t('workbench.return.fixFailed', 'Repair {{attempt}} failed', { attempt: repair.attempt })
        : t('workbench.return.repair', 'Agent repair {{attempt}}', { attempt: repair.attempt }),
    recheck: checks[repair.phase]
  }
  return (
    <ol className="grid grid-cols-3 gap-1 text-xs">
      {Object.entries(stages).map(([key, stage]) => (
        <li key={key} className="flex min-w-0 items-center gap-1">
          {key !== 'check' && (
            <ArrowRight aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
          )}
          <span className="break-words rounded-md border border-border bg-background px-2 py-1">
            {stage}
          </span>
        </li>
      ))}
    </ol>
  )
}

function describeNext(run: WorkflowRunRecord, t: Translate): string {
  const failed = run.nodes.find((n) => n.status === 'attention')
  if (run.error) {
    return failed
      ? t('workbench.return.blockedAt', 'Review the failure in {{step}} before retrying.', {
          step: failed.label
        })
      : t('workbench.return.blocked', 'Review the workflow error before retrying.')
  }
  if (run.finished) {
    return t('workbench.return.finished', 'Workflow complete. No action needed.')
  }
  if (!run.running) {
    return t('workbench.return.stopped', 'The workflow stopped.')
  }
  const active = run.nodes.findLast((n) => n.status === 'active')
  return active
    ? t('workbench.return.runningAt', '{{step}} is running. No action needed.', {
        step: active.label
      })
    : t('workbench.return.running', 'Workflow running. No action needed.')
}

export function WorkflowVisitChanges({
  before,
  returned,
  current
}: {
  before: WorkflowRunRecord | null
  returned: WorkflowRunRecord
  current: WorkflowRunRecord
}) {
  const t = useTranslate()
  if (!before || before.id !== returned.id || before === returned) {
    return null
  }
  const changed = returned.nodes.filter((n, i) => {
    const previous = before.nodes[i]
    return (
      n.status !== previous.status || n.repair !== previous.repair || n.commit !== previous.commit
    )
  })
  if (
    !changed.length &&
    before.running === returned.running &&
    before.error === returned.error &&
    before.finished === returned.finished
  ) {
    return null
  }
  const completed = changed.filter((n) => n.status === 'pass' && !n.commit)
  const previousStep = before.nodes.findLast(
    (n) => n.status === 'active' || n.status === 'attention'
  )
  return (
    <section className="min-w-0 space-y-2 rounded-lg border border-border bg-muted/40 p-3 text-sm">
      <h4 className="text-xs font-medium text-muted-foreground">
        {previousStep
          ? t('workbench.return.sinceStep', 'When you left: {{step}}', { step: previousStep.label })
          : t('workbench.return.since', 'Since your last visit')}
      </h4>
      <p className="font-medium text-foreground">{describeNext(current, t)}</p>
      {completed.length > 0 && (
        <p className="break-words text-xs text-muted-foreground">
          {t('workbench.return.completed', 'Completed: {{steps}}', {
            steps: completed.map((n) => n.label).join(' · ')
          })}
        </p>
      )}
      {changed.map((node) => {
        const live = current.nodes.find((n) => n.nodeId === node.nodeId)
        return node.commit ? (
          <p key={node.nodeId} className="flex items-baseline gap-1.5 text-xs">
            <GitCommitHorizontal
              aria-hidden="true"
              className="size-3.5 shrink-0 self-center text-muted-foreground"
            />
            {node.commit.oid && <code>{node.commit.oid.slice(0, 8)}</code>}
            <span className="min-w-0 break-words">
              {t('workbench.return.committed', 'Committed: {{subject}}', {
                subject: node.commit.subject
              })}
            </span>
          </p>
        ) : node.repair && live?.repair ? (
          <RepairPath key={node.nodeId} node={live} />
        ) : null
      })}
    </section>
  )
}

type VisitProps = { store: WorkflowRunStore; run: WorkflowRunRecord }

function VisibleVisit({ store, run }: VisitProps) {
  const [visit] = useState(() => ({ before: store.getState().lastSeen, returned: run }))
  useLayoutEffect(() => {
    if (isOrcaWindowForegroundFocused()) {
      store.setState({ lastSeen: run })
    }
  }, [run, store])
  return <WorkflowVisitChanges {...visit} current={run} />
}

export function WorkflowReturnSummary(props: VisitProps) {
  const focused = useOrcaWindowForegroundFocused(true)
  return focused ? <VisibleVisit {...props} /> : null
}
