/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Check,
  Copy,
  Eye,
  Fingerprint as FingerprintIcon,
  Globe,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SectionPageLayout } from '@/components/layout'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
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

type Fingerprint = {
  id: number
  username: string
  visitor_id: string
  ip: string
  record_time: string
}

type Duplicate = {
  visitor_id: string
  ip: string
  user_count: number
  last_seen: number
}

function formatTimestamp(value: string | number | undefined): string {
  if (value === undefined || value === null || value === '') return '-'
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return '-'
    const ms = value > 1e12 ? value : value * 1000
    return new Date(ms).toLocaleString()
  }
  const numeric = Number(value)
  if (!Number.isNaN(numeric) && /^\d+$/.test(value.trim())) {
    const ms = numeric > 1e12 ? numeric : numeric * 1000
    return new Date(ms).toLocaleString()
  }
  const parsed = Date.parse(value)
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toLocaleString()
  }
  return value
}

export function Fingerprints() {
  const { t } = useTranslation()
  const [duplicates, setDuplicates] = useState<Duplicate[]>([])
  const [records, setRecords] = useState<Fingerprint[]>([])
  const [related, setRelated] = useState<Fingerprint[]>([])
  const [keyword, setKeyword] = useState('')
  const [activeKeyword, setActiveKeyword] = useState('')
  const [activeTab, setActiveTab] = useState('duplicates')
  const [selected, setSelected] = useState<{
    visitorID: string
    ip: string
  } | null>(null)
  const [loading, setLoading] = useState(false)
  const [inspectLoading, setInspectLoading] = useState(false)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const load = useCallback(
    async (searchTerm = activeKeyword) => {
      setLoading(true)
      try {
        const [duplicatesResponse, recordsResponse] = await Promise.all([
          api.get('/api/fingerprint/duplicates?p=1&page_size=100'),
          api.get('/api/fingerprint/', {
            params: { p: 1, page_size: 100, keyword: searchTerm },
          }),
        ])
        setDuplicates(duplicatesResponse.data?.data?.items ?? [])
        setRecords(recordsResponse.data?.data?.items ?? [])
      } finally {
        setLoading(false)
      }
    },
    [activeKeyword]
  )

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setActiveKeyword(keyword.trim())
    }, 300)
    return () => window.clearTimeout(timer)
  }, [keyword])

  useEffect(() => {
    void load(activeKeyword)
  }, [activeKeyword, load])

  const inspect = async (visitorID: string, ip: string) => {
    setSelected({ visitorID, ip })
    setRelated([])
    setInspectLoading(true)
    try {
      const response = await api.get('/api/fingerprint/users', {
        params: { visitor_id: visitorID, ip, p: 1, page_size: 100 },
      })
      setRelated(response.data?.data?.items ?? [])
    } finally {
      setInspectLoading(false)
    }
  }

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev))
      }, 1500)
    } catch {
      // Ignore clipboard errors in non-HTTPS contexts
    }
  }

  const uniqueIPCount = useMemo(() => {
    const set = new Set<string>()
    for (const d of duplicates) if (d.ip) set.add(d.ip)
    for (const r of records) if (r.ip) set.add(r.ip)
    return set.size
  }, [duplicates, records])

  return (
    <SectionPageLayout fixedContent>
      <SectionPageLayout.Title>
        {t('Fingerprint associations')}
      </SectionPageLayout.Title>
      <SectionPageLayout.Actions>
        <div className='relative w-72'>
          <Search className='text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2' />
          <Input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                setActiveKeyword(keyword.trim())
              }
            }}
            placeholder={t('Search visitor ID, IP, username or email')}
            className='pr-8 pl-8'
          />
          {keyword && (
            <button
              type='button'
              onClick={() => {
                setKeyword('')
                setActiveKeyword('')
              }}
              className='text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2'
              aria-label={t('Clear')}
            >
              <X className='h-3.5 w-3.5' />
            </button>
          )}
        </div>
        <Button
          variant='outline'
          onClick={() => void load(activeKeyword)}
          disabled={loading}
        >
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
                  {t('Shared fingerprints')}
                </CardTitle>
                <Users className='text-muted-foreground h-4 w-4' />
              </CardHeader>
              <CardContent className='px-4'>
                <div className='text-2xl font-semibold tabular-nums'>
                  {duplicates.length}
                </div>
              </CardContent>
            </Card>
            <Card className='py-3'>
              <CardHeader className='flex flex-row items-center justify-between space-y-0 px-4 pb-1'>
                <CardTitle className='text-muted-foreground text-xs font-medium'>
                  {t('Recent fingerprint records')}
                </CardTitle>
                <FingerprintIcon className='text-muted-foreground h-4 w-4' />
              </CardHeader>
              <CardContent className='px-4'>
                <div className='text-2xl font-semibold tabular-nums'>
                  {records.length}
                </div>
              </CardContent>
            </Card>
            <Card className='py-3'>
              <CardHeader className='flex flex-row items-center justify-between space-y-0 px-4 pb-1'>
                <CardTitle className='text-muted-foreground text-xs font-medium'>
                  {t('Unique IPs')}
                </CardTitle>
                <Globe className='text-muted-foreground h-4 w-4' />
              </CardHeader>
              <CardContent className='px-4'>
                <div className='text-2xl font-semibold tabular-nums'>
                  {uniqueIPCount}
                </div>
              </CardContent>
            </Card>
          </div>

          <Tabs
            value={activeTab}
            onValueChange={(value) => setActiveTab(String(value))}
            className='flex min-h-0 flex-1 flex-col gap-3'
          >
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <TabsList>
                <TabsTrigger value='duplicates' className='gap-1.5'>
                  {t('Shared fingerprints')}
                  <Badge
                    variant={duplicates.length > 0 ? 'destructive' : 'secondary'}
                    className='px-1.5 py-0 text-[11px]'
                  >
                    {duplicates.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value='records' className='gap-1.5'>
                  {t('Recent fingerprint records')}
                  <Badge variant='secondary' className='px-1.5 py-0 text-[11px]'>
                    {records.length}
                  </Badge>
                </TabsTrigger>
              </TabsList>
              {activeTab === 'duplicates' && (
                <p className='text-muted-foreground text-xs'>
                  {t(
                    'Only the same visitor ID and IP used by multiple users are listed.'
                  )}
                </p>
              )}
            </div>

            <TabsContent
              value='duplicates'
              className='mt-0 flex min-h-0 flex-1 flex-col overflow-hidden'
            >
              <FingerprintTable
                rows={duplicates}
                loading={loading}
                copiedKey={copiedKey}
                onCopy={copyText}
                onInspect={(row) => void inspect(row.visitor_id, row.ip)}
                emptyText={t('No shared fingerprints found.')}
              />
            </TabsContent>

            <TabsContent
              value='records'
              className='mt-0 flex min-h-0 flex-1 flex-col overflow-hidden'
            >
              <FingerprintTable
                rows={records}
                loading={loading}
                copiedKey={copiedKey}
                onCopy={copyText}
                onInspect={(row) => void inspect(row.visitor_id, row.ip)}
                emptyText={t('No fingerprint records found.')}
              />
            </TabsContent>
          </Tabs>
        </div>

        <Dialog
          open={Boolean(selected)}
          onOpenChange={(open) => {
            if (!open) setSelected(null)
          }}
        >
          <DialogContent className='flex max-h-[80vh] max-w-3xl flex-col'>
            <DialogHeader>
              <DialogTitle>{t('Associated users')}</DialogTitle>
              {selected && (
                <DialogDescription className='flex flex-wrap items-center gap-2 pt-1'>
                  <Badge variant='outline' className='font-mono text-xs'>
                    {selected.visitorID}
                  </Badge>
                  <Badge variant='secondary' className='font-mono text-xs'>
                    {selected.ip}
                  </Badge>
                </DialogDescription>
              )}
            </DialogHeader>
            <div className='min-h-0 flex-1 overflow-auto'>
              <FingerprintTable
                rows={related}
                loading={inspectLoading}
                copiedKey={copiedKey}
                onCopy={copyText}
                emptyText={t('No associated users found.')}
              />
            </div>
          </DialogContent>
        </Dialog>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}

