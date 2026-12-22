import useSWR, { SWRResponse } from 'swr'

import { fetchProjects, ProjectSummary } from '../services'

export interface UseFetchProjectsParams {
    enabled?: boolean
    /** Requests project members; only set this when members are inspected. */
    includeMembers?: boolean
    memberOnly?: boolean
}

export interface UseFetchProjectsResult {
    projects: ProjectSummary[]
    isLoading: boolean
    isValidating: boolean
    error: Error | undefined
}

/**
 * Loads every active project visible to the caller.
 *
 * Prefer `ProjectSearchSelect` for pickers and `useFetchProjectsByIds` for
 * labels; this is only for screens that genuinely need the complete list.
 */
export function useFetchProjects(
    {
        enabled = true,
        includeMembers = false,
        memberOnly = false,
    }: UseFetchProjectsParams = {},
): UseFetchProjectsResult {
    const shouldFetch = enabled

    const {
        data,
        error,
        isValidating,
    }: SWRResponse<ProjectSummary[], Error>
        = useSWR<ProjectSummary[], Error>(
            shouldFetch
                ? ['work/projects', memberOnly, includeMembers]
                : undefined,
            () => fetchProjects({
                includeMembers,
                memberOnly,
            }),
            {
                errorRetryCount: 2,
                shouldRetryOnError: true,
            },
        )

    return {
        error,
        isLoading: shouldFetch && !data && !error,
        isValidating,
        projects: data || [],
    }
}
