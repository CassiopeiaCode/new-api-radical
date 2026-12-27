/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/

import type { PerfModelSummary } from '@/features/performance-metrics/types'

/** Rank by 24h success percentage × (50 + tokens/second) / (5 + latency in ms). */
export function sortModelsByRecommendation<T extends { model_name: string }>(
  models: T[],
  metrics: PerfModelSummary[],
  population: T[] = models
): T[] {
  const byName = new Map(metrics.map((metric) => [metric.model_name, metric]))
  const values = new Map<string, (number | undefined)[]>()
  const sums = [0, 0, 0]
  const counts = [0, 0, 0]
  for (const model of population) {
    const metric = byName.get(model.model_name)
    const raw = [
      metric?.health_trends?.last_24h,
      metric?.avg_tps,
      metric?.avg_latency_ms,
    ]
    const valid = raw.map((value, index) => {
      if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
      if (index === 0 ? value < 0 || value > 100 : value <= 0) return undefined
      sums[index] += value
      counts[index] += 1
      return value
    })
    values.set(model.model_name, valid)
  }
  // Entirely unknown metrics contribute neutrally; keep the divisor positive.
  const averages = sums.map((sum, index) =>
    counts[index] > 0 ? sum / counts[index] : Number(index === 2)
  )
  const scores = new Map<string, number>()
  for (const model of models) {
    const value = values.get(model.model_name) ?? []
    scores.set(
      model.model_name,
      ((value[0] ?? averages[0]) *
        (50 + (value[1] ?? averages[1]))) /
        (5 + (value[2] ?? averages[2]))
    )
  }
  return [...models].sort(
    (a, b) =>
      (scores.get(b.model_name) ?? 0) - (scores.get(a.model_name) ?? 0) ||
      a.model_name.localeCompare(b.model_name)
  )
}
