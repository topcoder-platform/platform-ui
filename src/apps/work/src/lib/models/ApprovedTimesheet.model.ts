/**
 * One approval on the Approved Timesheets tab: the unpaid entries one approver approved together on
 * one assignment. With paid timesheets shown, an approval's paid entries are their own row, per payment.
 */
export interface ApprovedTimesheetRow {
    agreementRate: string | null
    approvalComment: string | null
    approvedAt: string
    approvedBy: string | null
    approvedByHandle: string | null
    approvedByName: string | null
    assigneeHandle: string
    assigneeId: string
    assignmentId: string
    engagementId: string
    engagementTitle: string
    /** The approved, unpaid entries a payment for this row consumes; for a paid row, the entries paid. */
    entryIds: string[]
    /** Approved, unpaid hours in this approval; for a paid row, the hours paid. */
    hours: number
    /** Assignment total hours minus processed payment hours; null without a total or when unavailable. */
    hoursLeft: number | null
    id: string
    /** True when the entries were already paid: such a row must not be paid again. */
    paid?: boolean
    paidAt?: string | null
    paymentCycle: string
    /** Finance payment the entries were paid with; null for an unpaid row. */
    paymentReference?: string | null
    /**
     * Finance status of that payment, e.g. PAID, OWED, CANCELLED or FAILED; null for an unpaid row or
     * when finance could not be read. A paid row cannot be paid again whatever its status.
     */
    paymentStatus?: string | null
    projectId: string
    projectName: string | null
    ratePerHour: string | null
    standardHoursPerDay: number | null
    standardHoursPerWeek: number | null
    /** YYYY-MM-DD */
    workPeriodEnd: string
    /** YYYY-MM-DD */
    workPeriodStart: string
}

export interface ApprovedTimesheetQuery {
    assignee?: string
    engagement?: string
    /** Leaves out the test projects the API is configured with. */
    excludeTestProjects?: boolean
    /** Also lists approvals that were already paid. */
    includePaid?: boolean
    page?: number
    perPage?: number
}

export interface ApprovedTimesheetListResponse {
    data: ApprovedTimesheetRow[]
    meta: {
        page: number
        perPage: number
        totalCount: number
        totalPages: number
    }
}
