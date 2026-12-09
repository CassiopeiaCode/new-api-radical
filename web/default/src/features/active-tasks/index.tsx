/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, Gauge, RefreshCw, Search, Users, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SectionPageLayout } from '@/components/layout'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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

type RankRow = {
  user_id: number
  username: string
  active_slots: number
}

type Stats = {
  global_active_slots: number
  global_limit: number
  user_limit: number
  window_seconds: number
  active_users: number
  rank: RankRow[]
}

type HistoryRow = {
  id: number
  created_at: number
  user_id: number
  username: string
  active_slots: number
  global_active_slots: number
}

const ACTIVITY_WINDOWS = [30, 60, 300, 600, 1800, 3600] as const

function formatActivityWindow(seconds: number): string {
  if (seconds < 60) return `${seconds}s`
  if (seconds < 3600) return `${seconds / 60}m`
  return `${seconds / 3600}h`
}

function normalizeDateLocale(language: string): string | undefined {
  const compact = language.replace(/[-_]/g, '').toLowerCase()
  const candidate =
    compact === 'zhcn' || compact === 'zh'
      ? 'zh-CN'
      : compact === 'zhtw'
        ? 'zh-TW'
        : language.replace('_', '-')
  try {
    return Intl.getCanonicalLocales(candidate)[0]
  } catch {
    return undefined
  }
}

function getUtilizationBarColor(percent: number): string {
  if (percent >= 90) return 'bg-destructive'
  if (percent >= 70) return 'bg-amber-500'
  return 'bg-emerald-500'
}

