import { router } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { useAuth } from '@/auth'
import * as api from '@/auth/api'
import { BackLink } from '@/components/back-link'
import { Button } from '@/components/button'
import { Checkbox } from '@/components/checkbox'
import { ChipGroup } from '@/components/chip-group'
import { ChoiceField } from '@/components/choice-field'
import { DateField } from '@/components/date-field'
import { Message } from '@/components/message'
import { Screen } from '@/components/screen'
import { Text } from '@/components/text'
import { TextField } from '@/components/text-field'
import { useI18n } from '@/i18n'
import { CATEGORIES, UNITS_FOR } from '@/market/listings'
import type { Listing, ListingCategory, ListingInput, ListingUnit } from '@/market/types'
import type { Option } from '@/onboarding'
import { presetPeriod, type HarvestRecord } from '@/production/harvests'
import { radius, space, usePalette } from '@/theme'

import { describeQuantity, messageFor } from '../harvests/parts'
import { dateText, unitName } from './format'
import { MediaPicker, type PickedMedia } from './media-picker'

type Draft = ListingInput
type Region = { name: string; districts: string[] }
type Missing = Partial<Record<'other_kind' | 'title' | 'crop' | 'amounts' | 'district', string>>

const EMPTY: Draft = {
  category: 'produce',
  other_kind: '',
  title: '',
  description: '',
  crop: '',
  grade: '',
  quantity: '',
  unit: 'kg',
  price_per_unit: '',
  negotiable: false,
  for_hire: false,
  region: '',
  district: '',
  available_from: null,
}

function draftOf(listing: Listing): Draft {
  return {
    category: listing.category,
    other_kind: listing.other_kind,
    title: listing.title,
    description: listing.description,
    crop: listing.crop,
    grade: listing.grade,
    quantity: String(Number(listing.quantity)),
    unit: listing.unit,
    price_per_unit: String(Number(listing.price_per_unit)),
    negotiable: listing.negotiable,
    for_hire: listing.for_hire,
    region: listing.region,
    district: listing.district,
    available_from: listing.available_from,
  }
}

