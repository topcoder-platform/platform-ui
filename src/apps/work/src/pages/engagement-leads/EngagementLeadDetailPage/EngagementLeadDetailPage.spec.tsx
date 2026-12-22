/* eslint-disable import/no-extraneous-dependencies, ordered-imports/ordered-imports, react/jsx-no-bind */
import '@testing-library/jest-dom'

import React from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import {
    EngagementLead,
    EngagementLeadStatus,
    EngagementLeadStatusInitiator,
    EngagementLeadStatusUpdate,
    EngagementLeadType,
} from '../../../lib/models/EngagementLead.model'
import {
    fetchEngagementLeadById,
    updateEngagementLeadStatus,
} from '../../../lib/services/engagement-leads.service'

import { fetchEngagement } from '../../../lib/services/engagements.service'
import { openResolvedUrlInNewTab } from '../../../lib/utils/navigation.utils'

import { EngagementLeadDetailPage } from './EngagementLeadDetailPage'

jest.mock('~/apps/review/src/lib/components/PageWrapper', () => ({
    PageWrapper: (props: { children?: React.ReactNode, pageTitle: string }) => (
        <div>
            <h1>{props.pageTitle}</h1>
            {props.children}
        </div>
    ),
}), { virtual: true })
jest.mock('~/libs/ui', () => ({
    Button: (props: {
        children?: React.ReactNode
        disabled?: boolean
        label?: string
        onClick?: () => void
    }) => (
        <button disabled={props.disabled} onClick={props.onClick} type='button'>
            {props.children ?? props.label}
        </button>
    ),
    IconOutline: {
        CalculatorIcon: () => <svg />,
        DocumentAddIcon: () => <svg />,
    },
    Tooltip: (props: { children?: React.ReactNode }) => <>{props.children}</>,
}), { virtual: true })
jest.mock('../../../lib/components/EngagementLeadNotesModal', () => ({
    EngagementLeadNotesModal: (props: {
        lead: { id: string, notes?: unknown[] }
        onSaved: (lead: unknown) => void
    }) => (
        <div role='dialog' aria-label='Notes'>
            {`Notes for ${props.lead.id}`}
            <button
                onClick={() => props.onSaved({ ...props.lead, notes: [{ id: 'note-1' }] })}
                type='button'
            >
                Save note
            </button>
        </div>
    ),
}))
jest.mock('../../../lib/components/FlexiTalentCalculatorModal', () => ({
    FlexiTalentCalculatorModal: (props: { lead: { id: string }, onClose: () => void }) => (
        <div role='dialog' aria-label='Calculator'>
            {`Calculator for ${props.lead.id}`}
            <button onClick={props.onClose} type='button'>Close calculator</button>
        </div>
    ),
}))
jest.mock('../../../config/routes.config', () => ({
    rootRoute: '/work',
}))
jest.mock('../../../lib/components', () => ({
    ErrorMessage: (props: { message: string }) => <div>{props.message}</div>,
    LoadingSpinner: () => <div>Loading</div>,
}))
jest.mock('../../../lib/utils', () => ({
    extractErrorMessage: (_err: unknown, fallback: string): string => fallback,
    showErrorToast: jest.fn(),
    showSuccessToast: jest.fn(),
}))
jest.mock('../../../lib/services/engagement-leads.service', () => ({
    fetchEngagementLeadById: jest.fn(),
    updateEngagementLeadStatus: jest.fn(),
}))
jest.mock('../../../lib/utils/navigation.utils', () => ({
    openResolvedUrlInNewTab: jest.fn(async (resolveUrl: () => Promise<string>): Promise<void> => {
        await resolveUrl()
    }),
    withQueryParams: (url: string): string => url,
}))
jest.mock('../../../lib/services/engagements.service', () => ({
    fetchEngagement: jest.fn(),
}))

const mockFetchLead = fetchEngagementLeadById as jest.MockedFunction<typeof fetchEngagementLeadById>
const mockUpdateStatus = updateEngagementLeadStatus as jest.MockedFunction<typeof updateEngagementLeadStatus>