export function ActiveTasks() {
  const { i18n, t } = useTranslation()
  const [stats, setStats] = useState<Stats | null>(null)
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [loading, setLoading] = useState(false)
  const [windowSeconds, setWindowSeconds] = useState<number>(30)
  const [activeTab, setActiveTab] = useState('current')
  const [keyword, setKeyword] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [statsResponse, historyResponse] = await Promise.all([
        api.get('/api/active-task/stats', {
          params: { window: windowSeconds, limit: 200 },
        }),
        api.get('/api/active-task/history?p=1&page_size=100'),
      ])
      setStats(statsResponse.data?.data ?? null)
      setHistory(historyResponse.data?.data?.items ?? [])
    } finally {
      setLoading(false)
    }
  }, [windowSeconds])

  useEffect(() => {
    void load()
  }, [load])

  const filteredRank = useMemo(() => {
    const rows = stats?.rank ?? []
    const q = keyword.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(
      (r) =>
        (r.username ?? '').toLowerCase().includes(q) ||
        String(r.user_id).includes(q)
    )
  }, [stats, keyword])

  const filteredHistory = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    if (!q) return history
    return history.filter(
      (r) =>
        (r.username ?? '').toLowerCase().includes(q) ||
        String(r.user_id).includes(q)
    )
  }, [history, keyword])

  const globalSlots = stats?.global_active_slots ?? 0
  const globalLimit = stats?.global_limit ?? 0
  const userLimit = stats?.user_limit ?? 0
  const globalPercent =
    globalLimit > 0 ? Math.min(100, Math.round((globalSlots / globalLimit) * 100)) : 0
  const dateLocale = normalizeDateLocale(i18n.language)

  return (
    <SectionPageLayout fixedContent>
      <SectionPageLayout.Title>{t('Active tasks')}</SectionPageLayout.Title>
      <SectionPageLayout.Actions>
        <div className='relative w-56'>
          <Search className='text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2' />
          <Input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={t('Filter username or user ID...')}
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
        <div
          className='bg-muted flex items-center rounded-md p-0.5 text-xs'
          role='group'
          aria-label={t('Activity window')}
        >
          {ACTIVITY_WINDOWS.map((seconds) => (
            <button
              key={seconds}
              type='button'
              onClick={() => setWindowSeconds(seconds)}
              className={cn(
                'rounded px-2 py-1 font-mono font-medium transition-colors',
                windowSeconds === seconds
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {formatActivityWindow(seconds)}
            </button>
          ))}
        </div>
        <Button variant='outline' onClick={() => void load()} disabled={loading}>
          <RefreshCw
            className={`mr-1.5 h-4 w-4 ${loading ? 'animate-spin' : ''}`}
          />
          {loading ? t('Loading...') : t('Refresh')}
        </Button>
      </SectionPageLayout.Actions>

      <SectionPageLayout.Content>
        <div className='flex h-full min-h-0 flex-col gap-4 overflow-hidden'>
          <div className='grid shrink-0 gap-3 sm:grid-cols-3'>
            <Card className='py-3'>
              <CardHeader className='flex flex-row items-center justify-between space-y-0 px-4 pb-1'>
                <CardTitle className='text-muted-foreground text-xs font-medium'>
                  {t('Active slots')}
                </CardTitle>
                <Activity className='text-muted-foreground h-4 w-4' />
              </CardHeader>
              <CardContent className='space-y-2 px-4'>
                <div className='flex items-baseline justify-between'>
                  <span className='text-2xl font-semibold tabular-nums'>
                    {globalSlots}
                    <span className='text-muted-foreground text-sm font-normal'>
                      {' '}
                      / {globalLimit > 0 ? globalLimit : '∞'}
                    </span>
                  </span>
                  {globalLimit > 0 && (
                    <Badge
                      variant={globalPercent >= 90 ? 'destructive' : 'secondary'}
                      className='font-mono text-xs tabular-nums'
                    >
                      {globalPercent}%
                    </Badge>
                  )}
                </div>
                {globalLimit > 0 && (
                  <div className='bg-muted h-1.5 w-full overflow-hidden rounded-full'>
                    <div
                      className={cn(
                        'h-full rounded-full transition-all',
                        getUtilizationBarColor(globalPercent)
                      )}
                      style={{ width: `${globalPercent}%` }}
                    />
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className='py-3'>
              <CardHeader className='flex flex-row items-center justify-between space-y-0 px-4 pb-1'>
                <CardTitle className='text-muted-foreground text-xs font-medium'>
                  {t('Active users')}
                </CardTitle>
                <Users className='text-muted-foreground h-4 w-4' />
              </CardHeader>
              <CardContent className='px-4'>
                <div className='text-2xl font-semibold tabular-nums'>
                  {stats?.active_users ?? 0}
                </div>
                <p className='text-muted-foreground mt-1 text-xs'>
                  {t('Activity window')}: {formatActivityWindow(windowSeconds)}
                </p>
              </CardContent>
            </Card>

            <Card className='py-3'>
              <CardHeader className='flex flex-row items-center justify-between space-y-0 px-4 pb-1'>
                <CardTitle className='text-muted-foreground text-xs font-medium'>
                  {t('Per-user limit')}
                </CardTitle>
                <Gauge className='text-muted-foreground h-4 w-4' />
              </CardHeader>
              <CardContent className='px-4'>
                <div className='text-2xl font-semibold tabular-nums'>
                  {userLimit > 0 ? userLimit : '∞'}
                </div>
                <p className='text-muted-foreground mt-1 text-xs'>
                  {t('Max concurrent active slots per user')}
                </p>
              </CardContent>
            </Card>
          </div>

          <Tabs
            value={activeTab}
            onValueChange={(value) => setActiveTab(String(value))}
            className='flex min-h-0 flex-1 flex-col gap-3'
          >
            <TabsList>
              <TabsTrigger value='current' className='gap-1.5'>
                {t('Current usage')}
                <Badge variant='secondary' className='px-1.5 py-0 text-[11px]'>
                  {filteredRank.length}
                </Badge>
              </TabsTrigger>
              <TabsTrigger value='history' className='gap-1.5'>
                {t('Active task history')}
                <Badge variant='secondary' className='px-1.5 py-0 text-[11px]'>
                  {filteredHistory.length}
                </Badge>
              </TabsTrigger>
            </TabsList>

            <TabsContent
              value='current'
              className='mt-0 flex min-h-0 flex-1 flex-col overflow-hidden'
            >
              <div className='bg-card min-h-0 flex-1 overflow-auto rounded-lg border'>
                <Table className='min-w-[640px]'>
                  <TableHeader className='bg-muted/50 sticky top-0 z-10'>
                    <TableRow>
                      <TableHead className='w-16'>#</TableHead>
                      <TableHead>{t('User')}</TableHead>
                      <TableHead className='w-28'>{t('User ID')}</TableHead>
                      <TableHead className='w-56'>{t('Active slots')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading && filteredRank.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={4}
                          className='text-muted-foreground h-28 text-center'
                        >
                          {t('Loading...')}
                        </TableCell>
                      </TableRow>
                    ) : filteredRank.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={4}
                          className='text-muted-foreground h-28 text-center'
                        >
                          {t('No active task usage in this window.')}
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredRank.map((row, index) => {
                        const pct =
                          userLimit > 0
                            ? Math.min(
                                100,
                                Math.round((row.active_slots / userLimit) * 100)
                              )
                            : 0
                        return (
                          <TableRow key={`${row.user_id}-${index}`}>
                            <TableCell className='text-muted-foreground font-mono text-xs tabular-nums'>
                              {index + 1}
                            </TableCell>
                            <TableCell className='font-medium'>
                              {row.username || '-'}
                            </TableCell>
                            <TableCell className='font-mono text-xs tabular-nums'>
                              <Badge variant='outline' className='font-mono text-xs'>
                                #{row.user_id}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <div className='flex items-center gap-2.5'>
                                <Badge
                                  variant={
                                    userLimit > 0 && row.active_slots >= userLimit
                                      ? 'destructive'
                                      : 'secondary'
                                  }
                                  className='font-mono text-xs tabular-nums'
                                >
                                  {row.active_slots}
                                  {userLimit > 0 ? ` / ${userLimit}` : ''}
                                </Badge>
                                {userLimit > 0 && (
                                  <div className='bg-muted h-1.5 flex-1 overflow-hidden rounded-full'>
                                    <div
                                      className={cn(
                                        'h-full rounded-full',
                                        getUtilizationBarColor(pct)
                                      )}
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>

            <TabsContent
              value='history'
              className='mt-0 flex min-h-0 flex-1 flex-col overflow-hidden'
            >
              <div className='bg-card min-h-0 flex-1 overflow-auto rounded-lg border'>
                <Table className='min-w-[720px]'>
                  <TableHeader className='bg-muted/50 sticky top-0 z-10'>
                    <TableRow>
                      <TableHead className='w-48'>{t('Time')}</TableHead>
                      <TableHead>{t('User')}</TableHead>
                      <TableHead className='w-28'>{t('User ID')}</TableHead>
                      <TableHead className='w-32'>{t('Active slots')}</TableHead>
                      <TableHead className='w-32'>{t('Global slots')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading && filteredHistory.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className='text-muted-foreground h-28 text-center'
                        >
                          {t('Loading...')}
                        </TableCell>
                      </TableRow>
                    ) : filteredHistory.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className='text-muted-foreground h-28 text-center'
                        >
                          {t('No active task history records found.')}
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredHistory.map((row, index) => (
                        <TableRow key={`${row.id ?? row.user_id}-${row.created_at}-${index}`}>
                          <TableCell className='text-muted-foreground font-mono text-xs tabular-nums'>
                            {new Date(Number(row.created_at) * 1000).toLocaleString(
                              dateLocale
                            )}
                          </TableCell>
                          <TableCell className='font-medium'>
                            {row.username || '-'}
                          </TableCell>
                          <TableCell className='font-mono text-xs tabular-nums'>
                            <Badge variant='outline' className='font-mono text-xs'>
                              #{row.user_id}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant='secondary'
                              className='font-mono text-xs tabular-nums'
                            >
                              {row.active_slots}
                            </Badge>
                          </TableCell>
                          <TableCell className='font-mono text-xs tabular-nums'>
                            {row.global_active_slots}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
