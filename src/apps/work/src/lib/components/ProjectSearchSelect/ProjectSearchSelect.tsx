import {
    FC,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react'
import { SingleValue } from 'react-select'
import AsyncSelect from 'react-select/async'

import { useFetchProjectsByIds } from '../../hooks'
import { ProjectStatusValue } from '../../models'
import {
    fetchProjectsByIds,
    ProjectSummary,
    searchProjects,
} from '../../services'

const PROJECT_SEARCH_DEBOUNCE_MS = 300
const PROJECT_SEARCH_MIN_LENGTH = 2
const PROJECT_SEARCH_PAGE_SIZE = 20

interface ProjectOption {
    label: string
    value: string
}

export interface ProjectSearchSelectProps {
    /** `id` of the underlying input, so a `<label htmlFor>` can target it. */
    inputId: string
    /** Selected project id, or `undefined` for no selection. */
    value?: string
    onChange: (projectId: string | undefined) => void
    /** Restricts results to projects the caller is a member of. */
    memberOnly?: boolean
    /** Restricts search results to projects with this status. */
    status?: ProjectStatusValue
    placeholder?: string
}

const NO_OPTIONS: ProjectOption[] = []
const NO_PROJECT_IDS: string[] = []
const NUMERIC_ID_PATTERN = /^\d+$/

function toProjectOption(project: ProjectSummary): ProjectOption {
    return {
        label: project.name,
        value: String(project.id),
    }
}

function getErrorMessage(error: unknown): string {
    return error instanceof Error && error.message
        ? error.message
        : 'Failed to search projects.'
}

/**
 * Searches projects the caller can see by name as the user types, instead of
 * loading every project up front.
 *
 * Opening the menu shows the most recently active projects; typing at least
 * {@link PROJECT_SEARCH_MIN_LENGTH} characters runs a debounced keyword search.
 * A purely numeric input also matches the project with that id. The selected
 * project's name is resolved by id when it was not picked from the results
 * (e.g. when the value is preset by the page).
 */
export const ProjectSearchSelect: FC<ProjectSearchSelectProps> = (props: ProjectSearchSelectProps) => {
    const memberOnly = !!props.memberOnly
    const status = props.status
    const onChange = props.onChange
    const selectedProjectId = String(props.value ?? '')
        .trim()

    const [projectNames, setProjectNames] = useState<Record<string, string>>({})
    const [recentOptions, setRecentOptions] = useState<ProjectOption[] | undefined>()
    const [isLoadingRecent, setIsLoadingRecent] = useState<boolean>(false)
    const [searchError, setSearchError] = useState<string | undefined>()
    const isMountedRef = useRef<boolean>(true)
    const recentRequestRef = useRef<boolean>(false)
    const searchScope = `${memberOnly}:${status ?? ''}`
    const searchScopeRef = useRef<string>(searchScope)
    searchScopeRef.current = searchScope

    useEffect(() => {
        isMountedRef.current = true

        return () => {
            isMountedRef.current = false
        }
    }, [])

    // Results depend on the scope, so drop what was loaded for the previous one.
    useEffect(() => {
        recentRequestRef.current = false
        setRecentOptions(undefined)
    }, [searchScope])

    const rememberProjects = useCallback((projects: ProjectSummary[]): void => {
        if (!projects.length || !isMountedRef.current) {
            return
        }

        setProjectNames(previousNames => {
            const nextNames = { ...previousNames }

            projects.forEach(project => {
                nextNames[String(project.id)] = project.name
            })

            return nextNames
        })
    }, [])

    const needsSelectedProjectLookup = !!selectedProjectId && !projectNames[selectedProjectId]
    const selectedProjectLookup = useFetchProjectsByIds(
        needsSelectedProjectLookup ? [selectedProjectId] : NO_PROJECT_IDS,
        { memberOnly },
    )

    const selectedOption = useMemo<ProjectOption | undefined>(() => {
        if (!selectedProjectId) {
            return undefined
        }

        const name = projectNames[selectedProjectId]
            || selectedProjectLookup.projects
                .find(project => String(project.id) === selectedProjectId)
                ?.name

        if (name) {
            return { label: name, value: selectedProjectId }
        }

        return {
            label: selectedProjectLookup.isLoading ? 'Loading…' : selectedProjectId,
            value: selectedProjectId,
        }
    }, [projectNames, selectedProjectId, selectedProjectLookup.isLoading, selectedProjectLookup.projects])

    const handleMenuOpen = useCallback((): void => {
        if (recentOptions || recentRequestRef.current) {
            return
        }

        const requestScope = searchScope
        const isCurrentRequest = (): boolean => isMountedRef.current
            && searchScopeRef.current === requestScope

        recentRequestRef.current = true
        setIsLoadingRecent(true)
        setSearchError(undefined)

        searchProjects({
            memberOnly,
            perPage: PROJECT_SEARCH_PAGE_SIZE,
            status,
        })
            .then(projects => {
                rememberProjects(projects)

                if (isCurrentRequest()) {
                    setRecentOptions(projects.map(toProjectOption))
                }
            })
            .catch(error => {
                if (isCurrentRequest()) {
                    setSearchError(getErrorMessage(error))
                }
            })
            .finally(() => {
                if (isCurrentRequest()) {
                    recentRequestRef.current = false
                }

                if (isMountedRef.current) {
                    setIsLoadingRecent(false)
                }
            })
    }, [memberOnly, recentOptions, rememberProjects, searchScope, status])

    const searchProjectOptions = useCallback(async (keyword: string): Promise<ProjectOption[]> => {
        setSearchError(undefined)

        try {
            const [keywordMatches, idMatches] = await Promise.all([
                searchProjects({
                    keyword,
                    memberOnly,
                    perPage: PROJECT_SEARCH_PAGE_SIZE,
                    status,
                }),
                // Keyword search only matches names/descriptions, so look numeric input up as an id too.
                NUMERIC_ID_PATTERN.test(keyword)
                    ? fetchProjectsByIds([keyword], { memberOnly })
                        .then(projects => projects.filter(project => !status || project.status === status))
                        .catch(() => [] as ProjectSummary[])
                    : Promise.resolve([] as ProjectSummary[]),
            ])
            const projects = [
                ...idMatches,
                ...keywordMatches.filter(project => !idMatches.some(match => match.id === project.id)),
            ]

            rememberProjects(projects)

            return projects.map(toProjectOption)
        } catch (error) {
            if (isMountedRef.current) {
                setSearchError(getErrorMessage(error))
            }

            return []
        }
    }, [memberOnly, rememberProjects, status])

    const debounceTimeoutRef = useRef<number | undefined>()
    const resolvePendingSearchRef = useRef<((options: ProjectOption[]) => void) | undefined>()

    useEffect(() => () => {
        window.clearTimeout(debounceTimeoutRef.current)
    }, [])

    const loadOptions = useCallback((inputValue: string): Promise<ProjectOption[]> => {
        const keyword = inputValue.trim()

        // The search this one replaces is never run; settle it so it isn't left pending.
        // react-select ignores results for input that has since changed.
        window.clearTimeout(debounceTimeoutRef.current)
        resolvePendingSearchRef.current?.(NO_OPTIONS)
        resolvePendingSearchRef.current = undefined

        if (keyword.length < PROJECT_SEARCH_MIN_LENGTH) {
            const normalizedKeyword = keyword.toLowerCase()

            return Promise.resolve((recentOptions || NO_OPTIONS).filter(
                option => option.label
                    .toLowerCase()
                    .includes(normalizedKeyword),
            ))
        }

        return new Promise(resolve => {
            resolvePendingSearchRef.current = resolve
            debounceTimeoutRef.current = window.setTimeout(() => {
                resolvePendingSearchRef.current = undefined
                searchProjectOptions(keyword)
                    .then(resolve)
            }, PROJECT_SEARCH_DEBOUNCE_MS)
        })
    }, [recentOptions, searchProjectOptions])

    const noOptionsMessage = useCallback(
        ({ inputValue }: { inputValue: string }): string => {
            if (searchError) {
                return searchError
            }

            const keyword = inputValue.trim()

            if (!keyword) {
                return recentOptions?.length === 0
                    ? 'No projects found'
                    : 'Type to search projects'
            }

            if (keyword.length < PROJECT_SEARCH_MIN_LENGTH) {
                return `Type at least ${PROJECT_SEARCH_MIN_LENGTH} characters to search projects`
            }

            return 'No matching projects found'
        },
        [recentOptions, searchError],
    )

    const handleChange = useCallback((option: SingleValue<ProjectOption>): void => {
        onChange(option?.value || undefined)
    }, [onChange])

    return (
        <AsyncSelect<ProjectOption, false>
            inputId={props.inputId}
            className='react-select-container'
            classNamePrefix='select'
            // react-select keeps its per-input cache until this value changes, so key it by
            // everything the results depend on (short inputs are filtered from the recent list).
            cacheOptions={`${searchScope}:${recentOptions ? 'recent' : ''}`}
            defaultOptions={recentOptions || NO_OPTIONS}
            isClearable
            isLoading={isLoadingRecent}
            loadOptions={loadOptions}
            noOptionsMessage={noOptionsMessage}
            onChange={handleChange}
            onMenuOpen={handleMenuOpen}
            placeholder={props.placeholder ?? 'Search projects'}
            // `undefined` would make react-select fall back to its own state and keep showing a
            // selection after the page clears it.
            // eslint-disable-next-line unicorn/no-null
            value={selectedOption ?? null}
        />
    )
}

export default ProjectSearchSelect
