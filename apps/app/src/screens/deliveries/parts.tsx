import { Linking, StyleSheet, View } from 'react-native'

import { Button } from '@/components/button'
import { Text } from '@/components/text'
import type { Job, JobRole, JobStatus } from '@/contracts/types'
import { type Translate, useI18n } from '@/i18n'
import { formatMoney } from '@/market/listings'
import { formatPhone } from '@/lib/phone'
import { radius, space, usePalette } from '@/theme'

import { dateText } from '../marketplace/format'
import { Row } from '../orders/parts'

const TONE: Record<JobStatus, 'info' | 'warn' | 'good' | 'risk' | 'muted'> = {
  open: 'warn',
  booked: 'info',
  'picked-up': 'info',
  delivered: 'good',
  confirmed: 'muted',
  cancelled: 'muted',
}

export function JobBadge({ status }: { status: JobStatus }) {
  const { t } = useI18n()
  const palette = usePalette()
  const color = palette[TONE[status]]
  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <Text variant="caption" style={{ color }}>
        {t(`jobs.status.${status}`)}
      </Text>
    </View>
  )
}

/** "Kayonza, Eastern Province → Kigali Fresh Foods, Kigali". */
export function routeText(job: Job): string {
  const from = job.from_place || job.from_region
  const to = job.to_place || job.to_region
  return `${from} → ${to}`
}

/** What a job's card shows, for the board and the lists. */
export function JobFacts({ job }: { job: Job }) {
  const { t } = useI18n()
  return (
    <>
      <Row label={t('jobs.row.load')} value={job.load} />
      <Row label={t('jobs.row.route')} value={routeText(job)} />
      <Row label={t('jobs.row.pickup')} value={dateText(job.pickup_on)} />
      <Row label={t('jobs.row.fee')} value={feeText(job, t)} />
      {job.partner_name ? <Row label={t('jobs.row.driver')} value={job.partner_name} /> : null}
      {job.note ? <Row label={t('jobs.row.note')} value={job.note} /> : null}
    </>
  )
}

export function feeText(job: Pick<Job, 'fee' | 'currency'>, t: Translate): string {
  return Number(job.fee) > 0 ? t('jobs.fee', { fee: formatMoney(job.fee, job.currency) }) : t('jobs.feeAgree')
}

const ROLE_ORDER: JobRole[] = ['partner', 'requester', 'receiver']

/** Call buttons for the others on a booked job (their numbers come once it's booked). */
export function CallButtons({ job }: { job: Job }) {
  const names: Record<JobRole, string> = {
    partner: job.partner_name,
    requester: job.requester_name,
    receiver: job.receiver_name,
  }
  return (
    <>
      {ROLE_ORDER.filter((role) => job.phones[role]).map((role) => (
        <CallButton key={role} name={names[role]} phone={job.phones[role] as string} />
      ))}
    </>
  )
}

export function CallButton({ name, phone }: { name: string; phone: string }) {
  const { t } = useI18n()
  return (
    <Button
      variant="secondary"
      label={t('jobs.call', { name, phone: formatPhone(phone) })}
      onPress={() => void Linking.openURL(`tel:${phone}`)}
    />
  )
}

const styles = StyleSheet.create({
  badge: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 2 },
})
