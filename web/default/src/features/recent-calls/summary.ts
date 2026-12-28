export function summarizeRequest(raw?: string): {
  messages: string[]
  references: { value: string; count: number }[]
} {
  if (!raw) return { messages: [], references: [] }
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    body = raw
  }
  const strings: string[] = []
  const messages: string[] = []
  const visit = (value: unknown): void => {
    if (typeof value === 'string') {
      strings.push(value)
      return
    }
    if (Array.isArray(value)) {
      value.forEach(visit)
      return
    }
    if (!value || typeof value !== 'object') return
    const record = value as Record<string, unknown>
    if (record.role === 'user') {
      const content = record.content ?? record.parts
      const parts: string[] = []
      const text = (part: unknown): void => {
        if (typeof part === 'string') parts.push(part)
        else if (Array.isArray(part)) part.forEach(text)
        else if (part && typeof part === 'object') {
          const block = part as Record<string, unknown>
          if (typeof block.text === 'string') parts.push(block.text)
        }
      }
      text(content)
      messages.push([...parts.join('\n')].slice(0, 100).join(''))
    }
    Object.values(record).forEach(visit)
  }
  visit(body)
  const counts = new Map<string, number>()
  // Match URLs first so their path segments are not listed as local files.
  const pattern =
    /https?:\/\/[^\s<>"'`]+|[A-Za-z]:[\\/][^\s<>"'`|]+|\\\\[^\s<>"'`|]+|(?:~\/|\/)[\w.@~+-]+(?:\/[^\s<>"'`|,;:()[\]{}]+)*/g
  for (const value of strings) {
    for (const match of value.matchAll(pattern)) {
      const reference = match[0].replace(/[.,;!?\])}]+$/, '')
      if (
        reference.startsWith('/') &&
        reference.split('/').filter(Boolean).length < 2
      ) {
        continue
      }
      if (
        /^[A-Za-z]:[\\/]/.test(reference) &&
        reference.slice(3).split(/[\\/]/).filter(Boolean).length < 2
      ) {
        continue
      }
      counts.set(reference, (counts.get(reference) ?? 0) + 1)
    }
  }
  const references = [...counts]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
  return { messages: messages.slice(-5), references }
}
