import { router } from 'expo-router'
import { useEffect, useState } from 'react'

import { ApiError, OfflineError, useAuth } from '@/auth'
import * as api from '@/auth/api'
import { BackLink } from '@/components/back-link'
import { Button } from '@/components/button'
import { Message } from '@/components/message'
import { Screen } from '@/components/screen'
import { Text } from '@/components/text'
import { useI18n } from '@/i18n'
import type { SelfServeRole } from '@/onboarding'
import { RoleStep } from '@/screens/welcome/flow'

/** Adding another role to a set-up account, e.g. a farmer who also buys (the web's /add-role). */
export function AddRole() {
  const { t } = useI18n()
  const { user, reload } = useAuth()
  const [held, setHeld] = useState<SelfServeRole[] | null>(null)
  const [picked, setPicked] = useState<SelfServeRole | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    api
      .getProfiles()
      .then((profiles) => current && setHeld(profiles.map((p) => p.role)))
      .catch(
        (err) =>
          current &&
          setError(
            err instanceof OfflineError
              ? t('common.offline')
              : err instanceof ApiError
                ? err.message
                : t('common.failed'),
          ),
      )
    return () => {
      current = false
    }
  }, [attempt, t])

  // Back from a role's details goes to the list of roles first.
  const back = () => (picked ? setPicked(null) : router.canGoBack() ? router.back() : router.replace('/account'))

  return (
    <Screen backdrop glow="still" header={<BackLink label={t('common.back')} onPress={back} />}>
      <Text variant="title">{t('account.addRole.title')}</Text>
      {error ? (
        <>
          <Message tone="risk">{error}</Message>
          <Button
            variant="secondary"
            label={t('common.tryAgain')}
            onPress={() => {
              setError(null)
              setAttempt((a) => a + 1)
            }}
          />
        </>
      ) : !held || !user ? (
        <Text color="muted">{t('common.loading')}</Text>
      ) : (
        <RoleStep
          adding
          country={user.country}
          held={held}
          picked={picked}
          onPick={setPicked}
          onChosen={async () => {
            // The account's roles change; home shows the new one.
            await reload().catch(() => null)
            router.replace('/home')
          }}
        />
      )}
    </Screen>
  )
}
