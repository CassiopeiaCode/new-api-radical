/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Check,
  Copy,
  RefreshCw,
  Search,
  Terminal,
  X,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SectionPageLayout } from '@/components/layout'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'

type RecentCall = {
  id: number
  created_at: string
  user_id: number
  channel_id?: number
  model_name?: string
  method: string
  path: string
  request?: { headers?: Record<string, string>; body?: string }
  response?: { status_code: number; body?: string }
  stream?: { chunks?: string[]; aggregated_text?: string }
  error?: { message?: string; type?: string; code?: string; status?: number }
}

type StatusFilter = 'all' | 'ok' | 'error'

function getStatusCode(item: RecentCall): number | undefined {
  return item.error?.status || item.response?.status_code
}

function getStatusBadgeClass(status?: number): string {
  if (!status) return 'bg-muted text-muted-foreground border-transparent'
  if (status >= 200 && status < 300) {
    return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
  }
  if (status >= 400 && status < 500) {
    return 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30'
  }
  if (status >= 500) {
    return 'bg-destructive/15 text-destructive border-destructive/30'
  }
  return 'bg-secondary text-secondary-foreground border-transparent'
}

function formatTime(value?: string): string {
  if (!value) return '-'
  const parsed = Date.parse(value)
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toLocaleTimeString()
  }
  return value
}

function prettyBody(raw?: string): string {
  if (!raw) return ''
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
}

