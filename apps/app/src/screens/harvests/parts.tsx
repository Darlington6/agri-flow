import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { ApiError, OfflineError } from '@/auth'
import { Button } from '@/components/button'
import { ChipGroup } from '@/components/chip-group'
import { ChoiceField } from '@/components/choice-field'
import { DateField } from '@/components/date-field'
import { Message } from '@/components/message'
import { Text } from '@/components/text'
import { TextField } from '@/components/text-field'
import { useI18n, type Translate } from '@/i18n'
import type { Option } from '@/onboarding'
import {
  formatKg,
  isoDate,
  kgPerUnit,
  presetPeriod,
  type CropTotal,
  type HarvestGrade,
  type HarvestRecord,
  type HarvestUnit,
  type NewHarvest,
  type Period,
  type PeriodPreset,
} from '@/production/harvests'
import { radius, space, usePalette } from '@/theme'

const PRESETS: PeriodPreset[] = ['month', 'quarter', 'year', 'custom']
const UNITS: HarvestUnit[] = ['kg', 'tonne', 'bag', 'crate']
const GRADES: HarvestGrade[] = ['A', 'B', 'C', '']

export function messageFor(error: unknown, t: Translate, fallback: string): string {
  if (error instanceof OfflineError) return t('common.offline')
  if (error instanceof ApiError) return error.message
  return fallback
}

export function gradeLabel(grade: string, t: Translate): string {
  return grade === 'A' || grade === 'B' || grade === 'C' ? t(`harvests.grade.${grade}`) : t('harvests.grade.none')
}

/** How it was recorded: "30 bags of 50 kg", "2 tonnes", "150 kg". */
export function describeQuantity(h: Pick<HarvestRecord, 'quantity' | 'unit' | 'kg_per_unit'>, t: Translate): string {
  const amount = Number(h.quantity).toLocaleString(undefined, { maximumFractionDigits: 2 })
  const each = Number(h.kg_per_unit).toLocaleString(undefined, { maximumFractionDigits: 2 })
  if (h.unit === 'tonne')
    return Number(h.quantity) === 1 ? t('harvests.amount.tonneOne') : t('harvests.amount.tonne', { amount })
  if (h.unit === 'bag' || h.unit === 'crate') return t(`harvests.amount.${h.unit}`, { amount, each })
  return t('harvests.amount.kg', { amount })
}

/** Which period the totals cover: presets, or two dates. */
export function PeriodPicker({
  preset,
  period,
  onChange,
}: {
  preset: PeriodPreset
  period: Period
  onChange: (preset: PeriodPreset, period: Period) => void
}) {
  const { t } = useI18n()
  return (
    <View style={styles.stack}>
      <ChipGroup
        legend={t('harvests.period')}
        single
        options={PRESETS.map((p) => ({ value: p, label: t(`harvests.period.${p}`) }))}
        value={[preset]}
        onChange={([p]) => onChange(p as PeriodPreset, p === 'custom' ? period : presetPeriod(p as 'month'))}
      />
      {preset === 'custom' ? (
        <>
          <DateField
            label={t('harvests.from')}
            value={period.from}
            onChange={(from) => from && onChange('custom', { ...period, from })}
          />
          <DateField
            label={t('harvests.to')}
            value={period.to}
            onChange={(to) => to && onChange('custom', { ...period, to })}
          />
        </>
      ) : null}
    </View>
  )
}

/** Totals per crop, with each grade's share. */
export function HarvestTotals({ totals }: { totals: CropTotal[] }) {
  const { t } = useI18n()
  const palette = usePalette()
  if (!totals.length) return <Text color="muted">{t('harvests.none')}</Text>
  return (
    <View>
      {totals.map((total) => (
        <View key={total.crop} style={[styles.row, { borderBottomColor: palette.border }]}>
          <View style={styles.rowTop}>
            <Text variant="label">{total.crop_label}</Text>
            <Text variant="heading">{formatKg(total.kg)}</Text>
          </View>
          <Text variant="small" color="muted">
            {GRADES.filter((g) => total.by_grade[g || 'not_graded'])
              .map((g) => `${gradeLabel(g, t)}: ${formatKg(total.by_grade[g || 'not_graded']!)}`)
              .join(' · ')}
          </Text>
        </View>
      ))}
    </View>
  )
}

