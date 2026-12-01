/* eslint-disable import/no-extraneous-dependencies */
import { render, screen } from '@testing-library/react'

import { TimesheetEngagementLink, TimesheetWorkPeriodLink } from './TimesheetEngagementLink'

jest.mock('~/libs/ui', () => ({
    IconOutline: {
        ExternalLinkIcon: () => <></>,
    },
}), {
    virtual: true,
})
jest.mock('../../../config/routes.config', () => ({
    rootRoute: '/work',
}))
jest.mock('../../constants', () => ({
    ENGAGEMENTS_APP_URL: 'https://engagements.test',
}))

describe('TimesheetEngagementLink', () => {
    it('links the engagement name to the engagement view page, in a new tab', () => {
        render(
            <TimesheetEngagementLink
                engagementId='eng 1'
                engagementTitle='Senior Frontend Engineer'
                projectId='100315'
            />,
        )

        const link = screen.getByRole('link', { name: 'Senior Frontend Engineer' })

        expect(link.getAttribute('href'))
            .toBe('/work/projects/100315/engagements/eng%201/view')
        expect(link.getAttribute('target'))
            .toBe('_blank')
        expect(link.getAttribute('rel'))
            .toBe('noreferrer noopener')
    })

    it('shows the plain name when the row cannot identify the engagement', () => {
        render(<TimesheetEngagementLink engagementId='eng1' engagementTitle='Data Engineer' />)

        expect(screen.getByText('Data Engineer'))
            .toBeTruthy()
        expect(screen.queryByRole('link'))
            .toBeNull()
    })

    it('falls back to a dash without a title', () => {
        render(<TimesheetEngagementLink engagementId='eng1' engagementTitle='' projectId='100315' />)

        expect(screen.getByRole('link', { name: '-' }))
            .toBeTruthy()
    })
})

describe('TimesheetWorkPeriodLink', () => {
    it('links the work period to the assignee timesheet in the Engagements Portal, in a new tab', () => {
        render(
            <TimesheetWorkPeriodLink
                assignmentId='asg 1'
                engagementId='eng1'
                workPeriod='Oct 5, 2026 - Oct 9, 2026'
            />,
        )

        const link = screen.getByRole('link', { name: 'Oct 5, 2026 - Oct 9, 2026' })

        expect(link.getAttribute('href'))
            .toBe('https://engagements.test/eng1/timesheets/asg%201')
        expect(link.getAttribute('target'))
            .toBe('_blank')
    })

    it('opens the timesheet on the given status filter', () => {
        render(
            <TimesheetWorkPeriodLink
                assignmentId='asg1'
                engagementId='eng1'
                status='APPROVED'
                workPeriod='Oct 5, 2026 - Oct 9, 2026'
            />,
        )

        expect(screen.getByRole('link', { name: 'Oct 5, 2026 - Oct 9, 2026' })
            .getAttribute('href'))
            .toBe('https://engagements.test/eng1/timesheets/asg1?status=APPROVED')
    })

    it('shows the plain period when the row cannot identify the timesheet', () => {
        render(<TimesheetWorkPeriodLink engagementId='eng1' workPeriod='Oct 5, 2026 - Oct 9, 2026' />)

        expect(screen.getByText('Oct 5, 2026 - Oct 9, 2026'))
            .toBeTruthy()
        expect(screen.queryByRole('link'))
            .toBeNull()
    })
})
