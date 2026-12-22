import { useCallback, useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import * as api from '@/auth/api'
import { Button } from '@/components/button'
import { DateField } from '@/components/date-field'
import { Message } from '@/components/message'
import { Text } from '@/components/text'
import { TextField } from '@/components/text-field'
import { ACTIVE_JOB, type Job, type JobAction } from '@/contracts/types'
import { useI18n } from '@/i18n'
import { space } from '@/theme'

import { messageFor } from '../harvests/parts'
import { dateText } from '../marketplace/format'
import { Card } from '../orders/parts'
import { CallButtons, feeText, JobBadge, JobFacts } from './parts'

const number = (s: string) => s.trim().replace(',', '.')

/**
 * Transport for a contract or an order, as on the web: ask for a driver on
 * the open job board, follow the job, call the driver, confirm it arrived.
 * The fee is paid to the driver directly, outside the app.
 */
export function TransportCard({
  contract,
  order,
  canAsk,
  currency,
}: {
  contract?: number
  order?: number
  /** Whether a new job can be asked for (an active contract, an accepted order not handed over). */
  canAsk: boolean
  currency: string
}) {
  const { t } = useI18n()
  const [jobs, setJobs] = useState<Job[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)

  const load = useCallback(
    () =>
      api
        .getJobs()
        .then((result) => setJobs(result.jobs.filter((j) => (contract ? j.contract === contract : j.order === order))))
        .catch((err) => setError(messageFor(err, t, t('jobs.loadFailed')))),
    [contract, order, t],
  )

  useEffect(() => {
    load()
  }, [load])

  async function act(job: Job, action: JobAction, text?: string) {
    setBusy(true)
    setError(null)
    try {
      const changed = await api.jobAction(job.id, action, text)
      setJobs((list) => list?.map((j) => (j.id === changed.id ? changed : j)) ?? null)
    } catch (err) {
      setError(messageFor(err, t, t('common.failed')))
    } finally {
      setBusy(false)
    }
  }

  const active = jobs?.find((j) => ACTIVE_JOB.includes(j.status))
  const past = jobs?.filter((j) => j !== active) ?? []

  return (
    <Card>
      <Text variant="label">{t('jobs.transport')}</Text>
      {!jobs && !error ? <Text color="muted">{t('common.loading')}</Text> : null}
      {error ? <Message tone="risk">{error}</Message> : null}

      {active ? (
        <ActiveJob job={active} busy={busy} onAct={act} />
      ) : jobs && canAsk ? (
        asking ? (
          <AskForm
            contract={contract}
            order={order}
            currency={currency}
            onDone={(job) => {
              setJobs((list) => [job, ...(list ?? [])])
              setAsking(false)
            }}
            onBack={() => setAsking(false)}
          />
        ) : (
          <>
            <Text variant="small" color="muted">
              {t('jobs.askIntro')}
            </Text>
            <Button variant="secondary" label={t('jobs.ask')} onPress={() => setAsking(true)} />
          </>
        )
      ) : jobs && !past.length ? (
        <Text variant="small" color="muted">
          {t('jobs.none')}
        </Text>
      ) : null}

      {past.map((job) => (
        <Text key={job.id} variant="caption" color="muted">
          {`${t(`jobs.status.${job.status}`)} · ${dateText(job.pickup_on)} · ${job.partner_name || t('jobs.noDriver')}`}
        </Text>
      ))}
    </Card>
  )
}

function ActiveJob({
  job,
  busy,
  onAct,
}: {
  job: Job
  busy: boolean
  onAct: (job: Job, action: JobAction, text?: string) => void
}) {
  const { t } = useI18n()
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  const canCancel = job.role === 'requester' && (job.status === 'open' || job.status === 'booked')
  const canConfirm = job.role === 'receiver' && (job.status === 'picked-up' || job.status === 'delivered')
  return (
    <View style={styles.job}>
      <JobBadge status={job.status} />
      <JobFacts job={job} />
      {job.status === 'open' ? (
        <Text variant="small" color="muted">
          {t('jobs.waiting')}
        </Text>
      ) : null}
      <CallButtons job={job} />
      {canConfirm ? <Button label={t('jobs.confirm')} busy={busy} onPress={() => onAct(job, 'confirm')} /> : null}
      {canCancel ? (
        cancelling ? (
          <View style={styles.job}>
            <TextField
              label={t(job.status === 'booked' ? 'jobs.cancelWhy' : 'jobs.cancelWhyOptional')}
              value={reason}
              onChangeText={setReason}
              maxLength={300}
            />
            <Button
              label={t('jobs.cancelYes')}
              busy={busy}
              disabled={job.status === 'booked' && !reason.trim()}
              onPress={() => onAct(job, 'cancel', reason.trim())}
            />
            <Button variant="secondary" label={t('jobs.cancelNo')} onPress={() => setCancelling(false)} />
          </View>
        ) : (
          <Button variant="secondary" label={t('jobs.cancel')} onPress={() => setCancelling(true)} />
        )
      ) : null}
    </View>
  )
}

function AskForm({
  contract,
  order,
  currency,
  onDone,
  onBack,
}: {
  contract?: number
  order?: number
  currency: string
  onDone: (job: Job) => void
  onBack: () => void
}) {
  const { t } = useI18n()
  const [date, setDate] = useState('')
  const [fee, setFee] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function send() {
    if (!date) {
      setError(t('jobs.dateMissing'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      onDone(
        await api.requestJob({
          ...(contract ? { contract } : { order }),
          pickup_on: date,
          fee: number(fee) || '0',
          ...(from.trim() ? { from_place: from.trim() } : {}),
          ...(to.trim() ? { to_place: to.trim() } : {}),
          note: note.trim(),
        }),
      )
    } catch (err) {
      setError(messageFor(err, t, t('common.failed')))
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={styles.job}>
      <DateField label={t('jobs.pickupOn')} value={date} onChange={setDate} future />
      <TextField
        label={t('jobs.feeLabel', { currency })}
        hint={t('jobs.feeHint')}
        keyboardType="decimal-pad"
        value={fee}
        onChangeText={setFee}
      />
      <TextField
        label={t('jobs.from')}
        hint={t('jobs.fromHint')}
        optional
        value={from}
        onChangeText={setFrom}
        maxLength={150}
      />
      <TextField
        label={t('jobs.to')}
        hint={t('jobs.toHint')}
        optional
        value={to}
        onChangeText={setTo}
        maxLength={150}
      />
      <TextField label={t('jobs.note')} optional value={note} onChangeText={setNote} multiline maxLength={500} />
      {fee && Number(number(fee)) > 0 ? (
        <Text variant="caption" color="muted">
          {feeText({ fee: number(fee), currency }, t)}
        </Text>
      ) : null}
      {error ? <Message tone="risk">{error}</Message> : null}
      <Button label={t('jobs.post')} busy={busy} onPress={send} />
      <Button variant="secondary" label={t('common.back')} onPress={onBack} />
    </View>
  )
}

const styles = StyleSheet.create({
  job: { gap: space.sm },
})
