/* eslint-disable import/no-extraneous-dependencies, ordered-imports/ordered-imports, react/jsx-no-bind */
import {
    act,
    fireEvent,
    render,
    screen,
} from '@testing-library/react'

import AcceptApplicationModal from './AcceptApplicationModal'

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
        disabled?: boolean
        label: string
        onClick?: () => void
    }): JSX.Element => (
        <button disabled={props.disabled} onClick={props.onClick} type='button'>
            {props.label}
        </button>
    ),
}), {
    virtual: true,
})

jest.mock('../form', () => ({
    StartDateTimeInput: (props: {
        label: string
        onChange: (value: Date | null) => void
    }): JSX.Element => {
        mockStartDateTimeInput(props)

        return (
            <button
                onClick={() => props.onChange(new Date('2026-04-15T12:00:00.000Z'))}
                type='button'
            >
                {props.label}
            </button>
        )
    },
}))

jest.mock('../../constants', () => ({
    ASSIGNMENT_SOURCE_LABELS: {},
    ASSIGNMENT_SOURCES: [],
}))

jest.mock('../../utils', () => ({
    ...jest.requireActual('../../utils/assignment-rates.utils'),
    ...jest.requireActual('../../utils/assignment-duration.utils'),
    serializeTentativeAssignmentDate: (value: Date) => value.toISOString(),
}))

function getInput(label: string): HTMLInputElement {
    return screen.getByLabelText(label) as HTMLInputElement
}

describe('AcceptApplicationModal', () => {
    beforeEach(() => {
        mockStartDateTimeInput.mockClear()
    })

    it('does not restrict the billing start date to today or later', () => {
        render(
            <AcceptApplicationModal
                application={undefined}
                onCancel={jest.fn()}
                onConfirm={jest.fn()}
                open
            />,
        )

        const startDateTimeInputProps = mockStartDateTimeInput.mock.calls
            .map(call => call[0] as { label: string, minDate?: Date | null })
            .find(props => props.label === 'Billing start date')

        expect(startDateTimeInputProps)
            .toBeDefined()
        expect(startDateTimeInputProps?.minDate)
            .toBeUndefined()
    })

    it('captures duration in weeks and prefills total hours, keeping a manual override', async () => {
        const onConfirm = jest.fn()

        render(
            <AcceptApplicationModal
                application={undefined}
                onCancel={jest.fn()}
                onConfirm={onConfirm}
                open
            />,
        )

        fireEvent.click(screen.getByRole('button', { name: 'Billing start date' }))
        fireEvent.change(getInput('Duration (Weeks) *'), { target: { value: '12.4' } })
        fireEvent.change(getInput('Rate per hour *'), { target: { value: '10' } })
        fireEvent.change(getInput('Standard hours per day *'), { target: { value: '8' } })

        expect(getInput('Total hours').value)
            .toBe('496')

        fireEvent.change(getInput('Total hours'), { target: { value: '450' } })

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
        })

        expect(onConfirm)
            .toHaveBeenCalledWith(expect.objectContaining({
                durationWeeks: 12.4,
                standardHoursPerDay: 8,
                totalHours: 450,
            }))
        expect(onConfirm.mock.calls[0][0])
            .not
            .toHaveProperty('durationMonths')
    })
})
