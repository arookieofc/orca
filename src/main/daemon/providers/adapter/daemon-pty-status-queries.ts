import type { DeveloperPermissionStatus } from '../../../../shared/app-lifecycle/permissions/developer-permissions-types'
import type {
  DaemonAsyncIoHealth,
  DaemonAsyncIoStatus
} from '../../../../shared/terminal/daemon/daemon-async-io-health'
import type { DaemonEndpointIdentity } from '../../protocol/daemon-hello-protocol'
import { sameEndpointIdentity } from '../../endpoint/identity/daemon-endpoint-incarnation'
import { isUnknownRequestTypeError } from '../../endpoint/identity/daemon-endpoint-errors'
import { observeDaemonAsyncIoHealth } from '../../observability/daemon-async-io-telemetry-event'

export function parseAsyncIoHealthReply(
  health: unknown,
  requestedIdentity: DaemonEndpointIdentity | null,
  currentIdentity: DaemonEndpointIdentity | null,
  protocolVersion: number
): DaemonAsyncIoStatus {
  if (
    health &&
    typeof health === 'object' &&
    'state' in health &&
    (health.state === 'healthy' || health.state === 'stalled') &&
    'pendingMs' in health &&
    typeof health.pendingMs === 'number' &&
    Number.isFinite(health.pendingMs) &&
    health.pendingMs >= 0
  ) {
    const result: DaemonAsyncIoHealth = { state: health.state, pendingMs: health.pendingMs }
    // A reply that crossed a reconnect cannot be attributed to either incarnation.
    if (
      requestedIdentity &&
      currentIdentity &&
      sameEndpointIdentity(requestedIdentity, currentIdentity)
    ) {
      observeDaemonAsyncIoHealth(requestedIdentity, protocolVersion, result)
    }
    return result
  }
  return { state: 'unverifiable' }
}

export function classifyAsyncIoHealthError(error: unknown): DaemonAsyncIoStatus {
  return isUnknownRequestTypeError(error) ? { state: 'unsupported' } : { state: 'unverifiable' }
}

export function parseFullDiskAccessReply(result: unknown): DeveloperPermissionStatus {
  if (result && typeof result === 'object' && 'status' in result) {
    const { status } = result
    if (status === 'granted' || status === 'denied' || status === 'unsupported') {
      return status
    }
  }
  return 'unknown'
}
