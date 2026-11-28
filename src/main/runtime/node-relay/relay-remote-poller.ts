import type { RelayChainRun } from '../../../shared/node-relay/node-relay-types'

function hasActiveRemoteChains(chains: readonly RelayChainRun[]): boolean {
  return chains.some((chain) => {
    const last = chain.history.at(-1)
    return chain.status === 'running' && last?.status === 'running' && last.executor === 'remote-mq'
  })
}

/** Adaptive timeout poller that backs off on failures and stops whenever no remote-mq hop is running. */
export class RelayRemotePoller {
  private timer: ReturnType<typeof setTimeout> | null = null
  private failureCount = 0

  constructor(
    private readonly getBaseIntervalMs: () => number,
    private readonly readChains: () => readonly RelayChainRun[],
    private readonly onTick: () => Promise<void>
  ) {}

  clear(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }

  reset(): void {
    this.failureCount = 0
    this.clear()
    this.sync()
  }

  sync(): void {
    if (!hasActiveRemoteChains(this.readChains())) {
      this.failureCount = 0
      this.clear()
      return
    }
    if (this.timer) {
      return
    }
    const baseMs = this.getBaseIntervalMs()
    const delayMs = Math.min(30_000, baseMs * 2 ** Math.min(this.failureCount, 4))
    this.timer = setTimeout(() => {
      this.timer = null
      void this.onTick()
        .then(() => {
          this.failureCount = 0
        })
        .catch(() => {
          this.failureCount += 1
        })
        .finally(() => {
          this.sync()
        })
    }, delayMs)
  }
}
