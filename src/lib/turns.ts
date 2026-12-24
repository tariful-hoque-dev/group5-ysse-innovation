/**
 * Runs a job one at a time. Calls that come while it runs share one more run after it, so the last picture is never older than the last call.
 * Without this a slow database gets a second question before it has answered the first, and becomes slower with each one.
 */
export function oneAtATime(job: () => Promise<void>): () => Promise<void> {
  let now: Promise<void> | null = null, next: Promise<void> | null = null
  const run = (): Promise<void> => {
    if (!now) return (now = job().finally(() => { now = null }))
    return (next ??= now.catch(() => {}).then(() => { next = null; return run() }))
  }
  return run
}
/** How long a page waits for the whole picture before it says that there is no connection. */
export const LOAD_MS = 20000
