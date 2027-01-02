import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import * as api from '@/auth/api'
import { BackLink } from '@/components/back-link'
import { Button } from '@/components/button'
import { Message } from '@/components/message'
import { Screen } from '@/components/screen'
import { Text } from '@/components/text'
import { TopBar } from '@/components/top-bar'
import { ACTIVE_JOB, type Job, type JobAction } from '@/contracts/types'
import { useI18n } from '@/i18n'
import { radius, space, usePalette } from '@/theme'
import { useIsTabRoot } from '@/navigation/use-tabs'

import { messageFor } from '../harvests/parts'
import { dateText } from '../marketplace/format'
import { Card } from '../orders/parts'
import { CallButtons, JobBadge, JobFacts } from './parts'

type Tab = 'board' | 'mine'

/**
 * Deliveries, as on the web (/delivery): for a delivery partner, the open
 * job board in the regions they serve and the jobs they've booked; for
 * everyone else, the transport they've asked for or are receiving.
 */
export function Deliveries() {
  const { t } = useI18n()
  const tabRoot = useIsTabRoot()
  const palette = usePalette()
  const [data, setData] = useState<{ is_partner: boolean; board: Job[]; jobs: Job[] } | null>(null)
  const [tab, setTab] = useState<Tab>('board')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<number | null>(null)

  const load = useCallback(() => {
    let current = true
    api
      .getJobs()
      .then((result) => {
        if (!current) return
        setError(null)
        setData(result)
      })
      .catch((err) => current && setError(messageFor(err, t, t('jobs.loadFailed'))))
    return () => {
      current = false
    }
  }, [t])
  useFocusEffect(load)

  async function act(job: Job, action: JobAction) {
    setBusy(job.id)
    setError(null)
    try {
      const changed = await api.jobAction(job.id, action)
      setData((d) => {
        if (!d) return d
        const others = d.jobs.filter((j) => j.id !== changed.id)
        return {
          ...d,
          board: d.board.filter((j) => j.id !== changed.id || changed.status === 'open'),
          jobs: changed.role ? [changed, ...others] : others,
        }
      })
      if (action === 'book') setTab('mine')
    } catch (err) {
      setError(messageFor(err, t, t('common.failed')))
      // Someone else may have just booked it: show the board as it is now.
      if (action === 'book') load()
    } finally {
      setBusy(null)
    }
  }

  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'))
  const partner = !!data?.is_partner
  const shown = !data ? [] : partner && tab === 'board' ? data.board : data.jobs
  const ordered = [...shown].sort((a, b) => Number(isDone(a)) - Number(isDone(b)))

  return (
    <Screen wide header={tabRoot ? <TopBar /> : <BackLink label={t('common.back')} onPress={back} />}>
      <Text variant="title">{t('jobs.title')}</Text>
      <Text color="muted">{t(partner ? 'jobs.subtitlePartner' : 'jobs.subtitle')}</Text>

      {partner ? (
        <View style={styles.row} role="radiogroup">
          {(['board', 'mine'] as Tab[]).map((key) => {
            const on = tab === key
            return (
              <Pressable
                key={key}
                role="radio"
                aria-checked={on}
                onPress={() => setTab(key)}
                style={[
                  styles.tab,
                  {
                    borderColor: on ? palette.link : palette.border,
                    backgroundColor: on ? palette.canvas : palette.surface,
                  },
                ]}
              >
                <Text variant="label" style={{ color: on ? palette.link : palette.text }}>
                  {t(`jobs.tab.${key}`, { count: key === 'board' ? (data?.board.length ?? 0) : 0 })}
                </Text>
              </Pressable>
            )
          })}
        </View>
      ) : null}

      {error ? <Message tone="risk">{error}</Message> : null}
      {!data && !error ? <Text color="muted">{t('common.loading')}</Text> : null}

      {data ? (
        <View style={styles.grid}>
          {ordered.map((job) => (
            <View key={job.id} style={styles.cell}>
              <JobCard job={job} busy={busy === job.id} onAct={act} />
            </View>
          ))}
        </View>
      ) : null}

      {data && shown.length === 0 ? (
        <View style={[styles.empty, { borderColor: palette.border }]}>
          <Text variant="label">{t(`jobs.empty.${partner ? tab : 'asked'}.title`)}</Text>
          <Text variant="small" color="muted" style={styles.center}>
            {t(`jobs.empty.${partner ? tab : 'asked'}.body`)}
          </Text>
        </View>
      ) : null}
    </Screen>
  )
}

const isDone = (job: Job) => !ACTIVE_JOB.includes(job.status)

function JobCard({ job, busy, onAct }: { job: Job; busy: boolean; onAct: (job: Job, action: JobAction) => void }) {
  const { t } = useI18n()
  const driver = job.role === 'partner'
  const link = job.contract
    ? (`/contracts/${job.contract}` as const)
    : job.order
      ? (`/orders/${job.order}` as const)
      : null
  return (
    <Card>
      <View style={styles.badges}>
        <JobBadge status={job.status} />
        <Text variant="caption" color="muted">
          {t(`jobs.for.${job.for_what}`, { name: job.requester_name })}
        </Text>
      </View>
      <JobFacts job={job} />

      {job.role === null && job.status === 'open' ? (
        <>
          <Text variant="caption" color="muted">
            {t('jobs.bookNote')}
          </Text>
          <Button label={t('jobs.book')} busy={busy} onPress={() => onAct(job, 'book')} />
        </>
      ) : null}

      {driver && job.status === 'booked' ? (
        <>
          <Button label={t('jobs.pickedUp')} busy={busy} onPress={() => onAct(job, 'picked-up')} />
          {job.can_release ? (
            <>
              <Button
                variant="secondary"
                label={t('jobs.release')}
                disabled={busy}
                onPress={() => onAct(job, 'release')}
              />
              {job.release_until ? (
                <Text variant="caption" color="muted">
                  {t('jobs.releaseUntil', { date: dateText(job.release_until) })}
                </Text>
              ) : null}
            </>
          ) : (
            <Text variant="caption" color="muted">
              {t('jobs.releaseTooLate', { name: job.requester_name })}
            </Text>
          )}
        </>
      ) : null}
      {driver && job.status === 'picked-up' ? (
        <Button label={t('jobs.delivered')} busy={busy} onPress={() => onAct(job, 'delivered')} />
      ) : null}
      {job.role === 'receiver' && (job.status === 'picked-up' || job.status === 'delivered') ? (
        <Button label={t('jobs.confirm')} busy={busy} onPress={() => onAct(job, 'confirm')} />
      ) : null}
      {job.status === 'cancelled' && job.cancel_reason ? (
        <Text variant="caption" color="muted">{`“${job.cancel_reason}”`}</Text>
      ) : null}

      {ACTIVE_JOB.includes(job.status) ? <CallButtons job={job} /> : null}
      {link && job.role && job.role !== 'partner' ? (
        <Button
          variant="secondary"
          label={t(job.contract ? 'jobs.seeContract' : 'jobs.seeOrder')}
          onPress={() => router.push(link)}
        />
      ) : null}
    </Card>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tab: {
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: space.md,
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  // One column on phones, two or more on tablets and laptops.
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  cell: { flexGrow: 1, flexBasis: 320 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  empty: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: radius.lg,
    padding: space.xl,
    alignItems: 'center',
    gap: space.sm,
  },
  center: { textAlign: 'center' },
})
