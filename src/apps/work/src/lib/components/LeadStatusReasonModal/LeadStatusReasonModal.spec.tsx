/* eslint-disable import/no-extraneous-dependencies, ordered-imports/ordered-imports */
import '@testing-library/jest-dom'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { EngagementLeadStatusInitiator } from '../../models/EngagementLead.model'

import { LeadStatusReasonKind, LeadStatusReasonModal } from './LeadStatusReasonModal'

jest.mock('~/libs/ui', () => ({
    Button: (
        props: {
            disabled?: boolean
            label: string
            onClick: () => void
        },
    ): JSX.Element => (
        <button disabled={props.disabled} onClick={props.onClick} type='button'>
            {props.label}
        </button>
    ),
}), { virtual: true })

function renderModal(
    kind: LeadStatusReasonKind,
    onConfirm: jest.Mock = jest.fn(),
    onCancel: jest.Mock = jest.fn(),
): void {
    render(<LeadStatusReasonModal kind={kind} leadId='lead-1' onCancel={onCancel} onConfirm={onConfirm} />)
}

describe('LeadStatusReasonModal', () => {
    it.each([
        ['LOST', 'Mark Lead as Lost', 'Mark Lost', 'Reason'],
        ['ON_HOLD', 'Mark Lead as On Hold', 'Mark On Hold', 'On Hold Reason'],
    ] as const)('asks for who initiated it and why to mark a lead %s', (kind, title, confirm, reasonLabel) => {
        renderModal(kind)

        expect(screen.getByText(title))
            .toBeInTheDocument()
        expect(screen.getByRole('button', { name: confirm }))
            .toBeInTheDocument()
        expect(screen.getByLabelText(reasonLabel))
            .toBeInTheDocument()
        expect(Array.from((screen.getByLabelText('Initiated by') as HTMLSelectElement).options)
            .map(option => option.textContent))
            .toEqual(['Select (required)', 'Topcoder', 'Account'])
    })

    it.each(['LOST', 'ON_HOLD'] as const)('does not confirm %s until both are given', async kind => {
        const onConfirm = jest.fn()
        renderModal(kind, onConfirm)
        const confirm = screen.getByRole('button', { name: kind === 'LOST' ? 'Mark Lost' : 'Mark On Hold' })
        const reasonLabel = kind === 'LOST' ? 'Reason' : 'On Hold Reason'

        expect(confirm)
            .toBeDisabled()

        await userEvent.type(screen.getByLabelText(reasonLabel), '   ')
        await userEvent.selectOptions(screen.getByLabelText('Initiated by'), 'Account')
        expect(confirm)
            .toBeDisabled()

        await userEvent.type(screen.getByLabelText(reasonLabel), 'Budget cut.')
        await userEvent.selectOptions(screen.getByLabelText('Initiated by'), '')
        expect(confirm)
            .toBeDisabled()
        expect(onConfirm)
            .not
            .toHaveBeenCalled()
    })

    it('confirms with the trimmed reason and who initiated it', async () => {
        const onConfirm = jest.fn()
        renderModal('ON_HOLD', onConfirm)

        await userEvent.selectOptions(screen.getByLabelText('Initiated by'), 'Topcoder')
        await userEvent.type(screen.getByLabelText('On Hold Reason'), '  Waiting for the budget.  ')
        await userEvent.click(screen.getByRole('button', { name: 'Mark On Hold' }))

        expect(onConfirm)
            .toHaveBeenCalledWith('Waiting for the budget.', EngagementLeadStatusInitiator.TOPCODER)
    })

    it('cancels without confirming', async () => {
        const onCancel = jest.fn()
        const onConfirm = jest.fn()
        renderModal('LOST', onConfirm, onCancel)

        await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))

        expect(onCancel)
            .toHaveBeenCalled()
        expect(onConfirm)
            .not
            .toHaveBeenCalled()
    })
})