/** A new listing, or editing one (`id`). Photos upload after the listing is saved. */
export function ListingForm({ id }: { id?: number }) {
  const { t } = useI18n()
  const { user } = useAuth()
  const [existing, setExisting] = useState<Listing | null>(null)
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [media, setMedia] = useState<PickedMedia[]>([])
  const [crops, setCrops] = useState<Option[]>([])
  const [regions, setRegions] = useState<Region[] | null>(null)
  const [harvests, setHarvests] = useState<HarvestRecord[]>([])
  const [missing, setMissing] = useState<Missing>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const country = user?.country

  useEffect(() => {
    if (!country) return
    api
      .getSetupOptions(country)
      .then((options) => {
        setCrops(options.crops)
        setRegions(options.regions)
      })
      .catch((err) => setLoadError(messageFor(err, t, t('common.failed'))))
    // Where the seller is, from their profile, for a new listing.
    api
      .getProfiles()
      .then((profiles) => {
        const own = profiles.find((p) => p.role === 'cooperative') ?? profiles.find((p) => p.role === 'farmer')
        if (!id && own && 'region' in own) {
          setDraft((d) => ({ ...d, region: d.region || own.region, district: d.district || (own.district ?? '') }))
        }
        const period = presetPeriod('year')
        if (profiles.some((p) => p.role === 'cooperative')) {
          api
            .getCooperativeHarvests(period)
            .then((r) => setHarvests(r.members.flatMap((m) => m.harvests).slice(0, 12)))
            .catch(() => {})
        } else if (profiles.some((p) => p.role === 'farmer')) {
          api
            .getHarvests(period)
            .then((r) => setHarvests(r.harvests.slice(0, 12)))
            .catch(() => {})
        }
      })
      .catch(() => {})
  }, [country, id, t])

  useEffect(() => {
    if (!id) return
    api
      .getListing(id)
      .then((listing) => {
        if (!listing.is_mine) return router.replace(`/marketplace/${id}`)
        setExisting(listing)
        setDraft(draftOf(listing))
        setMedia(listing.media.map((m) => ({ key: `saved-${m.id}`, kind: m.kind, saved: true, id: m.id, url: m.url })))
      })
      .catch((err) => setLoadError(messageFor(err, t, t('market.detail.missing'))))
  }, [id, t])

  const set = (changes: Partial<Draft>) => setDraft((d) => ({ ...d, ...changes }))
  const units = UNITS_FOR[draft.category]
  const priceUnit: ListingUnit = draft.category === 'equipment' && draft.for_hire ? 'day' : draft.unit
  const districts = useMemo(
    () => regions?.find((r) => r.name === draft.region)?.districts ?? [],
    [regions, draft.region],
  )

  function chooseCategory(category: ListingCategory) {
    set({
      category,
      unit: UNITS_FOR[category].includes(draft.unit) ? draft.unit : UNITS_FOR[category][0],
      grade: category === 'produce' ? draft.grade : '',
      for_hire: category === 'equipment' ? draft.for_hire : false,
    })
  }

  function fromHarvest(harvestId: string) {
    const h = harvests.find((x) => String(x.id) === harvestId)
    if (!h) return
    set({
      crop: h.crop,
      grade: h.grade,
      quantity: String(Number(h.quantity)),
      unit: h.unit,
      title: draft.title.trim()
        ? draft.title
        : `${h.crop_label}${h.grade ? `, ${t('market.grade', { grade: h.grade }).toLowerCase()}` : ''}: ${describeQuantity(h, t)}`,
    })
  }

  function check(): Missing {
    const found: Missing = {}
    if (draft.category === 'other' && !draft.other_kind.trim()) found.other_kind = t('market.form.otherKindMissing')
    if (!draft.title.trim()) found.title = t('market.form.titleMissing')
    if ((draft.category === 'produce' || draft.category === 'residue') && !draft.crop)
      found.crop = t('market.form.cropMissing')
    if (!(Number(draft.quantity.replace(',', '.')) > 0) || !(Number(draft.price_per_unit.replace(',', '.')) > 0))
      found.amounts = t('market.form.amountsMissing')
    if (!draft.region || !draft.district) found.district = t('market.form.placeMissing')
    return found
  }

  async function save() {
    const found = check()
    setMissing(found)
    if (Object.keys(found).length) return
    setBusy(true)
    setError(null)
    const input: Draft = {
      ...draft,
      unit: priceUnit,
      quantity: draft.quantity.replace(',', '.'),
      price_per_unit: draft.price_per_unit.replace(',', '.'),
      other_kind: draft.category === 'other' ? draft.other_kind.trim() : '',
      crop: draft.category === 'equipment' ? '' : draft.crop,
    }
    try {
      const saved = existing ? await api.updateListing(existing.id, input) : await api.createListing(input)
      const photos = await syncMedia(saved, existing, media)
      router.replace(photos === 'ok' ? `/marketplace/${saved.id}` : `/marketplace/${saved.id}?photos=${photos}`)
    } catch (err) {
      setError(messageFor(err, t, t('common.failed')))
      setBusy(false)
    }
  }

  const back = () => (router.canGoBack() ? router.back() : router.replace('/marketplace'))
  if (loadError) {
    return (
      <Screen header={<BackLink label={t('common.back')} onPress={back} />}>
        <Message tone="risk">{loadError}</Message>
      </Screen>
    )
  }
  if (id && !existing) {
    return (
      <Screen header={<BackLink label={t('common.back')} onPress={back} />}>
        <Text color="muted">{t('common.loading')}</Text>
      </Screen>
    )
  }

  return (
    <Screen header={<BackLink label={t('common.back')} onPress={back} />}>
      <Text variant="title">{existing ? t('market.form.editTitle') : t('market.form.newTitle')}</Text>
      <Text color="muted">{existing ? t('market.form.editBody') : t('market.form.newBody')}</Text>

      <Section>
        <ChipGroup
          single
          legend={t('market.form.what')}
          options={CATEGORIES.map((c) => ({ value: c, label: t(`market.category.${c}`) }))}
          value={[draft.category]}
          onChange={([category]) => category && chooseCategory(category as ListingCategory)}
        />
        <Text variant="caption" color="muted">
          {t(`market.blurb.${draft.category}`)}
        </Text>
        {draft.category === 'other' ? (
          <TextField
            label={t('market.form.otherKind')}
            placeholder={t('market.form.otherKindPlaceholder')}
            maxLength={60}
            value={draft.other_kind}
            onChangeText={(other_kind) => set({ other_kind })}
            error={missing.other_kind}
          />
        ) : null}
        {draft.category === 'produce' && harvests.length && !existing ? (
          <ChoiceField
            label={t('market.form.fromHarvest')}
            placeholder={t('market.form.chooseHarvest')}
            choices={harvests.map((h) => ({
              value: String(h.id),
              label: `${h.crop_label}, ${describeQuantity(h, t)} (${dateText(h.harvested_on)})`,
            }))}
            value=""
            onChange={fromHarvest}
          />
        ) : null}
        {draft.category === 'equipment' ? (
          <ChipGroup
            single
            legend={t('market.form.sale')}
            options={[
              { value: 'sale', label: t('market.form.sale') },
              { value: 'hire', label: t('market.form.hire') },
            ]}
            value={[draft.for_hire ? 'hire' : 'sale']}
            onChange={([choice]) => set({ for_hire: choice === 'hire', unit: 'piece' })}
          />
        ) : null}
      </Section>

      <Section>
        <Text variant="label">{t('market.form.media')}</Text>
        <MediaPicker value={media} onChange={setMedia} />
      </Section>

      <Section>
        <Text variant="label">{t('market.form.details')}</Text>
        <TextField
          label={t('market.form.title')}
          placeholder={t('market.form.titlePlaceholder')}
          maxLength={120}
          value={draft.title}
          onChangeText={(title) => set({ title })}
          error={missing.title}
        />
        {draft.category !== 'equipment' ? (
          <ChoiceField
            label={
              draft.category === 'produce' || draft.category === 'residue'
                ? t('market.form.crop')
                : t('market.form.cropOptional')
            }
            searchLabel={t('common.searchCrops')}
            choices={[{ value: '', label: '—' }, ...crops]}
            value={draft.crop}
            onChange={(crop) => set({ crop })}
            error={missing.crop}
          />
        ) : null}
        {draft.category === 'produce' ? (
          <ChipGroup
            single
            legend={t('market.form.grade')}
            options={[
              { value: '', label: t('market.form.notGraded') },
              { value: 'A', label: t('market.grade', { grade: 'A' }) },
              { value: 'B', label: t('market.grade', { grade: 'B' }) },
              { value: 'C', label: t('market.grade', { grade: 'C' }) },
            ]}
            value={[draft.grade]}
            onChange={([grade]) => set({ grade: (grade ?? '') as Draft['grade'] })}
          />
        ) : null}
        <TextField
          label={t('market.form.description')}
          placeholder={t('market.form.descriptionPlaceholder')}
          multiline
          maxLength={2000}
          value={draft.description}
          onChangeText={(description) => set({ description })}
        />
      </Section>

      <Section>
        <Text variant="label">{t('market.form.amounts')}</Text>
        <TextField
          label={
            draft.category === 'equipment'
              ? draft.for_hire
                ? t('market.form.howManyHire')
                : t('market.form.howMany')
              : t('market.form.quantity')
          }
          keyboardType="decimal-pad"
          value={draft.quantity}
          onChangeText={(quantity) => set({ quantity })}
        />
        {draft.category !== 'equipment' ? (
          <ChipGroup
            single
            legend={t('market.form.unit')}
            options={units.map((u) => ({ value: u, label: unitName(u, false, t) }))}
            value={[draft.unit]}
            onChange={([unit]) => unit && set({ unit: unit as ListingUnit })}
          />
        ) : null}
        <TextField
          label={t('market.form.price', {
            unit: unitName(priceUnit, true, t),
            currency: currencyHint(existing, user?.country),
          })}
          keyboardType="number-pad"
          value={draft.price_per_unit}
          onChangeText={(price_per_unit) => set({ price_per_unit })}
          error={missing.amounts}
        />
        <Checkbox
          checked={draft.negotiable}
          onChange={(negotiable) => set({ negotiable })}
          label={t('market.form.negotiable')}
        >
          <Text>{t('market.form.negotiable')}</Text>
        </Checkbox>
      </Section>

      <Section>
        <Text variant="label">{t('market.form.where')}</Text>
        {regions ? (
          <>
            <ChoiceField
              label={t('market.form.region')}
              choices={regions.map((r) => ({ value: r.name, label: r.name }))}
              value={draft.region}
              onChange={(region) => set({ region, district: '' })}
            />
            <ChoiceField
              label={t('market.form.district')}
              choices={districts.map((d) => ({ value: d, label: d }))}
              value={draft.district}
              onChange={(district) => set({ district })}
              disabled={!draft.region}
              error={missing.district}
            />
          </>
        ) : (
          <>
            <TextField
              label={t('market.form.region')}
              value={draft.region}
              onChangeText={(region) => set({ region })}
            />
            <TextField
              label={t('market.form.district')}
              value={draft.district}
              onChangeText={(district) => set({ district })}
              error={missing.district}
            />
          </>
        )}
        <DateField
          future
          label={t('market.form.availableFrom')}
          value={draft.available_from ?? ''}
          onChange={(value) => set({ available_from: value || null })}
        />
      </Section>

      {error ? <Message tone="risk">{error}</Message> : null}
      <Button
        label={
          busy && media.some((m) => !m.saved)
            ? t('market.form.uploading')
            : existing
              ? t('market.form.save')
              : t('market.form.post')
        }
        busy={busy}
        onPress={save}
      />
      <Button variant="secondary" label={t('market.form.cancel')} onPress={back} />
    </Screen>
  )
}

