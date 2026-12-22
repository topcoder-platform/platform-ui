import { useMemo } from 'react'
import useSWR, { SWRResponse } from 'swr'

import { fetchProjectsByIds, ProjectSummary } from '../services'

export interface UseFetchProjectsByIdsParams {
    enabled?: boolean
    memberOnly?: boolean
}

export interface UseFetchProjectsByIdsResult {
    projects: ProjectSummary[]
    isLoading: boolean
    error: Error | undefined
}

/**
 * Loads the projects with the given ids (as visible to the caller), e.g. to
 * show names for project ids that are already known.
 *
 * Does nothing when the id list is empty.
 */
export function useFetchProjectsByIds(
    projectIds: Array<number | string | undefined>,
    {
        enabled = true,
        memberOnly = false,
    }: UseFetchProjectsByIdsParams = {},
): UseFetchProjectsByIdsResult {
    const normalizedIdsKey = useMemo(
        () => Array.from(new Set(
            projectIds
                .map(projectId => String(projectId ?? '')
                    .trim())
                .filter(Boolean),
        ))
            .sort()
            .join(','),
        [projectIds],
    )
    const shouldFetch = enabled && !!normalizedIdsKey

    const {
        data,
        error,
    }: SWRResponse<ProjectSummary[], Error>
        = useSWR<ProjectSummary[], Error>(
            shouldFetch
                ? ['work/projects/by-ids', normalizedIdsKey, memberOnly]
                : undefined,
            () => fetchProjectsByIds(normalizedIdsKey.split(','), {
                memberOnly,
            }),
            {
                errorRetryCount: 2,
                revalidateOnFocus: false,
                shouldRetryOnError: true,
            },
        )

    return {
        error,
        isLoading: shouldFetch && !data && !error,
        projects: data || [],
    }
}
