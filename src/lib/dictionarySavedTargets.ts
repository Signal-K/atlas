// A saved object is not a dated SkyEvent or an event tag. Keep it in its own
// local scope so switching accounts cannot show someone else's observing list.
function key(scope: string): string {
  return `atlas-dictionary-targets:${scope}`
}

export function readSavedTargets(scope: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key(scope)) ?? '[]')
    return Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string'))] : []
  } catch { return [] }
}

export function toggleSavedTarget(scope: string, id: string): string[] {
  const saved = readSavedTargets(scope)
  const next = saved.includes(id) ? saved.filter(item => item !== id) : [id, ...saved]
  localStorage.setItem(key(scope), JSON.stringify(next))
  return next
}

export function isSavedTargetStorageChange(scope: string, event: StorageEvent): boolean {
  return event.key === key(scope) || event.key === null
}

// Each edit gets a unique workspace key. A removal is an ordinary false value,
// not a DELETE, so an older queued add can never resurrect it after reconnect.
export const TARGET_OP_PREFIX = 'saved-target-op:'
export type TargetOperation = { key: string; value: boolean; client_updated_at: string }
type TargetState = { latest: Record<string, TargetOperation>; pending: Record<string, TargetOperation> }
const syncKey = (scope: string) => 'atlas-dictionary-sync.v1:' + scope
const catalogIDPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,64}$/

export function targetID(op: TargetOperation): string | undefined {
  const [prefix, id, nonce, ...extra] = op.key.split(':')
  if (prefix + ':' !== TARGET_OP_PREFIX || !id || !nonce || extra.length || !catalogIDPattern.test(id)) return
  return id
}

export function newerTargetOperation(next: TargetOperation, prior?: TargetOperation): boolean {
  return !prior || next.client_updated_at > prior.client_updated_at ||
    (next.client_updated_at === prior.client_updated_at && next.key > prior.key)
}

function merge(state: TargetState, ops: TargetOperation[]): void {
  for (const op of ops) {
    const id = targetID(op)
    if (id && newerTargetOperation(op, state.latest[id])) state.latest[id] = op
  }
}

function readSync(scope: string): TargetState {
  try {
    const value = localStorage.getItem(syncKey(scope))
    if (value) {
      const state = JSON.parse(value) as TargetState
      if (state.latest && state.pending) return state
    }
  } catch { /* recover from old or unavailable storage */ }

  const state: TargetState = { latest: {}, pending: {} }
  const legacy = readSavedTargets(scope)
  for (const [index, id] of legacy.entries()) {
    if (!catalogIDPattern.test(id)) continue
    const op = {
      key: TARGET_OP_PREFIX + id + ':legacy',
      value: true,
      client_updated_at: new Date(legacy.length - index).toISOString(),
    }
    state.pending[id] = op
    merge(state, [op])
  }
  return state
}

export function readSyncedTargetIDs(scope: string): string[] {
  return Object.values(readSync(scope).latest).filter(op => op.value)
    .sort((a, b) => newerTargetOperation(a, b) ? -1 : newerTargetOperation(b, a) ? 1 : 0)
    .flatMap(op => { const id = targetID(op); return id ? [id] : [] })
}

export function changeSyncedTarget(scope: string, id: string): string[] {
  if (!catalogIDPattern.test(id)) return readSyncedTargetIDs(scope)
  const state = readSync(scope)
  const prior = state.latest[id]
  const priorTime = prior ? Date.parse(prior.client_updated_at) : 0
  const op = {
    key: TARGET_OP_PREFIX + id + ':' + crypto.randomUUID().toLowerCase(),
    value: prior?.value !== true,
    client_updated_at: new Date(Math.max(Date.now(), priorTime + 1)).toISOString(),
  }
  state.pending[id] = op
  merge(state, [op])
  localStorage.setItem(syncKey(scope), JSON.stringify(state))
  return readSyncedTargetIDs(scope)
}

type TargetTransport = {
  stillOwns: () => boolean;
  pull: () => Promise<TargetOperation[]>;
  put: (op: TargetOperation) => Promise<void>;
}
interface ActiveSync {
  promise: Promise<void>
  rerun: boolean
}
const active = new Map<string, ActiveSync>()

async function runTargetSync(scope: string, transport: TargetTransport): Promise<void> {
  const remote = await transport.pull()
  if (!transport.stillOwns()) return
  const state = readSync(scope)
  merge(state, remote)
  localStorage.setItem(syncKey(scope), JSON.stringify(state))
  const seen = new Set(remote.map(op => op.key))
  for (const [id, op] of Object.entries(state.pending)) {
    if (!transport.stillOwns()) return
    if (!seen.has(op.key) && state.latest[id]?.key === op.key) await transport.put(op)
    if (!transport.stillOwns()) return
    // Re-read after awaiting to preserve a new tap made during sync.
    const current = readSync(scope)
    if (current.pending[id]?.key === op.key) delete current.pending[id]
    localStorage.setItem(syncKey(scope), JSON.stringify(current))
  }
}

export function syncSavedTargets(scope: string, transport: TargetTransport): Promise<void> {
  if (!transport.stillOwns()) return Promise.resolve()
  const running = active.get(scope)
  if (running) {
    // A tap that lands during an in-flight pull must start another pass.
    running.rerun = true
    return running.promise
  }

  const entry: ActiveSync = { promise: Promise.resolve(), rerun: false }
  entry.promise = (async () => {
    do {
      entry.rerun = false
      await runTargetSync(scope, transport)
    } while (entry.rerun && transport.stillOwns())
  })().finally(() => { if (active.get(scope) === entry) active.delete(scope) })
  active.set(scope, entry)
  return entry.promise
}

export function isTargetSyncStorageChange(scope: string, event: StorageEvent): boolean {
  return isSavedTargetStorageChange(scope, event) || event.key === syncKey(scope)
}
