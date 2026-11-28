import * as z from 'zod'
import {
  OptionalBoolean,
  OptionalPositiveInt,
  OptionalString,
  requiredNumber,
  requiredString
} from '../rpc-param-primitives'

export const SshTargetGeneration = requiredNumber('Missing SSH target generation').refine(
  (value) => Number.isSafeInteger(value) && value >= 1,
  { message: 'Invalid SSH target generation' }
)

export const OwnedSshSelector = z.object({
  kind: z.literal('ssh'),
  targetId: requiredString('Missing SSH target id'),
  targetGeneration: SshTargetGeneration
})

/** Orphan is accepted here, unlike a destination: a record with no executable host is still deletable. */
export const OwnerPreconditionSelector = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('self') }),
  OwnedSshSelector,
  z.object({ kind: z.literal('orphan') })
])

export const DestinationSelector = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('self') }),
  OwnedSshSelector
])

export const ExpectedOwner = z.object({ selector: OwnerPreconditionSelector }).optional()

export const Destination = z.object({ selector: DestinationSelector }).optional()

export const ListScopeSelector = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('self') }),
  z.object({
    kind: z.literal('ssh'),
    targetId: requiredString('Missing SSH target id'),
    expectedTargetGeneration: SshTargetGeneration
  }),
  z.object({ kind: z.literal('orphan') })
])

/** An omitted selector is the legacy request; old clients keep the authority's complete list. */
export const AutomationList = z.object({ selector: ListScopeSelector.optional() })

export const AutomationId = z.object({
  id: requiredString('Missing automation id'),
  expectedOwner: ExpectedOwner
})

export const AutomationRuns = z.object({
  automationId: OptionalString,
  expectedOwner: ExpectedOwner,
  limit: OptionalPositiveInt,
  cursor: OptionalString,
  /** Reply with a byte-bounded page of rows whose output is cut to a preview. */
  preview: OptionalBoolean,
  /** Reply with this one full run as `{ run }`; requires `automationId`. */
  runId: OptionalString
})

export const AutomationPrecheckRequest = z.object({
  automationId: requiredString('Missing automation id'),
  runId: requiredString('Missing automation run id')
})

const AutomationRunStatus = z.enum([
  'pending',
  'dispatching',
  'dispatched',
  'completed',
  'skipped_precheck',
  'skipped_missed',
  'skipped_unavailable',
  'skipped_needs_interactive_auth',
  'dispatch_failed'
])

const AutomationPrecheckResult = z.object({
  command: z.string(),
  exitCode: z.number().int().nullable(),
  timedOut: z.boolean(),
  durationMs: z.number().finite(),
  stdout: z.string(),
  stderr: z.string(),
  stdoutTruncated: z.boolean(),
  stderrTruncated: z.boolean(),
  error: z.string().nullable(),
  startedAt: z.number().finite(),
  completedAt: z.number().finite()
})

const AutomationRunOutputSnapshot = z.object({
  format: z.literal('plain_text'),
  content: z.string(),
  capturedAt: z.number().finite(),
  truncated: z.boolean()
})

const AutomationRunUsage = z.object({
  status: z.enum(['known', 'unavailable']),
  provider: z.enum(['claude', 'codex']).nullable(),
  model: z.string().nullable(),
  inputTokens: z.number().int().nullable(),
  outputTokens: z.number().int().nullable(),
  cacheReadTokens: z.number().int().nullable(),
  cacheWriteTokens: z.number().int().nullable(),
  reasoningOutputTokens: z.number().int().nullable(),
  totalTokens: z.number().int().nullable(),
  estimatedCostUsd: z.number().nullable(),
  estimatedCostSource: z.literal('api_equivalent').nullable(),
  providerSessionId: z.string().nullable(),
  attribution: z.literal('provider_session_time_window').nullable(),
  collectedAt: z.number().finite(),
  unavailableReason: z
    .enum([
      'run_not_finished',
      'provider_unsupported',
      'remote_usage_unavailable',
      'usage_not_enabled',
      'scan_failed',
      'no_matching_session',
      'ambiguous_session'
    ])
    .nullable(),
  unavailableMessage: z.string().nullable()
})

export const AutomationDispatchResult = z.object({
  runId: requiredString('Missing automation run id'),
  status: AutomationRunStatus,
  workspaceId: z.string().nullable().optional(),
  workspaceDisplayName: z.string().nullable().optional(),
  terminalSessionId: z.string().nullable().optional(),
  terminalPaneKey: z.string().nullable().optional(),
  terminalPtyId: z.string().nullable().optional(),
  outputSnapshot: AutomationRunOutputSnapshot.nullable().optional(),
  precheckResult: AutomationPrecheckResult.nullable().optional(),
  usage: AutomationRunUsage.nullable().optional(),
  error: z.string().nullable().optional()
})
