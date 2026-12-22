/* eslint-disable import/no-extraneous-dependencies, ordered-imports/ordered-imports */
import '@testing-library/jest-dom'
import { fireEvent, render, screen } from '@testing-library/react'

import PreferencesTab, { getForumPreferencesUrl } from './PreferencesTab'

jest.mock('~/config', () => ({
    AppSubdomain: { forums: 'forums' },
    EnvironmentConfig: { ENV: 'dev', TC_DOMAIN: 'topcoder-dev.com' },
}), { virtual: true })

jest.mock('~/libs/ui', () => ({
    Button: (props: { label: string, onClick?: () => void }): JSX.Element => (
        <button type='button' onClick={props.onClick}>{props.label}</button>
    ),
}), { virtual: true })

jest.mock('../../../lib', () => ({
    ForumIcon: (): JSX.Element => <span />,
    SettingSection: (props: { actionElement: JSX.Element }): JSX.Element => props.actionElement,
}))

jest.mock('./MarketingPreferences', () => function (): JSX.Element {
    return <div />
})

describe('getForumPreferencesUrl', () => {
    it('opens the platform Forums app outside production', () => {
        expect(getForumPreferencesUrl('dev', 'topcoder-dev.com'))
            .toBe('https://forums.topcoder-dev.com')
        expect(getForumPreferencesUrl('qa', 'topcoder-qa.com'))
            .toBe('https://forums.topcoder-qa.com')
    })

    it('keeps the discussions preferences page in production', () => {
        expect(getForumPreferencesUrl('prod', 'topcoder.com'))
            .toBe('https://discussions.topcoder.com/profile/preferences')
    })
})

describe('PreferencesTab', () => {
    it('opens the dev Forums app instead of Vanilla from Go To Forum', () => {
        const open = jest.spyOn(window, 'open')
            .mockImplementation(jest.fn())
        render(<PreferencesTab />)

        fireEvent.click(screen.getByRole('button', { name: 'Go To Forum' }))

        expect(open)
            .toHaveBeenCalledWith('https://forums.topcoder-dev.com', '_blank')
        open.mockRestore()
    })
})