/** The harvests themselves, newest first; removable where allowed. */
export function HarvestList({
  records,
  canRemove,
  onRemove,
}: {
  records: HarvestRecord[]
  canRemove?: (record: HarvestRecord) => boolean
  onRemove?: (record: HarvestRecord) => Promise<void>
}) {
  const { t } = useI18n()
  const palette = usePalette()
  const [busy, setBusy] = useState<number | null>(null)
  return (
    <View>
      {records.map((h) => (
        <View key={h.id} style={[styles.row, styles.listRow, { borderBottomColor: palette.border }]}>
          <View style={styles.flex}>
            <Text variant="label">
              {`${h.crop_label}: ${describeQuantity(h, t)}`}
              {h.unit === 'bag' || h.unit === 'crate' ? ` (${formatKg(h.quantity_kg)})` : ''}
            </Text>
            <Text variant="small" color="muted">
              {[h.harvested_on, gradeLabel(h.grade, t), h.recorded_by_farmer ? '' : t('harvests.byCooperative')]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            {h.note ? (
              <Text variant="small" color="muted">
                {h.note}
              </Text>
            ) : null}
          </View>
          {onRemove && (canRemove?.(h) ?? true) ? (
            <Pressable
              role="button"
              accessibilityLabel={t('harvests.remove', { crop: h.crop_label.toLowerCase(), date: h.harvested_on })}
              disabled={busy === h.id}
              hitSlop={8}
              onPress={async () => {
                setBusy(h.id)
                try {
                  await onRemove(h)
                } finally {
                  setBusy(null)
                }
              }}
              style={styles.remove}
            >
              <Text variant="label" color="risk">
                {t('members.remove')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  )
}

/** Records a harvest: crop, how much in which unit, grade, date and a note. */
export function HarvestForm({
  crops,
  onSubmit,
  submitLabel,
}: {
  crops: Option[]
  onSubmit: (harvest: NewHarvest) => Promise<void>
  submitLabel?: string
}) {
  const { t } = useI18n()
  const empty = (crop: string): NewHarvest => ({
    crop,
    quantity: '',
    unit: 'kg',
    kg_per_unit: '',
    grade: '',
    harvested_on: isoDate(new Date()),
    note: '',
  })
  const [draft, setDraft] = useState<NewHarvest>(() => empty(crops[0]?.value ?? ''))
  // A new key resets the date boxes after a harvest is recorded.
  const [round, setRound] = useState(0)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const set = (changes: Partial<NewHarvest>) => {
    setSaved(false)
    setDraft((d) => ({ ...d, ...changes }))
  }
  const countable = draft.unit === 'bag' || draft.unit === 'crate'
  const perUnit = kgPerUnit(draft.unit, draft.kg_per_unit)
  const totalKg = perUnit && Number(draft.quantity) > 0 ? Number(draft.quantity) * perUnit : null
  const inAll = totalKg ? t('harvests.inAll', { amount: formatKg(totalKg) }) : undefined
  const decimal = (s: string) => s.replace(',', '.').replace(/[^\d.]/g, '')

  async function submit() {
    const missing: Record<string, string> = {}
    if (!(Number(draft.quantity) > 0)) missing.quantity = t('harvests.quantityNeeded')
    if (countable && !perUnit) missing.kg_per_unit = t('harvests.perUnitNeeded')
    if (!draft.harvested_on) missing.harvested_on = t('harvests.date.invalid')
    setErrors(missing)
    setError(null)
    if (Object.keys(missing).length) return
    setBusy(true)
    try {
      await onSubmit({ ...draft, kg_per_unit: countable ? draft.kg_per_unit : null })
      setDraft(empty(draft.crop))
      setRound((r) => r + 1)
      setSaved(true)
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) {
        setErrors(Object.fromEntries(Object.entries(err.fields).map(([k, v]) => [k, v.join(' ')])))
      } else {
        setError(messageFor(err, t, t('common.failed')))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={styles.stack}>
      <ChoiceField
        label={t('harvests.crop')}
        choices={crops}
        searchLabel={t('common.searchCrops')}
        value={draft.crop}
        onChange={(crop) => set({ crop })}
        error={errors.crop}
      />
      <ChipGroup
        legend={t('harvests.unit')}
        single
        options={UNITS.map((u) => ({ value: u, label: t(`harvests.unit.${u}`) }))}
        value={[draft.unit]}
        onChange={([unit]) => set({ unit: unit as HarvestUnit })}
      />
      <TextField
        label={t(`harvests.quantity.${draft.unit}`)}
        keyboardType="decimal-pad"
        value={draft.quantity}
        onChangeText={(quantity) => set({ quantity: decimal(quantity) })}
        hint={countable ? undefined : inAll}
        error={errors.quantity}
      />
      {countable ? (
        <TextField
          label={t(`harvests.perUnit.${draft.unit as 'bag' | 'crate'}`)}
          keyboardType="decimal-pad"
          value={draft.kg_per_unit ?? ''}
          onChangeText={(kg) => set({ kg_per_unit: decimal(kg) })}
          hint={inAll}
          error={errors.kg_per_unit}
        />
      ) : null}
      <ChipGroup
        legend={t('harvests.grade')}
        single
        options={GRADES.map((g) => ({ value: g || 'none', label: gradeLabel(g, t) }))}
        value={[draft.grade || 'none']}
        onChange={([grade]) => set({ grade: (grade === 'none' ? '' : grade) as HarvestGrade })}
      />
      <DateField
        key={round}
        label={t('harvests.date')}
        value={draft.harvested_on}
        onChange={(harvested_on) => set({ harvested_on })}
        error={errors.harvested_on}
      />
      <TextField
        label={t('harvests.note')}
        optional
        maxLength={300}
        value={draft.note}
        onChangeText={(note) => set({ note })}
        error={errors.note}
      />
      {error ? <Message tone="risk">{error}</Message> : null}
      {saved ? <Message tone="good">{t('harvests.recorded')}</Message> : null}
      <Button
        label={busy ? t('common.saving') : (submitLabel ?? t('harvests.recordButton'))}
        busy={busy}
        onPress={submit}
      />
    </View>
  )
}

/** A white card around a section. */
export function Section({ children }: { children: React.ReactNode }) {
  const palette = usePalette()
  return (
    <View style={[styles.card, { borderColor: palette.border, backgroundColor: palette.surface }]}>{children}</View>
  )
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  row: { paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, gap: space.xs },
  listRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.sm },
  flex: { flex: 1, gap: 2 },
  remove: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space.md, gap: space.md },
})
