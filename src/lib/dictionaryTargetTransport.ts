import { pb } from './pocketbase'
import { TARGET_OP_PREFIX, type TargetOperation } from './dictionarySavedTargets'

export function dictionaryTargetTransport(account: string) {
  const token = pb.authStore.token
  const stillOwns = () => pb.authStore.isValid && pb.authStore.record?.id === account && pb.authStore.token === token
  const collection = pb.collection('atlas_workspace_state')
  return {
    stillOwns,
    async pull(): Promise<TargetOperation[]> {
      const records = await collection.getFullList({
        filter: pb.filter('user = {:user} && key ~ {:prefix}', { user: account, prefix: TARGET_OP_PREFIX }),
        fields: 'key,value,client_updated_at', requestKey: null,
      })
      return records.flatMap(row => typeof row.key === 'string' && row.key.startsWith(TARGET_OP_PREFIX) &&
        typeof row.value === 'boolean' && typeof row.client_updated_at === 'string' && Number.isFinite(Date.parse(row.client_updated_at))
        ? [{ key: row.key, value: row.value, client_updated_at: row.client_updated_at }] : [])
    },
    async put(op: TargetOperation): Promise<void> {
      if (!stillOwns()) return
      try {
        await collection.create({ user: account, ...op }, { requestKey: null })
      } catch (error) {
        if (!stillOwns()) throw error
        // A concurrent bootstrap or a lost response may leave this immutable key already present.
        const found = await collection.getFirstListItem(pb.filter('user = {:user} && key = {:key}', { user: account, key: op.key }), { requestKey: null }).catch(() => { throw error })
        if (found.value !== op.value) throw error
      }
    },
  }
}
