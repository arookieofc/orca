/** Isolates try/finally pending-state transitions at module scope for React Compiler compatibility. */
export async function runWithPendingState(
  setPending: (pending: boolean) => void,
  task: () => Promise<void>
): Promise<void> {
  setPending(true)
  try {
    await task()
  } finally {
    setPending(false)
  }
}

/** Isolates arbitrary try/finally teardown at module scope for React Compiler compatibility. */
export async function runWithFinally(
  task: () => Promise<void>,
  onFinally: () => void
): Promise<void> {
  try {
    await task()
  } finally {
    onFinally()
  }
}
