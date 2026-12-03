/* eslint-disable import/no-extraneous-dependencies, ordered-imports/ordered-imports */
import {
    fireEvent,
    render,
    screen,
} from '@testing-library/react'

import AssignmentDetailsModal, { AssignmentDetailsFormValue } from './AssignmentDetailsModal'

const mockStartDateTimeInput = jest.fn((props: { label: string }): JSX.Element => (
    <div>{props.label}</div>
))

jest.mock('~/libs/ui', () => ({
    BaseModal: (props: {
        buttons?: JSX.Element
        children: JSX.Element
        open: boolean
    }): JSX.Element => (
        props.open ? (
            <div>
                {props.children}
                {props.buttons}
            </div>
        ) : <></>
    ),
    Button: (props: {
        label: string
        onClick?: () => void
    }): JSX.Element => (
        <button onClick={props.onClick} type='button'>
            {props.label}
        </button>
    ),
}), {
    virtual: true,
})

jest.mock('../../../../lib/components/form', () => ({
    StartDateTimeInput: (props: { label: string }): JSX.Element => mockStartDateTimeInput(props),
}))

jest.mock('../../../../lib/constants', () => ({
    ASSIGNMENT_SOURCE_LABELS: {},
    ASSIGNMENT_SOURCES: [],
}))

jest.mock('../../../../lib/utils', () => ({
    ...jest.requireActual('../../../../lib/utils/assignment-rates.utils'),
    ...jest.requireActual('../../../../lib/utils/assignment-duration.utils'),
    deserializeTentativeAssignmentDate: (value?: string) => (value ? new Date(value) : undefined),
    serializeTentativeAssignmentDate: (value: Date) => value.toISOString(),
}))

const initialValue: AssignmentDetailsFormValue = {
    agreementRate: '400',
    durationWeeks: '12.4',
    memberHandle: 'testaws1',
    paymentCycle: 'WEEKLY',
    ratePerHour: '10',
    standardHoursPerDay: '8',
    standardHoursPerWeek: '40',
    startDate: '2026-04-15T12:00:00.000Z',
    totalHours: '300',
}

function getInput(label: string): HTMLInputElement {
    return screen.getByLabelText(label) as HTMLInputElement
}

function renderModal(
    value?: AssignmentDetailsFormValue,
    onSave: jest.Mock = jest.fn(),
): jest.Mock {
    render(
        <AssignmentDetailsModal
            initialValue={value}
            memberHandle='testaws1'
            onCancel={jest.fn()}
            onSave={onSave}
            open
        />,
    )

    return onSave
}

describe('AssignmentDetailsModal', () => {
    beforeEach(() => {
        mockStartDateTimeInput.mockClear()
    })

    it('allows past engagement start dates in the assignment form', () => {
        renderModal()

        const startDateTimeInputProps = mockStartDateTimeInput.mock.calls
            .map(call => call[0] as { label: string, minDate?: Date | null })
            .find(props => props.label === 'Billing start date *')

        expect(startDateTimeInputProps)
            .toBeDefined()
        expect(startDateTimeInputProps?.minDate)
            .toBeUndefined()
    })

    it('captures the duration in weeks and accepts decimals', () => {
        const onSave = renderModal(initialValue)

        expect(getInput('Duration (Weeks) *').value)
            .toBe('12.4')

        fireEvent.change(getInput('Duration (Weeks) *'), { target: { value: '10.255' } })

        expect(getInput('Duration (Weeks) *').value)
            .toBe('10.25')

        fireEvent.click(screen.getByRole('button', { name: 'Save' }))

        expect(onSave)
            .toHaveBeenCalledWith(expect.objectContaining({
                durationWeeks: '10.25',
            }))
    })

    it('keeps the saved total hours of an existing assignment on open', () => {
        renderModal(initialValue)

        expect(getInput('Total hours').value)
            .toBe('300')
    })

    it('prefills and recalculates total hours from duration and standard hours per day', () => {
        renderModal()

        fireEvent.change(getInput('Standard hours per day *'), { target: { value: '8' } })
        expect(getInput('Total hours').value)
            .toBe('')

        fireEvent.change(getInput('Duration (Weeks) *'), { target: { value: '12.4' } })
        expect(getInput('Total hours').value)
            .toBe('496')

        fireEvent.change(getInput('Standard hours per day *'), { target: { value: '6' } })
        expect(getInput('Total hours').value)
            .toBe('372')

        fireEvent.change(getInput('Duration (Weeks) *'), { target: { value: '2' } })
        expect(getInput('Total hours').value)
            .toBe('60')
    })

    it('saves a manually entered total hours value', () => {
        const onSave = renderModal({
            ...initialValue,
            totalHours: undefined,
        })

        fireEvent.change(getInput('Duration (Weeks) *'), { target: { value: '4' } })
        expect(getInput('Total hours').value)
            .toBe('160')

        fireEvent.change(getInput('Total hours'), { target: { value: '150.5' } })
        fireEvent.click(screen.getByRole('button', { name: 'Save' }))

        expect(onSave)
            .toHaveBeenCalledWith(expect.objectContaining({
                durationWeeks: '4',
                standardHoursPerDay: '8',
                totalHours: '150.5',
            }))
    })

    it('rejects an invalid duration', () => {
        const onSave = renderModal({
            ...initialValue,
            durationWeeks: '0',
        })

        fireEvent.click(screen.getByRole('button', { name: 'Save' }))

        expect(onSave)
            .not
            .toHaveBeenCalled()
        expect(screen.getByText('Duration must be a positive number of weeks with up to 2 decimal places.'))
            .not
            .toBeNull()
    })
})