const baseLead: EngagementLead = {
    accountName: 'ABC Bank',
    createdAt: '2026-10-28T00:00:00.000Z',
    engagementDuration: '6 months',
    id: 'lead-1',
    jobDescription: 'Build the product.',
    leadType: EngagementLeadType.WIPRO_CONSUMPTION,
    remoteWorkAccepted: true,
    requiredSkills: ['React'],
    resourcesRequired: 2,
    smu: 'AMR1',
    status: EngagementLeadStatus.SUBMITTED,
    timeZoneRequirement: 'IST',
    updatedAt: '2026-10-28T00:00:00.000Z',
    workEmail: 'jane.doe@wipro.com',
    workingHoursPerDay: 8,
}

const CONSUMPTION_ONLY_LABELS = [
    'Role Title',
    'Min Years Experience',
    'Commercials',
    'Maximum Cost',
]

const SHARED_LABELS = [
    'Work Email (SPOC)',
    'Account / Customer',
    'SMU',
    'Job Description',
    'Required Skills',
    'Resources Required',
    'Preferred Start Date',
    'Duration',
    'Working Hours / Day',
    'Time Zone',
    'Remote Accepted',
    'Location Restrictions',
]

async function renderLead(lead: EngagementLead): Promise<void> {
    mockFetchLead.mockResolvedValue(lead)

    render(
        <MemoryRouter initialEntries={['/engagement-leads/lead-1']}>
            <Routes>
                <Route path='/engagement-leads/:leadId' element={<EngagementLeadDetailPage />} />
            </Routes>
        </MemoryRouter>,
    )

    await screen.findByText('Contact & Account')
}

