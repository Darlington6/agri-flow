import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native'

import { useAuth } from '@/auth'
import * as api from '@/auth/api'
import { BackLink } from '@/components/back-link'
import { Button } from '@/components/button'
import { Checkbox } from '@/components/checkbox'
import { ChoiceField } from '@/components/choice-field'
import { Message } from '@/components/message'
import { Screen } from '@/components/screen'
import { Text } from '@/components/text'
import { inputStyle } from '@/components/text-field'
import { useI18n } from '@/i18n'
import { CATEGORIES, columnsFor, NO_FILTERS, queryFor } from '@/market/listings'
import type { Listing, ListingCategory, ListingFilters, SortKey } from '@/market/types'
import type { Option } from '@/onboarding'
import { radius, space, usePalette, wideContentWidth } from '@/theme'

import { messageFor } from '../harvests/parts'
import { ListingCard } from './card'

const SORTS: SortKey[] = ['newest', 'price-low', 'price-high']

/**
 * The marketplace, as on the web (/marketplace): everyone browses what's
 * for sale in their country; farmers and cooperatives post listings.
 */
export function Marketplace() {
  const { t } = useI18n()
  const { user } = useAuth()
  const palette = usePalette()
  const { width: windowWidth } = useWindowDimensions()
  const [filters, setFilters] = useState<ListingFilters>(NO_FILTERS)
  const [search, setSearch] = useState('')
  const [listings, setListings] = useState<Listing[] | null>(null)
  const [counts, setCounts] = useState<Partial<Record<ListingCategory | 'all', number>>>({})
  const [canSell, setCanSell] = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [crops, setCrops] = useState<Option[]>([])
  const [regions, setRegions] = useState<string[]>([])
  const [gridWidth, setGridWidth] = useState(Math.min(windowWidth, wideContentWidth) - 2 * space.lg)
  const country = user?.country

  useEffect(() => {
    if (!country) return
    api
      .getSetupOptions(country)
      .then((options) => {
        setCrops(options.crops)
        setRegions(options.regions?.map((r) => r.name) ?? [])
      })
      .catch(() => {})
  }, [country])

  // Typing waits a moment before searching, so each letter isn't a request.
  useEffect(() => {
    const timer = setTimeout(() => setFilters((f) => (f.search === search ? f : { ...f, search })), 350)
    return () => clearTimeout(timer)
  }, [search])

  useEffect(() => {
    let current = true
    api
      .getListings(queryFor(filters))
      .then((result) => {
        if (!current) return
        setError(null)
        setListings(result.listings)
        setCounts(result.counts)
        setCanSell(result.can_sell)
      })
      .catch((err) => current && setError(messageFor(err, t, t('market.loadFailed'))))
    return () => {
      current = false
    }
  }, [filters, t])

  const set = <K extends keyof ListingFilters>(key: K, value: ListingFilters[K]) =>
    setFilters((f) => ({ ...f, [key]: value }))
  const filtered = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS)
  const columns = columnsFor(gridWidth + 2 * space.lg)
  const cardWidth = Math.floor((gridWidth - space.md * (columns - 1)) / columns)
  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'))
  const tabs: (ListingCategory | 'all')[] = ['all', ...CATEGORIES]
  // Shown on the Filters button, so folded-away filters aren't forgotten.
  const activeFilters = [
    filters.crop,
    filters.region,
    filters.sort !== NO_FILTERS.sort,
    filters.includeSold,
    filters.mine,
  ].filter(Boolean).length

  const header = (
    <View style={[styles.bar, { borderBottomColor: palette.border }]}>
      <BackLink label={t('common.back')} onPress={back} />
      <View style={styles.searchRow}>
        <TextInput
          accessibilityLabel={t('market.searchLabel')}
          placeholder={t('market.search')}
          placeholderTextColor={palette.muted}
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
          autoCorrect={false}
          maxFontSizeMultiplier={2}
          style={[
            inputStyle,
            styles.search,
            { color: palette.text, backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        />
        <Pressable
          role="button"
          aria-expanded={showFilters}
          accessibilityLabel={activeFilters ? t('market.filtersOn', { count: activeFilters }) : t('market.filters')}
          onPress={() => setShowFilters((v) => !v)}
          style={({ pressed }) => [
            styles.filtersButton,
            {
              borderColor: showFilters ? palette.link : palette.border,
              backgroundColor: pressed ? palette.canvas : palette.surface,
            },
          ]}
        >
          <Text variant="label" style={{ color: showFilters ? palette.link : palette.text }}>
            {t('market.filters')}
          </Text>
          {activeFilters ? (
            <View aria-hidden style={[styles.badge, { backgroundColor: palette.action }]}>
              <Text variant="caption" color="onAction">
                {String(activeFilters)}
              </Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      {/* Scrolls sideways on a phone instead of wrapping into a tall block. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
        {tabs.map((key) => {
          const on = filters.category === key
          return (
            <Pressable
              key={key}
              role="radio"
              aria-checked={on}
              onPress={() => set('category', key)}
              style={[
                styles.tab,
                {
                  borderColor: on ? palette.link : palette.border,
                  backgroundColor: on ? palette.canvas : palette.surface,
                },
              ]}
            >
              <Text variant="label" style={{ color: on ? palette.link : palette.text }}>
                {t(`market.category.${key}`)}
              </Text>
              <Text variant="caption" color="muted">
                {String(counts[key] ?? 0)}
              </Text>
            </Pressable>
          )
        })}
      </ScrollView>

      {showFilters ? (
        <View style={styles.panel}>
          <View style={styles.filters}>
            <View style={styles.filter}>
              <ChoiceField
                label={t('market.filter.crop')}
                searchLabel={t('common.searchCrops')}
                choices={[{ value: '', label: t('market.filter.allCrops') }, ...crops]}
                value={filters.crop}
                onChange={(crop) => set('crop', crop)}
              />
            </View>
            {regions.length ? (
              <View style={styles.filter}>
                <ChoiceField
                  label={t('market.filter.region')}
                  choices={[
                    { value: '', label: t('market.filter.allRegions') },
                    ...regions.map((r) => ({ value: r, label: r })),
                  ]}
                  value={filters.region}
                  onChange={(region) => set('region', region)}
                />
              </View>
            ) : null}
            <View style={styles.filter}>
              <ChoiceField
                label={t('market.filter.sort')}
                choices={SORTS.map((s) => ({ value: s, label: t(`market.sort.${s}`) }))}
                value={filters.sort}
                onChange={(sort) => set('sort', sort as SortKey)}
              />
            </View>
          </View>
          <View style={styles.checks}>
            <Checkbox
              checked={filters.includeSold}
              onChange={(v) => set('includeSold', v)}
              label={t('market.filter.sold')}
            >
              <Text>{t('market.filter.sold')}</Text>
            </Checkbox>
            {canSell ? (
              <Checkbox checked={filters.mine} onChange={(v) => set('mine', v)} label={t('market.filter.mine')}>
                <Text>{t('market.filter.mine')}</Text>
              </Checkbox>
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  )

  // Search, categories and filters sit in the header, so they stay at the
  // top while the list scrolls; the filters fold away to keep it short.
  return (
    <Screen wide header={header}>
      <View style={styles.titleRow}>
        <View style={styles.flex}>
          <Text variant="title">{t('market.title')}</Text>
          <Text color="muted">{t('market.subtitle')}</Text>
        </View>
        {canSell ? <Button label={t('market.new')} onPress={() => router.push('/marketplace/new')} /> : null}
      </View>
      {filters.category !== 'all' ? (
        <Text variant="caption" color="muted">
          {t(`market.blurb.${filters.category}`)}
        </Text>
      ) : null}

      {error ? <Message tone="risk">{error}</Message> : null}
      {!listings && !error ? <Text color="muted">{t('common.loading')}</Text> : null}
      {listings ? (
        <Text variant="small" color="muted" aria-live="polite">
          {listings.length === 1 ? t('market.count.one') : t('market.count.many', { count: listings.length })}
        </Text>
      ) : null}

      <View style={styles.grid} onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}>
        {listings?.map((listing) => (
          <ListingCard key={listing.id} listing={listing} width={cardWidth} />
        ))}
      </View>

      {listings && listings.length === 0 ? (
        <View style={[styles.empty, { borderColor: palette.border }]}>
          <Text variant="label">{filtered ? t('market.none.title') : t('market.empty.title')}</Text>
          <Text variant="small" color="muted" style={styles.centerText}>
            {filtered ? t('market.none.body') : t('market.empty.body')}
          </Text>
          {filtered ? (
            <Button
              variant="secondary"
              label={t('market.clear')}
              onPress={() => {
                setSearch('')
                setFilters(NO_FILTERS)
              }}
            />
          ) : null}
        </View>
      ) : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  bar: { gap: space.sm, paddingBottom: space.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  searchRow: { flexDirection: 'row', gap: space.sm },
  search: { flex: 1 },
  filtersButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 48,
    paddingHorizontal: space.md,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  badge: { minWidth: 20, paddingHorizontal: 6, borderRadius: radius.pill, alignItems: 'center' },
  panel: { gap: space.sm },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: space.md },
  flex: { flex: 1, minWidth: 240, gap: space.xs },
  tabs: { gap: space.sm, paddingVertical: 2 },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 44,
    paddingHorizontal: space.md,
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  filter: { flexGrow: 1, flexBasis: 140 },
  checks: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  empty: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: radius.lg,
    padding: space.xl,
    alignItems: 'center',
    gap: space.sm,
  },
  centerText: { textAlign: 'center' },
})