function FingerprintTable({
  rows,
  loading,
  copiedKey,
  onCopy,
  onInspect,
  emptyText,
}: {
  rows: Array<Fingerprint | Duplicate>
  loading?: boolean
  copiedKey: string | null
  onCopy: (key: string, text: string) => Promise<void>
  onInspect?: (row: Fingerprint | Duplicate) => void
  emptyText: string
}) {
  const { t } = useTranslation()
  return (
    <div className='bg-card min-h-0 flex-1 overflow-auto rounded-lg border'>
      <Table className='min-w-[720px]'>
        <TableHeader className='bg-muted/50 sticky top-0 z-10'>
          <TableRow>
            <TableHead className='w-[36%]'>{t('Visitor ID')}</TableHead>
            <TableHead className='w-[20%]'>{t('IP')}</TableHead>
            <TableHead className='w-[18%]'>{t('User')}</TableHead>
            <TableHead className='w-[18%]'>{t('Last seen')}</TableHead>
            {onInspect && <TableHead className='w-[8%] text-right' />}
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading && rows.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={onInspect ? 5 : 4}
                className='text-muted-foreground h-28 text-center'
              >
                {t('Loading...')}
              </TableCell>
            </TableRow>
          ) : rows.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={onInspect ? 5 : 4}
                className='text-muted-foreground h-28 text-center'
              >
                {emptyText}
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row, index) => {
              const copyIdKey = `vid-${row.visitor_id}-${index}`
              const copyIpKey = `ip-${row.ip}-${index}`
              return (
                <TableRow key={`${row.visitor_id}-${row.ip}-${index}`}>
                  <TableCell className='max-w-72 font-mono text-xs'>
                    <div className='flex items-center gap-1.5'>
                      <span className='truncate' title={row.visitor_id}>
                        {row.visitor_id}
                      </span>
                      <button
                        type='button'
                        onClick={() => void onCopy(copyIdKey, row.visitor_id)}
                        className='text-muted-foreground hover:text-foreground shrink-0 rounded p-0.5'
                        title={t('Copy')}
                      >
                        {copiedKey === copyIdKey ? (
                          <Check className='h-3.5 w-3.5 text-emerald-500' />
                        ) : (
                          <Copy className='h-3.5 w-3.5' />
                        )}
                      </button>
                    </div>
                  </TableCell>
                  <TableCell className='font-mono text-xs'>
                    <div className='flex items-center gap-1.5'>
                      <Badge variant='outline' className='font-mono text-xs'>
                        {row.ip}
                      </Badge>
                      <button
                        type='button'
                        onClick={() => void onCopy(copyIpKey, row.ip)}
                        className='text-muted-foreground hover:text-foreground shrink-0 rounded p-0.5'
                        title={t('Copy')}
                      >
                        {copiedKey === copyIpKey ? (
                          <Check className='h-3.5 w-3.5 text-emerald-500' />
                        ) : (
                          <Copy className='h-3.5 w-3.5' />
                        )}
                      </button>
                    </div>
                  </TableCell>
                  <TableCell>
                    {'username' in row ? (
                      <span className='font-medium'>{row.username}</span>
                    ) : (
                      <Badge
                        variant={
                          row.user_count >= 3 ? 'destructive' : 'secondary'
                        }
                        className='tabular-nums'
                      >
                        {row.user_count} {t('users')}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className='text-muted-foreground text-xs tabular-nums'>
                    {'record_time' in row
                      ? formatTimestamp(row.record_time)
                      : formatTimestamp(row.last_seen)}
                  </TableCell>
                  {onInspect && (
                    <TableCell className='text-right'>
                      <Button
                        size='sm'
                        variant='outline'
                        onClick={() => onInspect(row)}
                      >
                        <Eye className='mr-1 h-3.5 w-3.5' />
                        {t('Inspect')}
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              )
            })
          )}
        </TableBody>
      </Table>
    </div>
  )
}
