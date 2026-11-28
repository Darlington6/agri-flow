import { useState, type FormEvent } from 'react'
import clsx from 'clsx'
import { Trash2 } from 'lucide-react'
import { Button, inputClass } from '@/components/ui'
import { ErrorText, LabelledField } from '@/components/onboarding/fields'
import { ApiError, type Option } from '@/lib/apiClient'
import { formatDate } from '@/lib/date'
import {
  describeQuantity,
  formatKg,
  GRADES,
  gradeLabel,
  isoDate,
  kgPerUnit,
  PERIOD_PRESETS,
  presetPeriod,
  UNITS,
  type CropTotal,
  type HarvestGrade,
  type HarvestRecord,
  type HarvestUnit,
  type NewHarvest,
  type Period,
  type PeriodPreset,
} from '@/lib/harvests'

const pill =
  'flex min-h-11 cursor-pointer items-center justify-center rounded-full border border-ink-200 px-3.5 text-sm text-ink-800 has-[:checked]:border-primary-500 has-[:checked]:bg-primary-50 has-[:checked]:text-primary-800 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-500'

/** One choice as a row of pills (radio buttons underneath). */
function Pills<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  optional,
}: {
  legend: string
  name: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  optional?: boolean
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-xs font-medium text-ink-600">
        {legend}
        {optional && <span className="font-normal text-ink-500"> (optional)</span>}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o.value || 'none'} className={pill}>
            <input
              type="radio"
              name={name}
              className="sr-only"
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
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
  return (
    <div className="flex flex-col gap-3">
      <Pills
        legend="Period"
        name="period"
        options={PERIOD_PRESETS}
        value={preset}
        onChange={(p) => onChange(p, p === 'custom' ? period : presetPeriod(p))}
      />
      {preset === 'custom' && (
        <div className="grid grid-cols-2 gap-3">
          <LabelledField label="From">
            {(props) => (
              <input
                {...props}
                type="date"
                className={inputClass}
                max={period.to}
                value={period.from}
                onChange={(e) => e.target.value && onChange('custom', { ...period, from: e.target.value })}
              />
            )}
          </LabelledField>
          <LabelledField label="To">
            {(props) => (
              <input
                {...props}
                type="date"
                className={inputClass}
                min={period.from}
                max={isoDate(new Date())}
                value={period.to}
                onChange={(e) => e.target.value && onChange('custom', { ...period, to: e.target.value })}
              />
            )}
          </LabelledField>
        </div>
      )}
    </div>
  )
}

