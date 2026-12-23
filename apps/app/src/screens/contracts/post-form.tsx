import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { useAuth } from '@/auth'
import * as api from '@/auth/api'
import { BackLink } from '@/components/back-link'
import { Button } from '@/components/button'
import { ChipGroup } from '@/components/chip-group'
import { ChoiceField } from '@/components/choice-field'
import { DateField } from '@/components/date-field'
import { Message } from '@/components/message'
import { Screen } from '@/components/screen'
import { Text } from '@/components/text'
import { TextField } from '@/components/text-field'
import type { ContractGrade, ContractUnit, PostSide, SupplierKind } from '@/contracts/types'
import { useI18n } from '@/i18n'
import type { Option } from '@/onboarding/types'
import { space } from '@/theme'

import { messageFor } from '../harvests/parts'
import { unitName } from '../marketplace/format'
import { abilitiesOf } from './parts'

export const UNITS: ContractUnit[] = ['tonne', 'kg', 'bag', 'crate']
const GRADES: ContractGrade[] = ['', 'A', 'B', 'C']
const number = (s: string) => s.trim().replace(',', '.')

type Missing = Partial<Record<'crop' | 'quantity' | 'price' | 'date' | 'place', string>>

/**
 * A post: a buyer says what they're looking to buy, a farmer or
 * cooperative a harvest they're looking to sell. Others offer on it.
 */
export function PostForm({ side }: { side: PostSide }) {
  const { t } = useI18n()
  const { user } = useAuth()
  const [crops, setCrops] = useState<Option[]>([])
  const [kinds, setKinds] = useState<SupplierKind[]>([])
  const [kind, setKind] = useState<SupplierKind>('farmer')
  const [crop, setCrop] = useState('')
  const [quantity, setQuantity] = useState('')
  const [unit, setUnit] = useState<ContractUnit>('tonne')
  const [grade, setGrade] = useState<ContractGrade>('')
  const [price, setPrice] = useState('')
  const [date, setDate] = useState('')
  const [place, setPlace] = useState('')
  const [note, setNote] = useState('')
  const [missing, setMissing] = useState<Missing>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const country = user?.country

  useEffect(() => {
    if (!country) return
    api
      .getSetupOptions(country)
      .then((options) => setCrops(options.crops))
      .catch((err) => setError(messageFor(err, t, t('common.failed'))))
    if (side === 'sell') {
      api
        .getProfiles()
        .then((profiles) => {
          const { supplierKinds } = abilitiesOf(profiles)
          setKinds(supplierKinds)
          if (supplierKinds[0]) setKind(supplierKinds[0])
        })
        .catch(() => undefined)
    }
  }, [country, side, t])

  async function submit() {
    const problems: Missing = {}
    if (!crop) problems.crop = t('contracts.form.cropMissing')
    if (!(Number(number(quantity)) > 0)) problems.quantity = t('contracts.form.quantityMissing')
    if (!(Number(number(price)) > 0)) problems.price = t('contracts.form.priceMissing')
    if (!date) problems.date = t('contracts.form.dateMissing')
    if (!place.trim()) problems.place = t('contracts.form.placeMissing')
    setMissing(problems)
    if (Object.keys(problems).length) return
    setBusy(true)
    setError(null)
    try {
      const post = await api.createPost({
        side,
        ...(side === 'sell' ? { supplier_kind: kind } : {}),
        crop,
        quantity: number(quantity),
        unit,
        grade,
        price_per_unit: number(price),
        deliver_by: date,
        place: place.trim(),
        note: note.trim(),
      })
      router.replace(`/contracts/posts/${post.id}`)
    } catch (err) {
      setError(messageFor(err, t, t('common.failed')))
    } finally {
      setBusy(false)
    }
  }

  const back = () => (router.canGoBack() ? router.back() : router.replace('/contracts'))
  return (
    <Screen header={<BackLink label={t('contracts.title')} onPress={back} />}>
      <Text variant="title">{t(`contracts.form.title.${side}`)}</Text>
      <Text color="muted">{t(`contracts.form.intro.${side}`)}</Text>

      {kinds.length > 1 ? (
        <ChipGroup
          single
          legend={t('contracts.form.as')}
          options={kinds.map((k) => ({ value: k, label: t(`contracts.kind.${k}`) }))}
          value={[kind]}
          onChange={(v) => v[0] && setKind(v[0] as SupplierKind)}
        />
      ) : null}
      <ChoiceField
        label={t('contracts.form.crop')}
        choices={crops}
        value={crop}
        onChange={setCrop}
        placeholder={t('contracts.form.cropPlaceholder')}
        error={missing.crop}
      />
      <ChipGroup
        single
        legend={t('contracts.form.unit')}
        options={UNITS.map((u) => ({ value: u, label: unitName(u, false, t) }))}
        value={[unit]}
        onChange={(v) => v[0] && setUnit(v[0] as ContractUnit)}
      />
      <View style={styles.pair}>
        <View style={styles.half}>
          <TextField
            label={t('contracts.form.quantity', { unit: unitName(unit, false, t) })}
            keyboardType="decimal-pad"
            value={quantity}
            onChangeText={setQuantity}
            error={missing.quantity}
          />
        </View>
        <View style={styles.half}>
          <TextField
            label={t('contracts.form.price', { unit: unitName(unit, true, t) })}
            keyboardType="decimal-pad"
            value={price}
            onChangeText={setPrice}
            error={missing.price}
          />
        </View>
      </View>
      <ChipGroup
        single
        legend={t('contracts.form.grade')}
        options={GRADES.map((g) => ({
          value: g,
          label: g ? t('market.grade', { grade: g }) : t('contracts.anyGrade'),
        }))}
        value={[grade]}
        onChange={(v) => setGrade((v[0] ?? '') as ContractGrade)}
      />
      <DateField label={t(`contracts.form.date.${side}`)} value={date} onChange={setDate} future error={missing.date} />
      <TextField
        label={t(`contracts.form.place.${side}`)}
        hint={t(`contracts.form.placeHint.${side}`)}
        value={place}
        onChangeText={setPlace}
        maxLength={150}
        error={missing.place}
      />
      <TextField
        label={t('contracts.form.note')}
        optional
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={1000}
      />
      {error ? <Message tone="risk">{error}</Message> : null}
      <Button label={t('contracts.form.post')} busy={busy} onPress={submit} />
    </Screen>
  )
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  half: { flexGrow: 1, flexBasis: 200 },
})
