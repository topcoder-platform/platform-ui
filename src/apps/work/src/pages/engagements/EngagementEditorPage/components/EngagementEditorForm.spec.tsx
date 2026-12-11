/* eslint-disable import/no-extraneous-dependencies, ordered-imports/ordered-imports */
import {
    act,
    render,
    screen,
    waitFor,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

import {
    useAutosave,
} from '../../../../lib/hooks'
import {
    autowriteDescription,
    createEngagement,
    updateEngagement,
} from '../../../../lib/services'
import {
    showErrorToast,
    showSuccessToast,
} from '../../../../lib/utils'

import { EngagementEditorForm } from './EngagementEditorForm'

const mockNavigate = jest.fn()

jest.mock('@hookform/resolvers/yup', () => ({
    yupResolver: () => async (values: unknown) => ({
        errors: {},
        values,
    }),
}))

jest.mock('react-router-dom', () => {
    const reactRouterDom: typeof import('react-router-dom') = jest.requireActual('react-router-dom')

    return {
        ...reactRouterDom,
        useNavigate: () => mockNavigate,
    }
})

jest.mock('../../../../lib/components/form', () => {
    const reactHookForm: typeof import('react-hook-form') = jest.requireActual('react-hook-form')

    return {
        FormCheckboxField: function FormCheckboxField(props: {
            disabled?: boolean
            label: string
            name: string
        }) {
            const controller = reactHookForm.useController({
                control: reactHookForm.useFormContext().control,
                name: props.name,
            })

            function handleChange(event: { target: { checked: boolean } }): void {
                controller.field.onChange(event.target.checked)
            }

            return (
                <label htmlFor={props.name}>
                    {props.label}
                    <input
                        checked={Boolean(controller.field.value)}
                        disabled={props.disabled}
                        id={props.name}
                        onBlur={controller.field.onBlur}
                        onChange={handleChange}
                        type='checkbox'
                    />
                </label>
            )
        },
        FormSelectField: function FormSelectField(props: {
            label: string
            name: string
            options?: Array<{ label: string; value: string }>
        }) {
            const controller = reactHookForm.useController({
                control: reactHookForm.useFormContext().control,
                name: props.name,
            })

            return (
                <label htmlFor={props.name}>
                    {props.label}
                    <select
                        id={props.name}
                        onBlur={controller.field.onBlur}
                        onChange={controller.field.onChange}
                        value={controller.field.value || ''}
                    >
                        {props.options?.map(option => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>
                </label>
            )
        },
        FormTextField: function FormTextField(props: {
            label: string
            name: string
            type?: string
        }) {
            const controller = reactHookForm.useController({
                control: reactHookForm.useFormContext().control,
                name: props.name,
            })

            return (
                <label htmlFor={props.name}>
                    {props.label}
                    <input
                        id={props.name}
                        onBlur={controller.field.onBlur}
                        onChange={controller.field.onChange}
                        type={props.type || 'text'}
                        value={controller.field.value || ''}
                    />
                </label>
            )
        },
        FormTinyMceEditor: function FormTinyMceEditor(props: {
            label: string
            name: string
        }) {
            const controller = reactHookForm.useController({
                control: reactHookForm.useFormContext().control,
                name: props.name,
            })

            return (
                <label htmlFor={props.name}>
                    {props.label}
                    <textarea
                        id={props.name}
                        onBlur={controller.field.onBlur}
                        onChange={controller.field.onChange}
                        value={controller.field.value || ''}
                    />
                </label>
            )
        },
    }
})
jest.mock('../../../../lib/hooks', () => ({
    useAutosave: jest.fn(),
}))
jest.mock('../../../../lib/services', () => ({
    autowriteDescription: jest.fn(),
    createEngagement: jest.fn(),
    updateEngagement: jest.fn(),
}))
jest.mock('../../../../lib/utils', () => ({
    formatEngagementStatus: (status: string) => (
        status === 'Pending Assignment'
            ? 'On Hold'
            : status
    ),
    getCountableEngagementAssignments: (assignments: Array<{ status?: string }> = []) => (
        assignments.filter(assignment => !['COMPLETED', 'OFFER_REJECTED', 'TERMINATED'].includes(
            String(assignment.status || '')
                .trim()
                .replace(/[\s-]+/g, '_')
                .toUpperCase(),
        ))
    ),
    showErrorToast: jest.fn(),
    showSuccessToast: jest.fn(),
    toEngagementDateInputValue: (value?: string) => {
        if (!value) {
            return ''
        }

        if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
            return value
        }

        return String(value)
            .slice(0, 10)
    },
}))
jest.mock('~/libs/ui', () => ({
    Button: (props: {
        disabled?: boolean
        label: string
        onClick?: () => void
        type?: 'button' | 'submit'
    }) => (
        <button
            disabled={props.disabled}
            onClick={props.onClick}
            type={props.type === 'submit'
                ? 'submit'
                : 'button'}
        >
            {props.label}
        </button>
    ),
}), {
    virtual: true,
})
jest.mock('~/config', () => ({
    AppSubdomain: {
        work: 'work',
    },
    EnvironmentConfig: {
        API: {
            V5: 'https://example.com/v5',
            V6: 'https://example.com/v6',
        },
        CHALLENGE_API_URL: 'https://example.com/challenges',
        CHALLENGE_API_VERSION: 'v5',
        COMMUNITY_APP_URL: 'https://example.com/community',
        DIRECT_PROJECT_URL: 'https://example.com/direct-project',
        ENGAGEMENTS_URL: 'https://example.com/engagements',
        REVIEW_APP_URL: 'https://example.com/review',
        SUBDOMAIN: 'platform',
        TC_DOMAIN: 'example.com',
        TC_FINANCE_API: 'https://example.com/finance',
        TOPCODER_URL: 'https://example.com/topcoder',
    },
}), {
    virtual: true,
})
jest.mock('./EngagementLocationFields', () => ({
    EngagementLocationFields: function EngagementLocationFields() {
        const React: typeof import('react') = jest.requireActual('react')
        const reactHookForm: typeof import('react-hook-form') = jest.requireActual('react-hook-form')
        const setValue = reactHookForm.useFormContext().setValue

        React.useEffect(() => {
            setValue('countries', ['US'])
            setValue('timezones', ['America/New_York'])
        }, [setValue])

        return <></>
    },
}))
jest.mock('./EngagementPrivateSection', () => ({
    EngagementPrivateSection: function EngagementPrivateSection(props: {
        hideCheckbox?: boolean
        onAssignmentEditorOpenChange?: (isOpen: boolean) => void
    }) {
        const reactHookForm: typeof import('react-hook-form') = jest.requireActual('react-hook-form')
        const formContext = reactHookForm.useFormContext()

        if (!props.hideCheckbox) {
            return <></>
        }

        function assignNewMember(): void {
            const assignedMemberHandles = [...(formContext.getValues('assignedMemberHandles') || [])]
            const assignmentDetails = [...(formContext.getValues('assignmentDetails') || [])]

            assignedMemberHandles[1] = 'new_member'
            assignmentDetails[1] = {
                agreementRate: '400',
                durationWeeks: '12',
                memberHandle: 'new_member',
                paymentCycle: 'WEEKLY',
                ratePerHour: '10',
                standardHoursPerDay: '8',
                standardHoursPerWeek: '40',
                startDate: '2026-09-17T00:00:00.000Z',
            }

            formContext.setValue('assignedMemberHandles', assignedMemberHandles, {
                shouldDirty: true,
                shouldValidate: true,
            })
            formContext.setValue('assignmentDetails', assignmentDetails, {
                shouldDirty: true,
                shouldValidate: true,
            })
        }

        function openAssignmentEditor(): void {
            props.onAssignmentEditorOpenChange?.(true)
        }

        function closeAssignmentEditor(): void {
            props.onAssignmentEditorOpenChange?.(false)
        }

        return (
            <>
                <h3>Assigned Members</h3>
                <button onClick={openAssignmentEditor} type='button'>Open Assignment Editor</button>
                <button onClick={closeAssignmentEditor} type='button'>Close Assignment Editor</button>
                <button onClick={assignNewMember} type='button'>Assign New Member</button>
            </>
        )
    },
}))
jest.mock('./EngagementSkillsField', () => ({
    EngagementSkillsField: function EngagementSkillsField() {
        const React: typeof import('react') = jest.requireActual('react')
        const reactHookForm: typeof import('react-hook-form') = jest.requireActual('react-hook-form')
        const formContext = reactHookForm.useFormContext()
        const getValues = formContext.getValues
        const setValue = formContext.setValue
        const skills = reactHookForm.useWatch({ name: 'skills' }) as Array<{ name: string }> | undefined

        React.useEffect(() => {
            // Stand in for a picked skill, but keep skills that were prefilled from a lead.
            if (!getValues('skills')?.length) {
                setValue('skills', [{
                    id: 'skill-1',
                    name: 'React',
                }])
            }
        }, [getValues, setValue])

        const skillNames = (skills || [])
            .map(skill => skill.name)
            .join(', ')

        return <div data-testid='selected-skills'>{skillNames}</div>
    },
}))
jest.mock('./EngagementStartDateField', () => ({
    EngagementStartDateField: () => <></>,
}))
jest.mock('./EngagementStatusField', () => ({
    EngagementStatusField: () => <></>,
}))

const mockedAutowriteDescription = autowriteDescription as jest.MockedFunction<typeof autowriteDescription>
const mockedCreateEngagement = createEngagement as jest.MockedFunction<typeof createEngagement>
const mockedShowErrorToast = showErrorToast as jest.MockedFunction<typeof showErrorToast>
const mockedShowSuccessToast = showSuccessToast as jest.MockedFunction<typeof showSuccessToast>
const mockedUpdateEngagement = updateEngagement as jest.MockedFunction<typeof updateEngagement>
const mockedUseAutosave = useAutosave as jest.MockedFunction<typeof useAutosave>

describe('EngagementEditorForm', () => {
    beforeEach(() => {
        mockedUseAutosave.mockReturnValue({
            lastSaved: undefined,
            saveStatus: 'idle',
        })
    })

    afterEach(() => {
        jest.clearAllMocks()
    })

    it('replaces the description with AI generated content', async () => {
        const user = userEvent.setup()

        mockedAutowriteDescription.mockResolvedValue('## Generated description')

        render(
            <MemoryRouter>
                <EngagementEditorForm
                    engagement={{
                        anticipatedStart: 'Immediate',
                        countries: ['US'],
                        description: 'Original engagement description',
                        durationWeeks: 4,
                        id: 'engagement-1',
                        isPrivate: false,
                        role: 'SOFTWARE_DEVELOPER',
                        skills: [
                            {
                                id: 'skill-1',
                                name: 'React',
                            },
                        ],
                        status: 'Open',
                        timezones: ['America/New_York'],
                        title: 'AR Test',
                        workload: 'FULL_TIME',
                    } as any}
                    isEditMode
                    projectId='123'
                />
            </MemoryRouter>,
        )

        const descriptionField = screen.getByLabelText('Description') as HTMLTextAreaElement

        expect(descriptionField.value)
            .toContain('Original engagement description')

        await user.click(screen.getByRole('button', { name: 'AI Autowrite' }))

        await waitFor(() => {
            expect(mockedAutowriteDescription)
                .toHaveBeenCalledWith('Original engagement description')
        })

        await waitFor(() => {
            expect(descriptionField.value)
                .toContain('<h2>Generated description</h2>')
        })

        expect(mockedShowSuccessToast)
            .toHaveBeenCalledWith('AI generated description has been added.')
        expect(mockedShowErrorToast)
            .not
            .toHaveBeenCalled()
    })

    it('shows Software Developer for the software developer role option', () => {
        render(
            <MemoryRouter>
                <EngagementEditorForm
                    isEditMode={false}
                    projectId='123'
                />
            </MemoryRouter>,
        )

        const roleField = screen.getByLabelText('Role') as HTMLSelectElement
        const softwareDeveloperOption = Array.from(roleField.options)
            .find(option => option.value === 'SOFTWARE_DEVELOPER')

        expect(softwareDeveloperOption?.text)
            .toBe('Software Developer')
    })

    it('hides public posting fields and shows assignments when private is checked', async () => {
        const user = userEvent.setup()

        render(
            <MemoryRouter>
                <EngagementEditorForm
                    engagement={{
                        anticipatedStart: 'Immediate',
                        countries: ['US'],
                        description: 'Engagement description',
                        durationWeeks: 4,
                        id: 'engagement-1',
                        isPrivate: false,
                        requiredMemberCount: 1,
                        role: 'SOFTWARE_DEVELOPER',
                        skills: [
                            {
                                id: 'skill-1',
                                name: 'React',
                            },
                        ],
                        status: 'Open',
                        timezones: ['America/New_York'],
                        title: 'AR Test',
                        workload: 'FULL_TIME',
                    } as any}
                    isEditMode
                    projectId='123'
                />
            </MemoryRouter>,
        )

        expect(screen.getByLabelText('Duration in weeks'))
            .toBeTruthy()
        expect(screen.getByLabelText('Role'))
            .toBeTruthy()

        await user.click(screen.getByLabelText('Private engagement'))

        expect(screen.queryByLabelText('Duration in weeks'))
            .toBeNull()
        expect(screen.queryByLabelText('Role'))
            .toBeNull()
        expect(screen.getByRole('heading', { name: 'Assigned Members' }))
            .toBeTruthy()
    })

    it('renders internal account fields and role level options', () => {
        render(
            <MemoryRouter>
                <EngagementEditorForm
                    engagement={{
                        account: 'Acme Corp',
                        anticipatedStart: 'Immediate',
                        countries: ['US'],
                        description: 'Engagement description',
                        durationWeeks: 4,
                        id: 'engagement-1',
                        isPrivate: false,
                        receivedDateFromAccount: '2026-07-15T00:00:00.000Z',
                        role: 'SOFTWARE_DEVELOPER',
                        roleLevel: 'SENIOR',
                        skills: [
                            {
                                id: 'skill-1',
                                name: 'React',
                            },
                        ],
                        smu: 'North America',
                        spoc: 'Jane Doe',
                        status: 'Open',
                        timezones: ['America/New_York'],
                        title: 'AR Test',
                        workload: 'FULL_TIME',
                    } as any}
                    isEditMode
                    projectId='123'
                />
            </MemoryRouter>,
        )

        expect((screen.getByLabelText('Account') as HTMLInputElement).value)
            .toBe('Acme Corp')
        expect((screen.getByLabelText('SMU') as HTMLInputElement).value)
            .toBe('North America')
        expect((screen.getByLabelText('SPOC') as HTMLInputElement).value)
            .toBe('Jane Doe')
        expect((screen.getByLabelText('Received Date from Account') as HTMLInputElement).value)
            .toBe('2026-07-15')
        expect((screen.getByLabelText('Role Level') as HTMLSelectElement).value)
            .toBe('SENIOR')

        const roleLevelField = screen.getByLabelText('Role Level') as HTMLSelectElement
        const midOption = Array.from(roleLevelField.options)
            .find(option => option.value === 'MID')

        expect(midOption?.text)
            .toBe('Mid')
    })

    describe('when created from a lead', () => {
        const leadPrefill = {
            account: 'ABC Bank',
            countries: ['ANY'],
            description: 'Build the product.',
            requiredSkillNames: ['Java', 'Spring Boot', 'Legacy Skill'],
            smu: 'AMR1',
            spoc: 'jane.doe@customer.com',
            timeZones: ['IST'],
            title: 'Backend Developer',
        }

        it('prefills matched skills, then the unmatched ones as new skills', () => {
            render(
                <MemoryRouter>
                    <EngagementEditorForm
                        isEditMode={false}
                        leadPrefill={{
                            ...leadPrefill,
                            requiredSkills: [
                                { id: 'skill-java', name: 'Java' },
                                { id: 'skill-spring', name: 'Spring Boot' },
                            ],
                            unresolvedSkillNames: ['Legacy Skill'],
                        }}
                        projectId='123'
                    />
                </MemoryRouter>,
            )

            expect(screen.getByTestId('selected-skills').textContent)
                .toBe('Java, Spring Boot, Legacy Skill')
            expect(screen.getByText(/New skills from the intake form/).parentElement?.textContent)
                .toContain('Legacy Skill')
            expect(screen.getByText(/New skills from the intake form/).parentElement?.textContent)
                .not
                .toContain('Spring Boot')
        })

        it('hides the new skills notice when every lead skill was matched', () => {
            render(
                <MemoryRouter>
                    <EngagementEditorForm
                        isEditMode={false}
                        leadPrefill={{
                            ...leadPrefill,
                            requiredSkillNames: ['Java'],
                            requiredSkills: [{ id: 'skill-java', name: 'Java' }],
                            unresolvedSkillNames: [],
                        }}
                        projectId='123'
                    />
                </MemoryRouter>,
            )

            expect(screen.getByTestId('selected-skills').textContent)
                .toBe('Java')
            expect(screen.queryByText(/New skills from the intake form/))
                .toBeNull()
        })

        it('treats every lead skill as new when the API did not match them', () => {
            render(
                <MemoryRouter>
                    <EngagementEditorForm
                        isEditMode={false}
                        leadPrefill={leadPrefill}
                        projectId='123'
                    />
                </MemoryRouter>,
            )

            expect(screen.getByTestId('selected-skills').textContent)
                .toBe('Java, Spring Boot, Legacy Skill')
            expect(screen.getByText(/New skills from the intake form/).parentElement?.textContent)
                .toContain('Java, Spring Boot, Legacy Skill')
        })
    })

    it('renders the selected parent project on the create page', () => {
        render(
            <MemoryRouter>
                <EngagementEditorForm
                    isEditMode={false}
                    projectId='123'
                    projectName='SK Engagement Project1'
                />
            </MemoryRouter>,
        )

        const parentProjectField = screen.getByLabelText('Parent Project') as HTMLSelectElement

        expect(parentProjectField.value)
            .toBe('123')
        expect(screen.getByRole('option', { name: 'SK Engagement Project1' }))
            .toBeTruthy()
    })

    it('renders the engagement parent project when the saved project id is numeric', () => {
        render(
            <MemoryRouter>
                <EngagementEditorForm
                    engagement={{
                        anticipatedStart: 'Immediate',
                        assignedMemberHandles: [],
                        assignments: [],
                        compensationRange: '',
                        countries: ['US'],
                        createdAt: '',
                        description: 'Existing engagement description',
                        durationWeeks: 4,
                        id: 'engagement-1',
                        isPrivate: false,
                        project: {
                            id: 456,
                            name: 'Existing Parent Project',
                        },
                        projectId: 456,
                        requiredMemberCount: 1,
                        role: 'SOFTWARE_DEVELOPER',
                        skills: [],
                        status: 'Open',
                        timezones: ['America/New_York'],
                        title: 'Existing engagement',
                        updatedAt: '',
                        workload: 'FULL_TIME',
                    } as any}
                    isEditMode
                    projectId='123'
                />
            </MemoryRouter>,
        )

        const parentProjectField = screen.getByLabelText('Parent Project') as HTMLSelectElement

        expect(parentProjectField.value)
            .toBe('456')
        expect(screen.getByRole('option', { name: 'Existing Parent Project' }))
            .toBeTruthy()
    })

    it('keeps a falsy saved parent project id aligned with the rendered option', () => {
        render(
            <MemoryRouter>
                <EngagementEditorForm
                    engagement={{
                        anticipatedStart: 'Immediate',
                        assignedMemberHandles: [],
                        assignments: [],
                        compensationRange: '',
                        countries: ['US'],
                        createdAt: '',
                        description: 'Existing engagement description',
                        durationWeeks: 4,
                        id: 'engagement-1',
                        isPrivate: false,
                        project: {
                            id: 789,
                            name: 'Zero Id Project',
                        },
                        projectId: 0,
                        projectName: 'Zero Id Project',
                        requiredMemberCount: 1,
                        role: 'SOFTWARE_DEVELOPER',
                        skills: [],
                        status: 'Open',
                        timezones: ['America/New_York'],
                        title: 'Existing engagement',
                        updatedAt: '',
                        workload: 'FULL_TIME',
                    } as any}
                    isEditMode
                    projectId='123'
                />
            </MemoryRouter>,
        )

        const parentProjectField = screen.getByLabelText('Parent Project') as HTMLSelectElement
        const zeroProjectOption = screen.getByRole('option', {
            name: 'Zero Id Project',
        }) as HTMLOptionElement

        expect(parentProjectField.value)
            .toBe('0')
        expect(zeroProjectOption.value)
            .toBe('0')
    })

    it('normalizes legacy Pending Assignment status values to On Hold before saving', async () => {
        const user = userEvent.setup()

        mockedUpdateEngagement.mockResolvedValue({
            anticipatedStart: 'Immediate',
            assignedMemberHandles: [],
            assignments: [],
            compensationRange: '',
            countries: ['US'],
            createdAt: '',
            description: 'Legacy engagement description',
            durationWeeks: 4,
            id: 'engagement-legacy',
            isPrivate: false,
            projectId: '123',
            requiredMemberCount: 1,
            role: 'SOFTWARE_DEVELOPER',
            skills: [
                {
                    id: 'skill-1',
                    name: 'React',
                },
            ],
            status: 'On Hold',
            timezones: ['America/New_York'],
            title: 'Legacy engagement',
            updatedAt: '',
            workload: 'FULL_TIME',
        } as any)

        render(
            <MemoryRouter>
                <EngagementEditorForm
                    engagement={{
                        anticipatedStart: 'Immediate',
                        countries: ['US'],
                        description: 'Legacy engagement description',
                        durationWeeks: 4,
                        id: 'engagement-legacy',
                        isPrivate: false,
                        role: 'SOFTWARE_DEVELOPER',
                        skills: [
                            {
                                id: 'skill-1',
                                name: 'React',
                            },
                        ],
                        status: 'Pending Assignment',
                        timezones: ['America/New_York'],
                        title: 'Legacy engagement',
                        workload: 'FULL_TIME',
                    } as any}
                    isEditMode
                    projectId='123'
                />
            </MemoryRouter>,
        )

        await user.click(screen.getByRole('button', { name: 'Save Engagement' }))

        await waitFor(() => {
            expect(mockedUpdateEngagement)
                .toHaveBeenCalledWith(
                    'engagement-legacy',
                    expect.objectContaining({
                        status: 'On Hold',
                    }),
                )
        })
    })

    it('preserves existing assignments while keeping terminal history out of the edit payload', async () => {
        const user = userEvent.setup()
        const activeAssignment = {
            agreementRate: '800',
            durationWeeks: 13,
            endDate: '',
            engagementId: 'engagement-history',
            id: 'assignment-active',
            memberHandle: 'active_member',
            memberId: '111',
            otherRemarks: 'active notes',
            ratePerHour: '20',
            standardHoursPerWeek: 40,
            startDate: '2026-05-01T00:00:00.000Z',
            status: 'ASSIGNED',
            termsAccepted: true,
        }
        const terminatedAssignment = {
            ...activeAssignment,
            agreementRate: '600',
            endDate: '2026-04-01T00:00:00.000Z',
            id: 'assignment-terminated',
            memberHandle: 'terminated_member',
            memberId: '222',
            status: 'TERMINATED',
            terminationReason: 'Finished early',
        }

        mockedUpdateEngagement.mockResolvedValue({
            anticipatedStart: 'Immediate',
            assignedMemberHandles: ['active_member'],
            assignments: [activeAssignment, terminatedAssignment],
            compensationRange: '',
            countries: ['US'],
            createdAt: '',
            description: 'History engagement description',
            durationWeeks: 4,
            id: 'engagement-history',
            isPrivate: true,
            projectId: '123',
            requiredMemberCount: 2,
            role: 'SOFTWARE_DEVELOPER',
            skills: [
                {
                    id: 'skill-1',
                    name: 'React',
                },
            ],
            status: 'Open',
            timezones: ['America/New_York'],
            title: 'History engagement',
            updatedAt: '',
            workload: 'FULL_TIME',
        } as any)

        render(
            <MemoryRouter>
                <EngagementEditorForm
                    engagement={{
                        anticipatedStart: 'Immediate',
                        assignedMemberHandles: ['active_member'],
                        assignments: [activeAssignment, terminatedAssignment],
                        compensationRange: '',
                        countries: ['US'],
                        createdAt: '',
                        description: 'History engagement description',
                        durationWeeks: 4,
                        id: 'engagement-history',
                        isPrivate: true,
                        projectId: '123',
                        requiredMemberCount: 2,
                        role: 'SOFTWARE_DEVELOPER',
                        skills: [
                            {
                                id: 'skill-1',
                                name: 'React',
                            },
                        ],
                        status: 'Open',
                        timezones: ['America/New_York'],
                        title: 'History engagement',
                        updatedAt: '',
                        workload: 'FULL_TIME',
                    } as any}
                    isEditMode
                    projectId='123'
                />
            </MemoryRouter>,
        )

        const requiredMembersField = screen.getByLabelText('Required Members')

        await user.clear(requiredMembersField)
        await user.type(requiredMembersField, '0')
        await user.click(screen.getByRole('button', { name: 'Save Engagement' }))

        await waitFor(() => {
            expect(mockedUpdateEngagement)
                .toHaveBeenCalled()
        })

        const payload = mockedUpdateEngagement.mock.calls[0][1] as {
            assignedMemberHandles?: string[]
            assignmentDetails?: Array<{ memberHandle: string }>
            requiredMemberCount?: number
        }

        expect(payload.requiredMemberCount)
            .toBe(1)
        expect(payload.assignedMemberHandles)
            .toEqual(['active_member'])
        expect(payload.assignmentDetails)
            .toHaveLength(1)
        expect(payload.assignmentDetails?.[0])
            .toEqual(expect.objectContaining({
                memberHandle: 'active_member',
            }))
    })

    it('does not autosave over the assignment dialog and keeps a pending member across resets', async () => {
        const user = userEvent.setup()
        const activeAssignment = {
            agreementRate: '800',
            durationWeeks: 4.33,
            endDate: '',
            engagementId: 'engagement-private',
            id: 'assignment-active',
            memberHandle: 'active_member',
            memberId: '111',
            ratePerHour: '11',
            standardHoursPerWeek: 60,
            startDate: '2026-09-15T00:00:00.000Z',
            status: 'ASSIGNED',
            termsAccepted: true,
        }
        const savedEngagement = {
            anticipatedStart: 'Immediate',
            assignedMemberHandles: ['active_member'],
            // The API cannot report the new member until its details are saved.
            assignments: [activeAssignment],
            compensationRange: '',
            countries: ['US'],
            createdAt: '',
            description: 'Private engagement description',
            durationWeeks: 4,
            id: 'engagement-private',
            isPrivate: true,
            projectId: '123',
            requiredMemberCount: 2,
            role: 'SOFTWARE_DEVELOPER',
            skills: [{ id: 'skill-1', name: 'React' }],
            status: 'Open',
            timezones: ['America/New_York'],
            title: 'Private engagement',
            updatedAt: '',
            workload: 'FULL_TIME',
        }

        mockedUpdateEngagement.mockResolvedValue(savedEngagement as any)

        render(
            <MemoryRouter>
                <EngagementEditorForm
                    engagement={savedEngagement as any}
                    isEditMode
                    projectId='123'
                />
            </MemoryRouter>,
        )

        const lastAutosaveArgs = (): {
            enabled?: boolean
            formValues: any
            onSave: (values: any) => Promise<void>
        } => (
            mockedUseAutosave.mock.calls[mockedUseAutosave.mock.calls.length - 1][0] as any
        )

        await user.type(screen.getByLabelText('Title'), '!')

        await waitFor(() => expect(lastAutosaveArgs().enabled)
            .toBe(true))

        await user.click(screen.getByRole('button', { name: 'Assign New Member' }))
        await user.click(screen.getByRole('button', { name: 'Open Assignment Editor' }))

        expect(lastAutosaveArgs().enabled)
            .toBe(false)

        await user.click(screen.getByRole('button', { name: 'Close Assignment Editor' }))

        await waitFor(() => expect(lastAutosaveArgs().enabled)
            .toBe(true))

        // The autosave round trip comes back without the pending member; the form
        // must keep the slot instead of silently dropping it (PM-6316).
        const autosave = lastAutosaveArgs()
        await act(async () => {
            await autosave.onSave(autosave.formValues)
        })

        expect(mockedShowSuccessToast)
            .not
            .toHaveBeenCalled()

        mockedUpdateEngagement.mockClear()
        await user.click(screen.getByRole('button', { name: 'Save Engagement' }))

        await waitFor(() => expect(mockedUpdateEngagement)
            .toHaveBeenCalled())

        const payload = mockedUpdateEngagement.mock.calls[0][1] as {
            assignedMemberHandles?: string[]
            assignmentDetails?: Array<{ memberHandle: string }>
        }

        expect(payload.assignedMemberHandles)
            .toEqual(['active_member', 'new_member'])
        expect(payload.assignmentDetails?.map(detail => detail.memberHandle))
            .toEqual(['active_member', 'new_member'])
    })

    it('saves a private engagement with only terminal assignments without member assignment payload', async () => {
        const user = userEvent.setup()
        const completedAssignment = {
            agreementRate: '800',
            durationWeeks: 13,
            endDate: '2026-05-31T00:00:00.000Z',
            engagementId: 'engagement-completed',
            id: 'assignment-completed',
            memberHandle: 'completed_member',
            memberId: '111',
            ratePerHour: '20',
            standardHoursPerWeek: 40,
            startDate: '2026-05-01T00:00:00.000Z',
            status: 'COMPLETED',
            termsAccepted: true,
        }

        mockedUpdateEngagement.mockResolvedValue({
            anticipatedStart: 'Immediate',
            assignedMemberHandles: [],
            assignments: [completedAssignment],
            compensationRange: '',
            countries: ['US'],
            createdAt: '',
            description: 'Completed engagement description',
            durationWeeks: 4,
            id: 'engagement-completed',
            isPrivate: true,
            projectId: '123',
            requiredMemberCount: 2,
            role: 'SOFTWARE_DEVELOPER',
            skills: [
                {
                    id: 'skill-1',
                    name: 'React',
                },
            ],
            status: 'Closed',
            timezones: ['America/New_York'],
            title: 'Completed private engagement',
            updatedAt: '',
            workload: 'FULL_TIME',
        } as any)

        render(
            <MemoryRouter>
                <EngagementEditorForm
                    engagement={{
                        anticipatedStart: 'Immediate',
                        assignedMemberHandles: ['completed_member'],
                        assignments: [completedAssignment],
                        compensationRange: '',
                        countries: ['US'],
                        createdAt: '',
                        description: 'Completed engagement description',
                        durationWeeks: 4,
                        id: 'engagement-completed',
                        isPrivate: true,
                        projectId: '123',
                        requiredMemberCount: 2,
                        role: 'SOFTWARE_DEVELOPER',
                        skills: [
                            {
                                id: 'skill-1',
                                name: 'React',
                            },
                        ],
                        status: 'Closed',
                        timezones: ['America/New_York'],
                        title: 'Completed private engagement',
                        updatedAt: '',
                        workload: 'FULL_TIME',
                    } as any}
                    isEditMode
                    projectId='123'
                />
            </MemoryRouter>,
        )

        await user.click(screen.getByRole('button', { name: 'Save Engagement' }))

        await waitFor(() => {
            expect(mockedUpdateEngagement)
                .toHaveBeenCalled()
        })

        const payload = mockedUpdateEngagement.mock.calls[0][1] as {
            assignedMemberHandles?: string[]
            assignmentDetails?: Array<{ memberHandle: string }>
            requiredMemberCount?: number
            status?: string
        }

        expect(payload.status)
            .toBe('Closed')
        expect(payload.requiredMemberCount)
            .toBe(2)
        expect(payload)
            .not
            .toHaveProperty('assignedMemberHandles')
        expect(payload)
            .not
            .toHaveProperty('assignmentDetails')
    })

    it('redirects to the saved parent project engagements list after creating an engagement', async () => {
        const user = userEvent.setup()

        mockedCreateEngagement.mockResolvedValue({
            anticipatedStart: 'Immediate',
            assignedMemberHandles: [],
            assignments: [],
            compensationRange: '',
            countries: ['US'],
            createdAt: '',
            description: 'Created engagement description',
            durationWeeks: 4,
            id: 'engagement-2',
            isPrivate: false,
            projectId: '456',
            requiredMemberCount: 1,
            role: 'SOFTWARE_DEVELOPER',
            skills: [
                {
                    id: 'skill-1',
                    name: 'React',
                },
            ],
            status: 'Open',
            timezones: ['America/New_York'],
            title: 'Created engagement',
            updatedAt: '',
            workload: 'FULL_TIME',
        } as any)

        render(
            <MemoryRouter>
                <EngagementEditorForm
                    isEditMode={false}
                    projectId='123'
                />
            </MemoryRouter>,
        )

        await user.type(screen.getByLabelText('Title'), 'Created engagement')
        await user.type(screen.getByLabelText('Duration in weeks'), '4')
        await user.type(screen.getByLabelText('Description'), 'Created engagement description')
        await user.click(screen.getByRole('button', { name: 'Save Engagement' }))

        await waitFor(() => {
            expect(mockedCreateEngagement)
                .toHaveBeenCalled()
        })

        expect(mockedShowSuccessToast)
            .toHaveBeenCalledWith('Engagement created successfully')

        expect(mockNavigate)
            .toHaveBeenCalledWith('/work/projects/456/engagements')
    })

    it('redirects to the project engagements list after editing an engagement', async () => {
        const user = userEvent.setup()

        mockedUpdateEngagement.mockResolvedValue({
            anticipatedStart: 'Immediate',
            assignedMemberHandles: [],
            assignments: [],
            compensationRange: '',
            countries: ['US'],
            createdAt: '',
            description: 'Updated engagement description',
            durationWeeks: 4,
            id: 'engagement-1',
            isPrivate: false,
            projectId: '123',
            requiredMemberCount: 1,
            role: 'SOFTWARE_DEVELOPER',
            skills: [
                {
                    id: 'skill-1',
                    name: 'React',
                },
            ],
            status: 'Open',
            timezones: ['America/New_York'],
            title: 'Updated engagement',
            updatedAt: '',
            workload: 'FULL_TIME',
        } as any)

        render(
            <MemoryRouter>
                <EngagementEditorForm
                    engagement={{
                        anticipatedStart: 'Immediate',
                        countries: ['US'],
                        description: 'Original engagement description',
                        durationWeeks: 4,
                        id: 'engagement-1',
                        isPrivate: false,
                        projectId: '123',
                        role: 'SOFTWARE_DEVELOPER',
                        skills: [
                            {
                                id: 'skill-1',
                                name: 'React',
                            },
                        ],
                        status: 'Open',
                        timezones: ['America/New_York'],
                        title: 'Original engagement',
                        workload: 'FULL_TIME',
                    } as any}
                    isEditMode
                    projectId='123'
                />
            </MemoryRouter>,
        )

        const titleField = screen.getByLabelText('Title')

        await user.clear(titleField)
        await user.type(titleField, 'Updated engagement')
        await user.click(screen.getByRole('button', { name: 'Save Engagement' }))

        await waitFor(() => {
            expect(mockedUpdateEngagement)
                .toHaveBeenCalled()
        })

        expect(mockedShowSuccessToast)
            .toHaveBeenCalledWith('Engagement saved successfully')

        expect(mockNavigate)
            .toHaveBeenCalledWith('/work/projects/123/engagements')
    })
})
