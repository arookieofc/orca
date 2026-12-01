import type { PreloadApi } from '../../../../shared/desktop-api/api-types'
import { createFallbackProxy } from './web-fallback-api'
import { noopUnsubscribe } from './web-storage'
import { callRuntimeResult } from '../runtime/client/web-runtime-calls'
import { mapRepoPathArg } from '@/runtime/source-control/forge/runtime-repo-selector-params'
import { repoHooksCheckWakeParams } from '../../../../shared/workspace-setup/hooks/repo-hooks-check-wake'

export function createRuntimeNamespaceApi(prefix: string): never {
  const api = createFallbackProxy([prefix], (path, args) => {
    const name = path.at(-1) ?? ''
    // Why noop: on* members are event subscriptions with no RPC method; runtime events arrive via the event-stream bridge.
    if (name.startsWith('on')) {
      return noopUnsubscribe
    }
    return callRuntimeResult(`${prefix}.${name}`, mapRuntimeNamespaceArg(prefix, args[0]))
  })
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the proxy forwards every member as a prefix.* RPC call, so it satisfies any namespace type at runtime.
  return api as never
}

export function createHooksApi(): NonNullable<Partial<PreloadApi>['hooks']> {
  return {
    check: async ({ repoId, background, createSource }) =>
      callRuntimeResult('repo.hooksCheck', {
        repo: repoId,
        ...repoHooksCheckWakeParams(background),
        ...(createSource ? { createSource } : {})
      }),
    inspectSetupScriptImports: async ({ repoId }) =>
      callRuntimeResult('repo.setupScriptImports', { repo: repoId }),
    readIssueCommand: async ({ repoId, wakeWslDistro }) =>
      callRuntimeResult('repo.issueCommandRead', {
        repo: repoId,
        ...(wakeWslDistro ? { wakeWslDistro } : {})
      }),
    writeIssueCommand: async ({ repoId, content, wakeWslDistro }) => {
      await callRuntimeResult('repo.issueCommandWrite', {
        repo: repoId,
        content,
        ...(wakeWslDistro ? { wakeWslDistro } : {})
      })
    }
  }
}

export function mapRuntimeNamespaceArg(prefix: string, args: unknown): unknown {
  if (prefix !== 'hostedReview') {
    return args
  }
  return mapRepoPathArg(args)
}
