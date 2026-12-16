export type DirectoryItem = {
  full: string; area: string; name: string; kind: string; aliases: string[]; located: boolean; lines?: string[]
}
export type Location = DirectoryItem & { key: string; search: string[] }
// A saved or explicitly chosen value must never be re-resolved from its display label.
export type LocationInput = { value: string; mode: 'saved' | 'query' }
export const locationDisplayName = (place: Location) => place.kind === '역' ? place.name : place.full
export function locationInputText(input: LocationInput, match?: Location) {
  return input.mode === 'saved' && match?.kind === '역' ? locationDisplayName(match) : input.value
}
export const locationKey = (value: string) => value.normalize('NFKC').toLowerCase().replace(/\s+/g, '')
export function makeLocationOptions(rows: DirectoryItem[]): Location[] {
  return rows.map(row => {
    const aliases = [...new Set([row.full, ...row.aliases].map(locationKey))]
    // Numberless neighborhood names aid discovery only, never coordinate resolution.
    const family = row.name.replace(/(?:제?\d+)(?=동$)/, '')
    const search = [...aliases, locationKey(family), ...(row.lines ?? []).map(locationKey)]
    return { ...row, key: locationKey(row.full), aliases, search }
  })
}
export function matchLocation(value: string, locations: Location[]) {
  const key = locationKey(value)
  const canonical = locations.find(place => place.key === key)
  const aliases = canonical ? [canonical] : key ? locations.filter(place => place.aliases.includes(key)) : []
  return { key, match: aliases.length === 1 ? aliases[0] : undefined, aliases }
}
export function searchLocations(value: string, locations: Location[]) {
  const key = locationKey(value)
  if (!key) return locations.slice(0, 6)
  const tokens = value.trim().split(/\s+/).map(locationKey)
  const groups: Location[][] = [[], [], [], [], []]
  for (const place of locations) {
    if (place.key === key) groups[0].push(place)
    else if (place.aliases.includes(key)) groups[1].push(place)
    else if (locationKey(place.name).startsWith(key)) groups[2].push(place)
    else if (place.search.some(s => s.includes(key))) groups[3].push(place)
    else if (tokens.every(t => place.search.some(s => s.includes(t)))) groups[4].push(place)
  }
  return groups.flat()
}
export function locationSuggestions(value: string, locations: Location[]) {
  const suggestions: { place: Location; needsQualifier: boolean }[] = []
  const stations = new Map<string, typeof suggestions[number]>()
  for (const place of searchLocations(value, locations)) {
    if (place.kind === '역') {
      const key = locationKey(place.name)
      const previous = stations.get(key)
      if (previous) {
        // Name-only rows would be indistinguishable; don't guess which point the user meant.
        if (previous.place.key !== locationKey(value)) previous.needsQualifier = true
        continue
      }
      const suggestion = { place, needsQualifier: false }
      stations.set(key, suggestion)
      suggestions.push(suggestion)
    } else {
      suggestions.push({ place, needsQualifier: false })
    }
  }
  return suggestions
}
export function isAmbiguousLocation(input: LocationInput, locations: Location[]) {
  return input.mode === 'query' && matchLocation(input.value, locations).aliases.length > 1
}
export function resolveLocationInput(input: LocationInput, locations: Location[]) {
  return input.mode === 'saved' ? input.value : matchLocation(input.value, locations).match?.full ?? input.value.trim()
}
