import { useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { useI18n } from '@/i18n'
import { birthDate } from '@/onboarding'
import { space } from '@/theme'

import { Text } from './text'
import { FieldError, TextField } from './text-field'

/**
 * A date as day, month and year boxes: the same on iOS, Android and the
 * web, with no calendar to scroll. `onChange` gets YYYY-MM-DD once the date
 * is real and not in the future, else ''.
 */
export function DateField({
  label,
  value,
  onChange,
  error,
  future = false,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string | null
  /** Dates ahead are fine (e.g. when something will be available). */
  future?: boolean
}) {
  const { t } = useI18n()
  const [year = '', month = '', day = ''] = value.split('-')
  const [parts, setParts] = useState({ day: day.replace(/^0/, ''), month: month.replace(/^0/, ''), year })
  const [problem, setProblem] = useState<string | null>(null)

  function change(next: typeof parts) {
    setParts(next)
    // Far enough ahead that `future` dates pass the not-in-the-future check.
    const checked = birthDate(next.day, next.month, next.year, future ? new Date(9999, 0, 1) : undefined)
    if ('value' in checked) {
      setProblem(null)
      onChange(checked.value)
    } else {
      setProblem(
        next.day && next.month && next.year.length === 4
          ? t(checked.error === 'future' ? 'harvests.date.future' : 'harvests.date.invalid')
          : null,
      )
      onChange('')
    }
  }

  const digits = (s: string) => s.replace(/\D/g, '')
  return (
    <View style={styles.field} role="group" aria-label={label}>
      <Text variant="label">{label}</Text>
      <View style={styles.row}>
        <View style={styles.part}>
          <TextField
            label={t('welcome.name.day')}
            keyboardType="number-pad"
            maxLength={2}
            placeholder="DD"
            accessibilityLabel={`${label}: ${t('welcome.name.day')}`}
            value={parts.day}
            onChangeText={(d) => change({ ...parts, day: digits(d) })}
          />
        </View>
        <View style={styles.part}>
          <TextField
            label={t('welcome.name.month')}
            keyboardType="number-pad"
            maxLength={2}
            placeholder="MM"
            accessibilityLabel={`${label}: ${t('welcome.name.month')}`}
            value={parts.month}
            onChangeText={(m) => change({ ...parts, month: digits(m) })}
          />
        </View>
        <View style={styles.year}>
          <TextField
            label={t('welcome.name.year')}
            keyboardType="number-pad"
            maxLength={4}
            placeholder="YYYY"
            accessibilityLabel={`${label}: ${t('welcome.name.year')}`}
            value={parts.year}
            onChangeText={(y) => change({ ...parts, year: digits(y) })}
          />
        </View>
      </View>
      <FieldError error={problem ?? error} />
    </View>
  )
}

const styles = StyleSheet.create({
  field: { gap: space.xs },
  row: { flexDirection: 'row', gap: space.sm },
  part: { flex: 2 },
  year: { flex: 3 },
})