describe('EngagementLeadDetailPage', () => {
    it('shows every Wipro Consumption form field', async () => {
        await renderLead({
            ...baseLead,
            experienceLevel: 'SENIOR',
            maximumCost: 'USD 100/hour',
            minYearsExperience: 5,
            roleTitle: 'Backend Developer',
        })

        const removedLabels = ['Experience Level', 'Engagement Model', 'Client Bill Rate', 'Commercial & Priority']
        removedLabels.forEach(label => {
            expect(screen.queryByText(label))
                .not
                .toBeInTheDocument()
        })

        const labels = [...SHARED_LABELS, ...CONSUMPTION_ONLY_LABELS]
        labels.forEach(label => {
            expect(screen.getByText(label))
                .toBeInTheDocument()
        })
        expect(screen.getByText('USD 100/hour'))
            .toBeInTheDocument()
    })

    it('still shows the engagement model and bill rate of older consumption leads', async () => {
        await renderLead({
            ...baseLead,
            billRateAmount: '90',
            billRateCurrency: 'USD',
            engagementModel: 'TIME_AND_MATERIAL',
            roleTitle: 'Backend Developer',
        })

        expect(screen.getByText('time and material'))
            .toBeInTheDocument()
        expect(screen.getByText('USD 90/hour'))
            .toBeInTheDocument()
    })

    it('shows only the Wipro Direct form fields', async () => {
        await renderLead({ ...baseLead, leadType: EngagementLeadType.WIPRO_DIRECT })

        SHARED_LABELS.forEach(label => {
            expect(screen.getByText(label))
                .toBeInTheDocument()
        })
        CONSUMPTION_ONLY_LABELS.forEach(label => {
            expect(screen.queryByText(label))
                .not
                .toBeInTheDocument()
        })
    })

    function getStatusSelect(): HTMLSelectElement {
        return screen.getByLabelText('Status') as HTMLSelectElement
    }

    it('lists only the statuses a Talent Manager picks, without the stage of On Hold and Lost', async () => {
        await renderLead(baseLead)

        expect(Array.from(getStatusSelect().options)
            .map(option => option.textContent))
            .toEqual(['New', 'Sourcing', 'Screening', 'Fulfilled', 'Partially Fulfilled', 'On Hold', 'Lost'])
        expect(screen.queryByRole('button', { name: /^Mark / }))
            .toBeNull()
    })

    it.each([
        [EngagementLeadStatus.SUBMITTED, 'New', EngagementLeadStatusUpdate.NEW],
        [EngagementLeadStatus.SOURCING, 'Sourcing', EngagementLeadStatusUpdate.SOURCING],
        [EngagementLeadStatus.SCREENING, 'Screening', EngagementLeadStatusUpdate.SCREENING],
        [EngagementLeadStatus.FULFILLED, 'Fulfilled', EngagementLeadStatusUpdate.FULFILLED],
        [EngagementLeadStatus.ON_HOLD_SOURCING, 'On Hold Sourcing', EngagementLeadStatusUpdate.ON_HOLD],
        [EngagementLeadStatus.ON_HOLD_SCREENING, 'On Hold Screening', EngagementLeadStatusUpdate.ON_HOLD],
        [EngagementLeadStatus.LOST_SOURCING, 'Lost Sourcing', EngagementLeadStatusUpdate.LOST],
        [EngagementLeadStatus.LOST_SCREENING, 'Lost Screening', EngagementLeadStatusUpdate.LOST],
    ])('shows a %s lead as %s, with %s picked in the dropdown', async (status, label, value) => {
        await renderLead({ ...baseLead, status })

        expect(screen.getByText(label, { selector: 'span' }))
            .toBeInTheDocument()
        expect(getStatusSelect().value)
            .toBe(value)
    })

    it.each([
        [EngagementLeadStatusUpdate.SCREENING, EngagementLeadStatus.SCREENING, 'Screening'],
        [EngagementLeadStatusUpdate.FULFILLED, EngagementLeadStatus.FULFILLED, 'Fulfilled'],
        [EngagementLeadStatusUpdate.NEW, EngagementLeadStatus.SUBMITTED, 'New'],
    ])('saves %s as soon as it is picked', async (value, saved, label) => {
        mockUpdateStatus.mockResolvedValue({ ...baseLead, status: saved })
        await renderLead({ ...baseLead, status: EngagementLeadStatus.SOURCING })

        fireEvent.change(getStatusSelect(), { target: { value } })

        await waitFor(() => {
            expect(mockUpdateStatus)
                .toHaveBeenCalledWith('lead-1', value, undefined, undefined)
        })
        expect(await screen.findByText(label, { selector: 'span' }))
            .toBeInTheDocument()
    })

    it('does not offer another engagement once one was created from the lead', async () => {
        await renderLead({
            ...baseLead,
            convertedEngagementId: 'eng-1',
            status: EngagementLeadStatus.SOURCING,
        })

        expect(screen.queryByText('Create Engagement from Lead'))
            .not
            .toBeInTheDocument()
        expect(screen.getByText('View Engagement'))
            .toBeInTheDocument()
    })

    it('opens the converted engagement in a new tab', async () => {
        const mockFetchEngagement = fetchEngagement as jest.MockedFunction<typeof fetchEngagement>
        const mockOpenInNewTab = openResolvedUrlInNewTab as jest.MockedFunction<typeof openResolvedUrlInNewTab>
        mockFetchEngagement.mockResolvedValue({ projectId: 'project-9' } as Awaited<ReturnType<typeof fetchEngagement>>)
        await renderLead({
            ...baseLead,
            convertedEngagementId: 'eng-1',
            status: EngagementLeadStatus.SOURCING,
        })

        fireEvent.click(screen.getByText('View Engagement'))

        await waitFor(() => expect(mockOpenInNewTab)
            .toHaveBeenCalledTimes(1))
        const resolveUrl = mockOpenInNewTab.mock.calls[0][0]
        await expect(resolveUrl())
            .resolves
            .toBe('/work/projects/project-9/engagements/eng-1/view')
    })

    it('opens the lead notes and cost calculator from the lead page', async () => {
        await renderLead(baseLead)

        await userEvent.click(screen.getByRole('button', { name: 'Notes' }))
        expect(screen.getByText('Notes for lead-1'))
            .toBeInTheDocument()
        await userEvent.click(screen.getByRole('button', { name: 'Save note' }))
        expect(screen.queryByText('Notes for lead-1'))
            .toBeNull()

        await userEvent.click(screen.getByRole('button', { name: 'Cost Calculator' }))
        expect(screen.getByText('Calculator for lead-1'))
            .toBeInTheDocument()
        await userEvent.click(screen.getByRole('button', { name: 'Close calculator' }))
        expect(screen.queryByText('Calculator for lead-1'))
            .toBeNull()
    })

    it.each([
        [
            EngagementLeadStatusUpdate.LOST,
            'Mark Lost',
            'Reason',
            EngagementLeadStatus.LOST_SCREENING,
            'Lost Screening',
            'Lost Reason',
            EngagementLeadStatusInitiator.ACCOUNT,
            'Account',
        ],
        [
            EngagementLeadStatusUpdate.ON_HOLD,
            'Mark On Hold',
            'On Hold Reason',
            EngagementLeadStatus.ON_HOLD_SCREENING,
            'On Hold Screening',
            'On Hold Reason',
            EngagementLeadStatusInitiator.TOPCODER,
            'Topcoder',
        ],
    ])('asks who initiated it and why before marking a lead %s', async (
        value,
        confirmLabel,
        reasonLabel,
        saved,
        savedLabel,
        shownReasonLabel,
        initiatedBy,
        initiatedByLabel,
    ) => {
        const isLost = value === EngagementLeadStatusUpdate.LOST
        mockUpdateStatus.mockResolvedValue({
            ...baseLead,
            onHoldReason: isLost ? undefined : 'Budget was cut.',
            rejectionReason: isLost ? 'Budget was cut.' : undefined,
            status: saved,
            statusInitiatedBy: initiatedBy,
        })
        await renderLead({ ...baseLead, status: EngagementLeadStatus.SCREENING })

        fireEvent.change(getStatusSelect(), { target: { value } })

        const dialog = screen.getByRole('dialog')
        const confirm = within(dialog)
            .getByRole('button', { name: confirmLabel })
        expect(confirm)
            .toBeDisabled()
        expect(mockUpdateStatus)
            .not
            .toHaveBeenCalled()
        // The dropdown stays on the lead's status until the update is saved.
        expect(getStatusSelect().value)
            .toBe(EngagementLeadStatusUpdate.SCREENING)

        await userEvent.selectOptions(within(dialog)
            .getByLabelText('Initiated by'), initiatedByLabel)
        await userEvent.type(within(dialog)
            .getByLabelText(reasonLabel), 'Budget was cut.')
        await userEvent.click(confirm)

        await waitFor(() => expect(mockUpdateStatus)
            .toHaveBeenCalledWith('lead-1', value, 'Budget was cut.', initiatedBy))
        expect(await screen.findByText(savedLabel, { selector: 'span' }))
            .toBeInTheDocument()
        expect(screen.getByText(shownReasonLabel))
            .toBeInTheDocument()
        expect(screen.getByText('Budget was cut.'))
            .toBeInTheDocument()
        expect(screen.getByText('Initiated By'))
            .toBeInTheDocument()
        expect(screen.getByText(initiatedByLabel))
            .toBeInTheDocument()
        expect(screen.queryByRole('dialog'))
            .toBeNull()
    })

    it('does not change the status when the On Hold modal is cancelled', async () => {
        await renderLead({ ...baseLead, status: EngagementLeadStatus.SOURCING })

        fireEvent.change(getStatusSelect(), { target: { value: EngagementLeadStatusUpdate.ON_HOLD } })
        await userEvent.click(within(screen.getByRole('dialog'))
            .getByRole('button', { name: 'Cancel' }))

        expect(screen.queryByRole('dialog'))
            .toBeNull()
        expect(mockUpdateStatus)
            .not
            .toHaveBeenCalled()
        expect(getStatusSelect().value)
            .toBe(EngagementLeadStatusUpdate.SOURCING)
    })
})