export function RecentCalls() {
  const { t } = useTranslation()
  const [items, setItems] = useState<RecentCall[]>([])
  const [selected, setSelected] = useState<RecentCall | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [detailTab, setDetailTab] = useState('raw')
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const result = await api.get('/api/debug/recent_calls?limit=100')
      setItems(result.data?.data ?? [])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const detail = async (id: number) => {
    setSelectedId(id)
    setDetailLoading(true)
    try {
      const result = await api.get(`/api/debug/recent_calls/${id}`)
      setSelected(result.data?.data ?? null)
    } finally {
      setDetailLoading(false)
    }
  }

  const filteredItems = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return items.filter((item) => {
      const status = getStatusCode(item)
      if (statusFilter === 'ok' && (!status || status < 200 || status >= 300)) {
        return false
      }
      if (statusFilter === 'error' && (!status || status < 400)) {
        return false
      }
      if (!q) return true
      return (
        String(item.id).includes(q) ||
        String(item.user_id).includes(q) ||
        String(item.channel_id ?? '').includes(q) ||
        (item.model_name ?? '').toLowerCase().includes(q) ||
        item.path.toLowerCase().includes(q) ||
        String(status ?? '').includes(q)
      )
    })
  }, [items, keyword, statusFilter])

  const copyRawJson = async () => {
    if (!selected) return
    try {
      await navigator.clipboard.writeText(JSON.stringify(selected, null, 2))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // Ignore clipboard errors in non-HTTPS contexts
    }
  }

  const selectedStatus = selected ? getStatusCode(selected) : undefined

  return (
    <SectionPageLayout fixedContent>
      <SectionPageLayout.Title>{t('Recent Calls')}</SectionPageLayout.Title>
      <SectionPageLayout.Actions>
        <div className='relative w-64'>
          <Search className='text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2' />
          <Input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={t('Filter ID, model, path, user...')}
            className='pr-8 pl-8'
          />
          {keyword && (
            <button
              type='button'
              onClick={() => setKeyword('')}
              className='text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2'
              aria-label={t('Clear')}
            >
              <X className='h-3.5 w-3.5' />
            </button>
          )}
        </div>
        <div className='bg-muted flex items-center rounded-md p-0.5 text-xs'>
          {(
            [
              ['all', t('All')],
              ['ok', '2xx'],
              ['error', t('Errors')],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type='button'
              onClick={() => setStatusFilter(value)}
              className={cn(
                'rounded px-2.5 py-1 font-medium transition-colors',
                statusFilter === value
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <Button
          variant='outline'
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCw
            className={`mr-1.5 h-4 w-4 ${loading ? 'animate-spin' : ''}`}
          />
          {loading ? t('Loading...') : t('Refresh')}
        </Button>
      </SectionPageLayout.Actions>

      <SectionPageLayout.Content>
        <div className='grid h-full min-h-0 gap-4 overflow-hidden lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]'>
          <div className='bg-card flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border'>
            <div className='bg-muted/30 flex shrink-0 items-center justify-between border-b px-3 py-2 text-xs'>
              <span className='text-muted-foreground font-medium'>
                {filteredItems.length} / {items.length} {t('calls')}
              </span>
              <span className='text-muted-foreground'>
                {t('Click a row to inspect')}
              </span>
            </div>
            <div className='min-h-0 flex-1 overflow-auto'>
              <Table className='min-w-[640px]'>
                <TableHeader className='bg-muted/50 sticky top-0 z-10'>
                  <TableRow>
                    <TableHead className='w-16'>ID</TableHead>
                    <TableHead className='w-20'>{t('Status')}</TableHead>
                    <TableHead className='w-44'>{t('Model')}</TableHead>
                    <TableHead>{t('Path')}</TableHead>
                    <TableHead className='w-24 text-right'>
                      {t('Time')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading && items.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className='text-muted-foreground h-32 text-center'
                      >
                        {t('Loading...')}
                      </TableCell>
                    </TableRow>
                  ) : filteredItems.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className='text-muted-foreground h-32 text-center'
                      >
                        {t('No matching calls')}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredItems.map((item) => {
                      const status = getStatusCode(item)
                      const isSelected = selectedId === item.id
                      return (
                        <TableRow
                          key={item.id}
                          onClick={() => void detail(item.id)}
                          className={cn(
                            'cursor-pointer transition-colors',
                            isSelected && 'bg-primary/10 hover:bg-primary/15'
                          )}
                        >
                          <TableCell className='font-mono text-xs tabular-nums'>
                            #{item.id}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant='outline'
                              className={cn(
                                'font-mono text-xs tabular-nums',
                                getStatusBadgeClass(status)
                              )}
                            >
                              {status ?? '-'}
                            </Badge>
                          </TableCell>
                          <TableCell className='max-w-44'>
                            <div
                              className='truncate text-xs font-medium'
                              title={item.model_name || '-'}
                            >
                              {item.model_name || '-'}
                            </div>
                            <div className='text-muted-foreground flex items-center gap-1.5 text-[11px] tabular-nums'>
                              <span>U:{item.user_id}</span>
                              {item.channel_id ? (
                                <span>CH:#{item.channel_id}</span>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell className='max-w-64'>
                            <div className='flex items-center gap-1.5'>
                              <Badge
                                variant='secondary'
                                className='px-1.5 py-0 font-mono text-[10px]'
                              >
                                {item.method}
                              </Badge>
                              <span
                                className='truncate font-mono text-xs'
                                title={item.path}
                              >
                                {item.path}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className='text-muted-foreground text-right font-mono text-xs tabular-nums'>
                            {formatTime(item.created_at)}
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          <div className='bg-card flex min-h-48 min-w-0 flex-col overflow-hidden rounded-lg border'>
            {!selected && !detailLoading ? (
              <div className='text-muted-foreground flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm'>
                <Terminal className='h-8 w-8 opacity-40' />
                <p className='max-w-sm'>
                  {t(
                    'Select a call to inspect its sanitized request, response, stream chunks and error.'
                  )}
                </p>
              </div>
            ) : detailLoading ? (
              <div className='text-muted-foreground flex flex-1 items-center justify-center p-6 text-sm'>
                {t('Loading...')}
              </div>
            ) : selected ? (
              <>
                <div className='bg-muted/30 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2'>
                  <div className='flex min-w-0 flex-wrap items-center gap-1.5'>
                    <Badge variant='outline' className='font-mono text-xs'>
                      #{selected.id}
                    </Badge>
                    <Badge
                      variant='outline'
                      className={cn(
                        'font-mono text-xs',
                        getStatusBadgeClass(selectedStatus)
                      )}
                    >
                      {selectedStatus ?? '-'}
                    </Badge>
                    <Badge variant='secondary' className='font-mono text-xs'>
                      {selected.method}
                    </Badge>
                    <span
                      className='truncate font-mono text-xs font-medium'
                      title={selected.path}
                    >
                      {selected.path}
                    </span>
                  </div>
                  <Button
                    size='sm'
                    variant='outline'
                    onClick={() => void copyRawJson()}
                    className='h-7 px-2 text-xs'
                  >
                    {copied ? (
                      <>
                        <Check className='mr-1 h-3.5 w-3.5 text-emerald-500' />
                        {t('Copied')}
                      </>
                    ) : (
                      <>
                        <Copy className='mr-1 h-3.5 w-3.5' />
                        {t('Copy JSON')}
                      </>
                    )}
                  </Button>
                </div>

                <div className='text-muted-foreground flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b px-3 py-1.5 text-xs'>
                  <span>
                    {t('Model')}:{' '}
                    <strong className='text-foreground font-mono'>
                      {selected.model_name || '-'}
                    </strong>
                  </span>
                  <span>
                    {t('User')}:{' '}
                    <strong className='text-foreground tabular-nums'>
                      {selected.user_id}
                    </strong>
                  </span>
                  {selected.channel_id ? (
                    <span>
                      {t('Channel')}:{' '}
                      <strong className='text-foreground tabular-nums'>
                        #{selected.channel_id}
                      </strong>
                    </span>
                  ) : null}
                  <span>{formatTime(selected.created_at)}</span>
                </div>

                {selected.error && (
                  <div className='bg-destructive/10 text-destructive flex shrink-0 items-start gap-2 border-b px-3 py-2 text-xs'>
                    <AlertCircle className='mt-0.5 h-4 w-4 shrink-0' />
                    <div className='min-w-0 break-words'>
                      <span className='font-semibold'>
                        {selected.error.type || 'Error'}
                        {selected.error.code ? ` (${selected.error.code})` : ''}
                        :{' '}
                      </span>
                      <span>{selected.error.message}</span>
                    </div>
                  </div>
                )}

                <Tabs
                  value={detailTab}
                  onValueChange={(value) => setDetailTab(String(value))}
                  className='flex min-h-0 flex-1 flex-col gap-0'
                >
                  <div className='shrink-0 border-b px-3 py-1.5'>
                    <TabsList className='h-7'>
                      <TabsTrigger value='raw' className='text-xs'>
                        {t('JSON')}
                      </TabsTrigger>
                      <TabsTrigger value='request' className='text-xs'>
                        {t('Request')}
                      </TabsTrigger>
                      <TabsTrigger value='response' className='text-xs'>
                        {t('Response')}
                      </TabsTrigger>
                    </TabsList>
                  </div>

                  <TabsContent
                    value='raw'
                    className='mt-0 min-h-0 flex-1 overflow-hidden'
                  >
                    <pre className='bg-muted/40 h-full w-full overflow-auto p-3 font-mono text-xs leading-relaxed whitespace-pre'>
                      {JSON.stringify(selected, null, 2)}
                    </pre>
                  </TabsContent>

                  <TabsContent
                    value='request'
                    className='mt-0 flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3'
                  >
                    {selected.request?.headers &&
                      Object.keys(selected.request.headers).length > 0 && (
                        <div>
                          <div className='text-muted-foreground mb-1.5 text-xs font-semibold uppercase'>
                            {t('Headers')}
                          </div>
                          <div className='overflow-auto rounded-md border'>
                            <Table>
                              <TableBody>
                                {Object.entries(selected.request.headers).map(
                                  ([key, val]) => (
                                    <TableRow key={key}>
                                      <TableCell className='w-44 py-1.5 font-mono text-xs font-medium'>
                                        {key}
                                      </TableCell>
                                      <TableCell className='py-1.5 font-mono text-xs break-all'>
                                        {val}
                                      </TableCell>
                                    </TableRow>
                                  )
                                )}
                              </TableBody>
                            </Table>
                          </div>
                        </div>
                      )}
                    <div className='flex min-h-0 flex-1 flex-col'>
                      <div className='text-muted-foreground mb-1.5 text-xs font-semibold uppercase'>
                        {t('Body')}
                      </div>
                      <pre className='bg-muted/50 min-h-32 flex-1 overflow-auto rounded-md border p-3 font-mono text-xs leading-relaxed whitespace-pre'>
                        {prettyBody(selected.request?.body) || t('(empty)')}
                      </pre>
                    </div>
                  </TabsContent>

                  <TabsContent
                    value='response'
                    className='mt-0 flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3'
                  >
                    {selected.stream?.aggregated_text && (
                      <div>
                        <div className='text-muted-foreground mb-1.5 text-xs font-semibold uppercase'>
                          {t('Aggregated Stream Text')}
                        </div>
                        <pre className='bg-muted/50 max-h-64 overflow-auto rounded-md border p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap'>
                          {selected.stream.aggregated_text}
                        </pre>
                      </div>
                    )}
                    {selected.response?.body && (
                      <div>
                        <div className='text-muted-foreground mb-1.5 text-xs font-semibold uppercase'>
                          {t('Response Body')}
                        </div>
                        <pre className='bg-muted/50 max-h-96 overflow-auto rounded-md border p-3 font-mono text-xs leading-relaxed whitespace-pre'>
                          {prettyBody(selected.response.body)}
                        </pre>
                      </div>
                    )}
                    {selected.stream?.chunks &&
                      selected.stream.chunks.length > 0 && (
                        <div>
                          <div className='text-muted-foreground mb-1.5 text-xs font-semibold uppercase'>
                            {t('Stream Chunks')} ({selected.stream.chunks.length})
                          </div>
                          <pre className='bg-muted/50 max-h-80 overflow-auto rounded-md border p-3 font-mono text-xs leading-relaxed whitespace-pre'>
                            {selected.stream.chunks.join('\n')}
                          </pre>
                        </div>
                      )}
                    {!selected.stream?.aggregated_text &&
                      !selected.response?.body &&
                      !(selected.stream?.chunks?.length) && (
                        <div className='text-muted-foreground py-8 text-center text-xs'>
                          {t('(empty)')}
                        </div>
                      )}
                  </TabsContent>
                </Tabs>
              </>
            ) : null}
          </div>
        </div>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
