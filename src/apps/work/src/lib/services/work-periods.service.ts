import { xhrGetAsync } from '~/libs/core'

import { ENGAGEMENTS_ROOT_API_URL } from '../constants'
import {
    PaidWorkPeriodListResponse,
    PaidWorkPeriodQuery,
    WorkPeriodQuery,
    WorkPeriodSummaryResponse,
} from '../models'

function toQueryString(query: PaidWorkPeriodQuery): string {
    const params = new URLSearchParams()

    if (query.engagement?.trim()) {
        params.set('engagement', query.engagement.trim())
    }

    if (query.assignee?.trim()) {
        params.set('assignee', query.assignee.trim())
    }

    if (query.fromDate) {
        params.set('fromDate', query.fromDate)
    }

    if (query.toDate) {
        params.set('toDate', query.toDate)
    }

    if (query.paidFromDate) {
        params.set('paidFromDate', query.paidFromDate)
    }

    if (query.paidToDate) {
        params.set('paidToDate', query.paidToDate)
    }

    if (query.excludeTestProjects) {
        params.set('excludeTestProjects', 'true')
    }

    if (query.page) {
        params.set('page', String(query.page))
    }

    if (query.perPage) {
        params.set('perPage', String(query.perPage))
    }

    const queryString = params.toString()

    return queryString ? `?${queryString}` : ''
}

function normalizeError(error: unknown, fallbackMessage: string): Error {
    const typedError = error as { message?: string, response?: { data?: { message?: string } } }

    return new Error(typedError?.response?.data?.message || typedError?.message || fallbackMessage)
}

/**
 * Payments made for a work period or paid inside a date range, for the Paid Work Periods tab.
 * Timesheet payments cover the dates of the entries they paid; payments made without timesheets are
 * placed on their paid date.
 */
export async function fetchPaidWorkPeriods(query: PaidWorkPeriodQuery): Promise<PaidWorkPeriodListResponse> {
    try {
        return await xhrGetAsync<PaidWorkPeriodListResponse>(
            `${ENGAGEMENTS_ROOT_API_URL}/timesheets/work-periods/paid${toQueryString(query)}`,
        )
    } catch (error) {
        throw normalizeError(error, 'Failed to load paid work periods')
    }
}

/** Each assignment's work period split into runs of the same state, for the Summary tab. */
export async function fetchWorkPeriodSummary(query: WorkPeriodQuery): Promise<WorkPeriodSummaryResponse> {
    try {
        return await xhrGetAsync<WorkPeriodSummaryResponse>(
            `${ENGAGEMENTS_ROOT_API_URL}/timesheets/work-periods/summary${toQueryString(query)}`,
        )
    } catch (error) {
        throw normalizeError(error, 'Failed to load the work period summary')
    }
}
