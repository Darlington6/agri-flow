import { router } from 'expo-router'
import { StyleSheet, View } from 'react-native'

import { BackLink } from '@/components/back-link'
import { Icon } from '@/components/icon'
import { Screen } from '@/components/screen'
import { Text } from '@/components/text'
import { useI18n } from '@/i18n'
import { radius, space, usePalette } from '@/theme'

/**
 * Where notifications will gather (a new order, a contract offer, a delivery
 * on its way). None are sent yet, so it says what will show here.
 */
export function Notifications() {
  const { t } = useI18n()
  const palette = usePalette()
  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'))
  return (
    <Screen header={<BackLink label={t('common.back')} onPress={back} />}>
      <Text variant="title">{t('notifications.title')}</Text>
      <View style={[styles.empty, { borderColor: palette.border }]}>
        <Icon name="bell" color={palette.muted} size={28} />
        <Text variant="label">{t('notifications.empty.title')}</Text>
        <Text variant="small" color="muted" style={styles.center}>
          {t('notifications.empty.body')}
        </Text>
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  empty: {
    alignItems: 'center',
    gap: space.sm,
    padding: space.xl,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: radius.lg,
  },
  center: { textAlign: 'center' },
})