/** Totals per crop, with each grade's share. */
export function HarvestTotals({ totals }: { totals: CropTotal[] }) {
  if (!totals.length) return <p className="text-sm text-ink-600">No harvests recorded in this period.</p>
  return (
    <ul className="flex flex-col divide-y divide-ink-100">
      {totals.map((t) => (
        <li key={t.crop} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
          <span className="font-medium text-ink-900">{t.crop_label}</span>
          <span className="font-display text-lg font-semibold text-ink-900">{formatKg(t.kg)}</span>
          <span className="w-full text-xs text-ink-600">
            {GRADES.filter((g) => t.by_grade[g.value || 'not_graded'])
              .map((g) => `${g.label}: ${formatKg(t.by_grade[g.value || 'not_graded']!)}`)
              .join(' · ')}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** The harvests themselves, newest first; removable where `onRemove` allows. */
export function HarvestList({
  records,
  canRemove,
  onRemove,
}: {
  records: HarvestRecord[]
  canRemove?: (record: HarvestRecord) => boolean
  onRemove?: (record: HarvestRecord) => Promise<void>
}) {
  const [busy, setBusy] = useState<number | null>(null)
  if (!records.length) return null
  return (
    <ul className="flex flex-col divide-y divide-ink-100">
      {records.map((h) => (
        <li key={h.id} className="flex items-start justify-between gap-3 py-2.5">
          <div className="min-w-0 text-sm">
            <p className="font-medium text-ink-900">
              {h.crop_label}: {describeQuantity(h)}
              {h.unit === 'bag' || h.unit === 'crate' ? ` (${formatKg(h.quantity_kg)})` : ''}
            </p>
            <p className="text-ink-600">
              {formatDate(h.harvested_on)} · {gradeLabel(h.grade)}
              {h.recorded_by_farmer ? '' : ' · recorded by the cooperative'}
            </p>
            {h.note && <p className="text-ink-600">{h.note}</p>}
          </div>
          {onRemove && (canRemove?.(h) ?? true) && (
            <Button
              variant="ghost"
              disabled={busy === h.id}
              aria-label={`Remove the ${h.crop_label.toLowerCase()} harvest of ${formatDate(h.harvested_on)}`}
              onClick={async () => {
                setBusy(h.id)
                try {
                  await onRemove(h)
                } finally {
                  setBusy(null)
                }
              }}
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </Button>
          )}
        </li>
      ))}
    </ul>
  )
}

const EMPTY = (crop: string): NewHarvest => ({
  crop,
  quantity: '',
  unit: 'kg',
  kg_per_unit: '',
  grade: '',
  harvested_on: isoDate(new Date()),
  note: '',
})

/** Records a harvest: crop, how much in which unit, grade, date and a note. */
export function HarvestForm({
  crops,
  onSubmit,
  submitLabel = 'Record harvest',
}: {
  crops: Option[]
  onSubmit: (harvest: NewHarvest) => Promise<void>
  submitLabel?: string
}) {
  const [draft, setDraft] = useState<NewHarvest>(() => EMPTY(crops[0]?.value ?? ''))
  const [errors, setErrors] = useState<Record<string, string[]>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const set = (changes: Partial<NewHarvest>) => {
    setSaved(false)
    setDraft((d) => ({ ...d, ...changes }))
  }
  const perUnit = kgPerUnit(draft.unit, draft.kg_per_unit)
  const totalKg = perUnit && Number(draft.quantity) > 0 ? Number(draft.quantity) * perUnit : null
  const countable = draft.unit === 'bag' || draft.unit === 'crate'

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setErrors({})
    setBusy(true)
    try {
      await onSubmit({ ...draft, kg_per_unit: countable ? draft.kg_per_unit : null })
      setDraft(EMPTY(draft.crop))
      setSaved(true)
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) setErrors(err.fields)
      else setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <LabelledField label="Crop" error={errors.crop}>
        {(props) => (
          <select
            {...props}
            className={inputClass}
            required
            value={draft.crop}
            onChange={(e) => set({ crop: e.target.value })}
          >
            {crops.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        )}
      </LabelledField>
      <Pills
        legend="Unit"
        name="unit"
        options={UNITS}
        value={draft.unit}
        onChange={(unit: HarvestUnit) => set({ unit })}
      />
      <div className={clsx('grid gap-3', countable && 'grid-cols-2')}>
        <LabelledField
          label={countable ? `Number of ${draft.unit}s` : `Quantity (${draft.unit === 'kg' ? 'kg' : 'tonnes'})`}
          error={errors.quantity}
          hint={!countable && totalKg ? `${formatKg(totalKg)} in all.` : undefined}
        >
          {(props) => (
            <input
              {...props}
              className={inputClass}
              type="number"
              inputMode="decimal"
              min="0.01"
              step="0.01"
              required
              value={draft.quantity}
              onChange={(e) => set({ quantity: e.target.value })}
            />
          )}
        </LabelledField>
        {countable && (
          <LabelledField
            label={`kg in each ${draft.unit}`}
            error={errors.kg_per_unit}
            hint={totalKg ? `${formatKg(totalKg)} in all.` : undefined}
          >
            {(props) => (
              <input
                {...props}
                className={inputClass}
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                required
                value={draft.kg_per_unit ?? ''}
                onChange={(e) => set({ kg_per_unit: e.target.value })}
              />
            )}
          </LabelledField>
        )}
      </div>
      <Pills
        legend="Grade"
        name="grade"
        options={GRADES}
        value={draft.grade}
        onChange={(grade: HarvestGrade) => set({ grade })}
      />
      <LabelledField label="Harvested on" error={errors.harvested_on}>
        {(props) => (
          <input
            {...props}
            className={inputClass}
            type="date"
            required
            max={isoDate(new Date())}
            value={draft.harvested_on}
            onChange={(e) => set({ harvested_on: e.target.value })}
          />
        )}
      </LabelledField>
      <LabelledField label="Note" optional error={errors.note}>
        {(props) => (
          <input
            {...props}
            className={inputClass}
            maxLength={300}
            value={draft.note}
            onChange={(e) => set({ note: e.target.value })}
          />
        )}
      </LabelledField>
      <ErrorText messages={error ? [error] : undefined} />
      {saved && (
        <p role="status" className="text-sm text-status-good">
          Harvest recorded.
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {busy ? 'Saving…' : submitLabel}
      </Button>
    </form>
  )
}
