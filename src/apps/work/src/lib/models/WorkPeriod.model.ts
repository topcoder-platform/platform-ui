/** Filters shared by the Work Periods tabs. Dates are YYYY-MM-DD. */
export interface WorkPeriodQuery {
    assignee?: string
    engagement?: string
    /** Leaves out the test projects the API is configured with. */
    excludeTestProjects?: boolean
    fromDate?: string
    page?: number
    perPage?: number
    toDate?: string
}

export interface WorkPeriodListMeta {
    page: number
    perPage: number
    totalCount: number
    totalPages: number
}

/** Paid from approved timesheets, or from the assignment directly without timesheets. */
export type PaidWorkPeriodSource = 'ASSIGNMENT' | 'TIMESHEET'

export interface PaidWorkPeriodRow {
    assigneeHandle: string
    assigneeId: string
    assignmentId: string
    challengeFee: number | null
    engagementId: string
    engagementTitle: string
    hours: number | null
    id: string
    memberPaymentAmount: number | null
    paidAt: string
    paidBy: string | null
    paidByHandle: string | null
    paymentId: string | null
    projectId: string
    source: PaidWorkPeriodSource
    /** YYYY-MM-DD. For a payment made without timesheets, the paid date. */
    workPeriodEnd: string
    /** YYYY-MM-DD. For a payment made without timesheets, the paid date. */
    workPeriodStart: string
}

export interface PaidWorkPeriodListResponse {
    data: PaidWorkPeriodRow[]
    /** False when finance could not be read: payments made without timesheets are missing. */
    financeAvailable: boolean
    meta: WorkPeriodListMeta
}

export type WorkPeriodStatus = 'APPROVED' | 'NOT_SUBMITTED' | 'PAID' | 'PENDING_APPROVAL'

export interface WorkPeriodSummaryPeriod {
    /** YYYY-MM-DD */
    end: string
    /** YYYY-MM-DD */
    start: string
    status: WorkPeriodStatus
}

export interface WorkPeriodSummaryRow {
    assigneeHandle: string
    assigneeId: string
    assignmentId: string
    engagementId: string
    engagementTitle: string
    id: string
    /** Consecutive runs of days in the same state, in date order. */
    periods: WorkPeriodSummaryPeriod[]
    projectId: string
}

export interface WorkPeriodSummaryResponse {
    data: WorkPeriodSummaryRow[]
    meta: WorkPeriodListMeta
}
