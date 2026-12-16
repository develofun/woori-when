import { makeLocationOptions, type DirectoryItem, type Location } from './locationSearch'
import type { LocationIndex } from './recommend'
export type Directory = { locations: Location[]; index: LocationIndex }
let loading: Promise<Directory> | undefined
export function loadDirectory() {
  return loading ??= fetch(import.meta.env.BASE_URL + 'data/directory.json').then(async response => {
    if (!response.ok) throw Error('위치 목록을 불러오지 못했어요.')
    const data: { locations: DirectoryItem[]; index: LocationIndex } = await response.json()
    return { locations: makeLocationOptions(data.locations), index: data.index }
  }).catch(error => { loading = undefined; throw error })
}
