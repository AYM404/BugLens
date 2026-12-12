export const activeKey = 'codetrace:active'
const prefix = 'codetrace:profile:'
export const uid = () =>
  globalThis.crypto?.randomUUID?.() ||
  Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
export function emptyProject(profile = 'My workspace', key = uid()) {
  return { key, profile, data: [], tasks: {} }
}
export function loadProject(storage, id) {
  try {
    storage = storage || window.localStorage
    const key = id || storage.getItem(activeKey)
    const item = key && JSON.parse(storage.getItem(prefix + key))
    if (item?.key === key && Array.isArray(item.data) && !item.sample)
      return item
    if (id) return emptyProject()
    const old = JSON.parse(storage.getItem('codetrace'))
    if (old?.sample === true) storage.removeItem('codetrace')
    if (old && !old.sample && Array.isArray(old.data)) {
      const migrated = { ...old, key: uid() }
      storeProject(migrated, storage)
      storage.removeItem('codetrace')
      return migrated
    }
  } catch {}
  return emptyProject()
}
export function storeProject(project, storage = window.localStorage) {
  storage.setItem(prefix + project.key, JSON.stringify(project))
  storage.setItem(activeKey, project.key)
}
export function listProfiles(storage) {
  const profiles = []
  try {
    storage = storage || window.localStorage
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i)
      if (!key?.startsWith(prefix)) continue
      const item = JSON.parse(storage.getItem(key))
      if (item?.key && key === prefix + item.key)
        profiles.push({ key: item.key, name: item.profile })
    }
  } catch {}
  return profiles
}
function fingerprint(row) {
  if (row.id?.startsWith('cf-')) return row.id
  return JSON.stringify([
    row.date,
    row.contest || '',
    row.problem,
    row.verdict,
    row.minute ?? null,
    row.submissionId || '',
  ])
}
export function mergeHistory(project, incoming) {
  const seen = new Map()
  for (const x of project.data) {
    const key = fingerprint(x)
    seen.set(key, (seen.get(key) || 0) + 1)
  }
  const batch = uid(),
    more = []
  for (const x of incoming.data) {
    const key = fingerprint(x)
    if (seen.get(key)) {
      seen.set(key, seen.get(key) - 1)
      continue
    }
    more.push({
      ...x,
      id: x.id?.startsWith('cf-') ? x.id : batch + '-' + more.length,
    })
  }
  const profile =
    project.profile === 'My workspace' && incoming.profile?.startsWith('@')
      ? incoming.profile
      : project.profile
  return { ...project, profile, data: [...project.data, ...more] }
}
