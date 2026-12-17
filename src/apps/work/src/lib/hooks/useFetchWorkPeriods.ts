import useSWR, { SWRResponse } from 'swr'

import {
    PaidWorkPeriodListResponse,
    PaidWorkPeriodQuery,
    WorkPeriodQuery,
    WorkPeriodSummaryResponse,
} from '../models'
import { fetchPaidWorkPeriods, fetchWorkPeriodSummary } from '../services'

export interface UseFetchWorkPeriodsResult<TResponse> {
    data: TResponse | undefined
    error: Error | undefined
    isLoading: boolean
    mutate: SWRResponse<TResponse, Error>['mutate']
}

function toKey(name: string, query: PaidWorkPeriodQuery): string[] {
    return [
        name,
        query.engagement || '',
        query.assignee || '',
        query.fromDate || '',
        query.toDate || '',
        query.paidFromDate || '',
        query.paidToDate || '',
        query.excludeTestProjects ? 'exclude-test-projects' : '',
        String(query.page || ''),
        String(query.perPage || ''),
    ]
}

/** Loads the Paid Work Periods tab. The API scopes rows to the caller, like the Approved tab. */
export function useFetchPaidWorkPeriods(
    query: PaidWorkPeriodQuery,
    enabled: boolean = true,
): UseFetchWorkPeriodsResult<PaidWorkPeriodListResponse> {
    const result: SWRResponse<PaidWorkPeriodListResponse, Error> = useSWR<PaidWorkPeriodListResponse, Error>(
        enabled ? toKey('work/paid-work-periods', query) : undefined,
        () => fetchPaidWorkPeriods(query),
        { errorRetryCount: 2, shouldRetryOnError: true },
    )

    return {
        data: result.data,
        error: result.error,
        isLoading: enabled && !result.data && !result.error,
        mutate: result.mutate,
    }
}

/** Loads the Summary tab for a work period; it is only requested once both dates are picked. */
export function useFetchWorkPeriodSummary(
    query: WorkPeriodQuery,
    enabled: boolean = true,
): UseFetchWorkPeriodsResult<WorkPeriodSummaryResponse> {
    const result: SWRResponse<WorkPeriodSummaryResponse, Error> = useSWR<WorkPeriodSummaryResponse, Error>(
        enabled ? toKey('work/work-period-summary', query) : undefined,
        () => fetchWorkPeriodSummary(query),
        { errorRetryCount: 2, shouldRetryOnError: true },
    )

    return {
        data: result.data,
        error: result.error,
        isLoading: enabled && !result.data && !result.error,
        mutate: result.mutate,
    }
}