/** The currency a price is in: the listing's, or the seller's country's. */
function currencyHint(existing: Listing | null, country: string | undefined): string {
  if (existing) return existing.currency
  const byCountry: Record<string, string> = { RW: 'RWF', KE: 'KES', UG: 'UGX', TZ: 'TZS', GH: 'GHS', NG: 'NGN' }
  return (country && byCountry[country]) || '—'
}

/**
 * Brings the listing's photos in line with the form: removes what was taken
 * out, uploads what's new, then puts them in the form's order (the first is
 * the cover). The listing is saved either way; failures are reported.
 */
async function syncMedia(
  saved: Listing,
  existing: Listing | null,
  media: PickedMedia[],
): Promise<'ok' | 'failed' | 'off'> {
  const keep = new Set(media.flatMap((m) => (m.saved ? [m.id] : [])))
  for (const old of existing?.media ?? []) {
    if (!keep.has(old.id)) await api.removeListingMedia(saved.id, old.id)
  }
  const ids = new Map<string, number>()
  let known = new Set(saved.media.map((m) => m.id))
  let outcome: 'ok' | 'failed' | 'off' = 'ok'
  for (const m of media) {
    if (m.saved) {
      ids.set(m.key, m.id)
      continue
    }
    try {
      const after = await api.addListingMedia(saved.id, m.file)
      const added = after.media.find((x) => !known.has(x.id))
      if (added) ids.set(m.key, added.id)
      known = new Set(after.media.map((x) => x.id))
    } catch (err) {
      outcome = err instanceof api.ApiError && /switched on/.test(err.message) ? 'off' : 'failed'
      if (outcome === 'off') break
    }
  }
  const order = media.flatMap((m) => (ids.has(m.key) ? [ids.get(m.key)!] : []))
  if (order.length > 1 && outcome === 'ok') await api.orderListingMedia(saved.id, order)
  return outcome
}

function Section({ children }: { children: React.ReactNode }) {
  const palette = usePalette()
  return (
    <View style={[styles.card, { borderColor: palette.border, backgroundColor: palette.surface }]}>{children}</View>
  )
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space.md, gap: space.md },
})
