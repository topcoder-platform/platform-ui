/* eslint-disable max-len */
import { FC } from 'react'

import { Button } from '~/libs/ui'
import { AppSubdomain, EnvironmentConfig } from '~/config'

import { ForumIcon, SettingSection } from '../../../lib'

import MarketingPreferences from './MarketingPreferences'
import styles from './PreferencesTab.module.scss'

/**
 * Resolves where the "Go To Forum" button sends the member.
 * Production keeps the established Vanilla preferences page on discussions.topcoder.com;
 * every other environment uses the platform-ui Forums app on its `forums` subdomain,
 * because the dev Vanilla instance is no longer the member-facing forum.
 *
 * @param env environment name, defaults to `EnvironmentConfig.ENV`.
 * @param tcDomain Topcoder domain, defaults to `EnvironmentConfig.TC_DOMAIN`.
 * @returns absolute forum URL for the environment.
 */
export function getForumPreferencesUrl(
    env: string = EnvironmentConfig.ENV,
    tcDomain: string = EnvironmentConfig.TC_DOMAIN,
): string {
    return env === 'prod'
        ? `https://discussions.${tcDomain}/profile/preferences`
        : `https://${AppSubdomain.forums}.${tcDomain}`
}

/** Renders member email choices and the forum link; has no inputs and handles no API errors directly. */
const PreferencesTab: FC<any> = () => {
    function handleGoToForumPreferences(): void {
        window.open(getForumPreferencesUrl(), '_blank')
    }

    return (
        <div className={styles.container}>
            <h3>PLATFORM PREFERENCES</h3>

            <div className={styles.content}>
                <MarketingPreferences />
                <SettingSection
                    leftElement={(
                        <div className={styles.imageWrap}>
                            <ForumIcon />
                        </div>
                    )}
                    title='Forum'
                    infoText='To setup your forum preferences, please click the “Go To Forum” button.'
                    actionElement={(
                        <Button
                            label='Go To Forum'
                            secondary
                            size='lg'
                            className={styles.sectionButton}
                            onClick={handleGoToForumPreferences}
                        />
                    )}
                />
            </div>
        </div>
    )
}

export default PreferencesTab
