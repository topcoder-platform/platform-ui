/* eslint-disable import/no-extraneous-dependencies, ordered-imports/ordered-imports */
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react'

import { useFetchProjectsByIds } from '../../hooks'
import {
    fetchProjectsByIds,
    searchProjects,
} from '../../services'

import { ProjectSearchSelect } from './ProjectSearchSelect'

jest.mock('../../services', () => ({
    fetchProjectsByIds: jest.fn(),
    searchProjects: jest.fn(),
}))

jest.mock('../../hooks', () => ({
    useFetchProjectsByIds: jest.fn(),
}))

const mockedSearchProjects = searchProjects as jest.Mock
const mockedFetchProjectsByIds = fetchProjectsByIds as jest.Mock
const mockedUseFetchProjectsByIds = useFetchProjectsByIds as jest.Mock

function getInput(): HTMLInputElement {
    return document.getElementById('project-search') as HTMLInputElement
}

function openMenu(): void {
    const input = getInput()

    fireEvent.focus(input)
    fireEvent.keyDown(input, { key: 'ArrowDown' })
}

function typeInto(value: string): void {
    fireEvent.change(getInput(), { target: { value } })
}

describe('ProjectSearchSelect', () => {
    beforeEach(() => {
        jest.clearAllMocks()

        mockedSearchProjects.mockImplementation(async ({ keyword }: { keyword?: string }) => (
            keyword
                ? [{ id: 11, name: `Match for ${keyword}`, status: 'active' }]
                : [
                    { id: 1, name: 'Recent Alpha', status: 'active' },
                    { id: 2, name: 'Recent Beta', status: 'active' },
                ]
        ))
        mockedFetchProjectsByIds.mockResolvedValue([])
        mockedUseFetchProjectsByIds.mockReturnValue({
            error: undefined,
            isLoading: false,
            projects: [],
        })
    })

    it('loads the most recent projects only when the menu is opened', async () => {
        render(
            <ProjectSearchSelect
                inputId='project-search'
                memberOnly
                onChange={jest.fn()}
                status='active'
            />,
        )

        expect(mockedSearchProjects)
            .not
            .toHaveBeenCalled()

        openMenu()

        expect(await screen.findByText('Recent Alpha'))
            .toBeTruthy()
        expect(screen.getByText('Recent Beta'))
            .toBeTruthy()
        expect(mockedSearchProjects)
            .toHaveBeenCalledTimes(1)
        expect(mockedSearchProjects)
            .toHaveBeenCalledWith({
                memberOnly: true,
                perPage: 20,
                status: 'active',
            })
    })

    it('filters recent projects locally for one character and searches the API from two', async () => {
        render(
            <ProjectSearchSelect
                inputId='project-search'
                onChange={jest.fn()}
            />,
        )

        openMenu()
        await screen.findByText('Recent Alpha')

        typeInto('b')

        expect(await screen.findByText('Recent Beta'))
            .toBeTruthy()
        expect(screen.queryByText('Recent Alpha'))
            .toBeNull()
        expect(mockedSearchProjects)
            .toHaveBeenCalledTimes(1)

        typeInto('be')
        typeInto('bet')

        expect(await screen.findByText('Match for bet'))
            .toBeTruthy()
        // The debounce drops the superseded "be" search.
        expect(mockedSearchProjects)
            .toHaveBeenCalledTimes(2)
        expect(mockedSearchProjects)
            .toHaveBeenLastCalledWith({
                keyword: 'bet',
                memberOnly: false,
                perPage: 20,
                status: undefined,
            })
        expect(mockedFetchProjectsByIds)
            .not
            .toHaveBeenCalled()
    })

    it('also matches a numeric input as a project id', async () => {
        mockedFetchProjectsByIds.mockResolvedValue([
            { id: 12345, name: 'Project by id', status: 'active' },
        ])

        render(
            <ProjectSearchSelect
                inputId='project-search'
                onChange={jest.fn()}
                status='active'
            />,
        )

        getInput()
            .focus()
        typeInto('12345')

        expect(await screen.findByText('Project by id'))
            .toBeTruthy()
        expect(screen.getByText('Match for 12345'))
            .toBeTruthy()
        expect(mockedFetchProjectsByIds)
            .toHaveBeenCalledWith(['12345'], { memberOnly: false })
    })

    it('reports the selected project id', async () => {
        const onChange = jest.fn()

        render(
            <ProjectSearchSelect
                inputId='project-search'
                onChange={onChange}
            />,
        )

        openMenu()
        fireEvent.click(await screen.findByText('Recent Beta'))

        expect(onChange)
            .toHaveBeenCalledWith('2')
    })

    it('resolves the name of a preset project by id', async () => {
        mockedUseFetchProjectsByIds.mockImplementation((projectIds: string[]) => ({
            error: undefined,
            isLoading: false,
            projects: projectIds.includes('77')
                ? [{ id: 77, name: 'Preset Project' }]
                : [],
        }))

        const { rerender }: ReturnType<typeof render> = render(
            <ProjectSearchSelect
                inputId='project-search'
                onChange={jest.fn()}
                value='77'
            />,
        )

        expect(screen.getByText('Preset Project'))
            .toBeTruthy()
        expect(mockedUseFetchProjectsByIds)
            .toHaveBeenCalledWith(['77'], { memberOnly: false })

        rerender(
            <ProjectSearchSelect
                inputId='project-search'
                onChange={jest.fn()}
                placeholder='All projects'
            />,
        )

        await waitFor(() => {
            expect(screen.queryByText('Preset Project'))
                .toBeNull()
        })
        expect(screen.getByText('All projects'))
            .toBeTruthy()
    })

    it('does not look up a selected project it already knows', async () => {
        const { rerender }: ReturnType<typeof render> = render(
            <ProjectSearchSelect
                inputId='project-search'
                onChange={jest.fn()}
            />,
        )

        openMenu()
        await screen.findByText('Recent Alpha')

        mockedUseFetchProjectsByIds.mockClear()
        act(() => {
            rerender(
                <ProjectSearchSelect
                    inputId='project-search'
                    onChange={jest.fn()}
                    value='1'
                />,
            )
        })

        expect(document.querySelector('.select__single-value')?.textContent)
            .toBe('Recent Alpha')
        expect(mockedUseFetchProjectsByIds)
            .toHaveBeenLastCalledWith([], { memberOnly: false })
    })
})
