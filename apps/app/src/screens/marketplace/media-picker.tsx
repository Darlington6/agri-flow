import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { Button } from '@/components/button'
import { Message } from '@/components/message'
import { Text } from '@/components/text'
import { useI18n } from '@/i18n'
import { MEDIA_LIMITS, preparePhoto, videoFile, videoProblem, type UploadFile } from '@/market/media'
import { radius, space, usePalette } from '@/theme'

/** A photo or video in the form: already on the listing, or picked and waiting to upload. */
export type PickedMedia =
  | { key: string; kind: 'image' | 'video'; saved: true; id: number; url: string }
  | { key: string; kind: 'image' | 'video'; saved: false; file: UploadFile }

let next = 0

/**
 * Photos (from the camera or the gallery) and one video (from the gallery:
 * recording in the app would need the microphone too). Photos are shrunk
 * as they're added; the first item is the cover.
 */
export function MediaPicker({ value, onChange }: { value: PickedMedia[]; onChange: (next: PickedMedia[]) => void }) {
  const { t } = useI18n()
  const palette = usePalette()
  const [working, setWorking] = useState(false)
  const [problems, setProblems] = useState<string[]>([])

  const photos = value.filter((m) => m.kind === 'image').length
  const videos = value.length - photos

  async function add(camera: boolean) {
    const permission = camera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permission.granted) return
    const result = camera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: videos < MEDIA_LIMITS.videos ? ['images', 'videos'] : ['images'],
          allowsMultipleSelection: true,
          selectionLimit: MEDIA_LIMITS.photos + MEDIA_LIMITS.videos - value.length,
          quality: 1,
          videoMaxDuration: MEDIA_LIMITS.videoSeconds,
        })
    if (result.canceled) return
    setWorking(true)
    const found: string[] = []
    let list = [...value]
    for (const asset of result.assets) {
      const isVideo = asset.type === 'video'
      const have = list.filter((m) => m.kind === (isVideo ? 'video' : 'image')).length
      if (isVideo) {
        const problem = videoProblem(asset)
        if (have >= MEDIA_LIMITS.videos) found.push(t('market.form.oneVideo'))
        else if (problem) found.push(t(problem === 'long' ? 'market.form.tooLong' : 'market.form.tooLarge'))
        else list = [...list, { key: `new-${next++}`, kind: 'video', saved: false, file: videoFile(asset) }]
        continue
      }
      if (have >= MEDIA_LIMITS.photos) {
        found.push(t('market.form.tooMany'))
        continue
      }
      try {
        const file = await preparePhoto(asset)
        list = [...list, { key: `new-${next++}`, kind: 'image', saved: false, file }]
      } catch {
        found.push(t('common.failed'))
      }
    }
    setProblems([...new Set(found)])
    onChange(list)
    setWorking(false)
  }

  const full = photos >= MEDIA_LIMITS.photos && videos >= MEDIA_LIMITS.videos
  return (
    <View style={styles.stack}>
      {value.length ? (
        <View style={styles.grid}>
          {value.map((m, index) => (
            <View key={m.key} style={[styles.tile, { borderColor: palette.border }]}>
              {m.kind === 'image' ? (
                <Image source={{ uri: m.saved ? m.url : m.file.uri }} style={styles.fill} contentFit="cover" />
              ) : (
                <View style={[styles.fill, styles.video]}>
                  <Text style={styles.onDark}>▶</Text>
                </View>
              )}
              {index === 0 ? (
                <View style={[styles.chip, styles.topLeft]}>
                  <Text variant="caption" style={styles.onDark}>
                    {t('market.form.cover')}
                  </Text>
                </View>
              ) : (
                <Pressable
                  role="button"
                  accessibilityLabel={t('market.form.makeCover')}
                  onPress={() => onChange([m, ...value.filter((x) => x.key !== m.key)])}
                  style={[styles.round, styles.topLeft]}
                >
                  <Text style={styles.onDark}>★</Text>
                </Pressable>
              )}
              <Pressable
                role="button"
                accessibilityLabel={t('market.form.remove')}
                onPress={() => onChange(value.filter((x) => x.key !== m.key))}
                style={[styles.round, styles.topRight]}
              >
                <Text style={styles.onDark}>✕</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {!full ? (
        <>
          <Text variant="caption" color="muted">
            {t('market.form.mediaHint')}
          </Text>
          <View style={styles.buttons}>
            {photos < MEDIA_LIMITS.photos ? (
              <Button
                variant="secondary"
                style={styles.flex}
                disabled={working}
                label={t('market.form.takePhoto')}
                onPress={() => void add(true)}
              />
            ) : null}
            <Button
              variant="secondary"
              style={styles.flex}
              busy={working}
              label={t('market.form.choose')}
              onPress={() => void add(false)}
            />
          </View>
        </>
      ) : null}
      {problems.map((p) => (
        <Message key={p} tone="risk">
          {p}
        </Message>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: { width: 104, height: 104, borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  fill: { width: '100%', height: '100%' },
  video: { backgroundColor: '#1d2a22', alignItems: 'center', justifyContent: 'center' },
  onDark: { color: '#ffffff' },
  chip: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: radius.pill, paddingHorizontal: 8 },
  round: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topLeft: { top: 4, left: 4 },
  topRight: { top: 4, right: 4 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  flex: { flexGrow: 1, flexBasis: 160 },
})
