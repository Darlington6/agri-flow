import type { SetupOptions } from '@/lib/apiClient'

/** Only a field agent's regions to choose from, where the country has a list (none assigned: all). */
export function inAreas(options: SetupOptions, areas: string[]): SetupOptions {
  if (!areas.length || !options.regions) return options
  return { ...options, regions: options.regions.filter((r) => areas.includes(r.name)) }
}
