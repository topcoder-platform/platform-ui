import { Skill } from './Skill.model'

export type EngagementRole = 'DESIGNER' | 'SOFTWARE_DEVELOPER' | 'DATA_SCIENTIST' | 'DATA_ENGINEER'

export type EngagementRoleLevel = 'JUNIOR' | 'MID' | 'SENIOR'

export type EngagementWorkload = 'FULL_TIME' | 'FRACTIONAL'

export type EngagementAnticipatedStart = 'FEW_DAYS' | 'FEW_WEEKS' | 'IMMEDIATE'

export type EngagementStatus =
    'Active'
    | 'Cancelled'
    | 'Closed'
    | 'On Hold'
    | 'Open'
    | 'Pending Assignment'

export type ApplicationStatus = 'REJECTED' | 'SELECTED' | 'SHORTLISTED' | 'SUBMITTED' | 'UNDER_REVIEW'

export type AssignmentStatus = 'ACTIVE' | 'ASSIGNED' | 'COMPLETED' | 'OFFER_REJECTED' | 'SELECTED' | 'TERMINATED'

export type PaymentCycle = 'WEEKLY' | 'FORTNIGHTLY' | 'MONTHLY'

export type AssignmentSource =
    | 'CUSTOMER_REFERRAL'
    | 'DIRECT'
    | 'TOPCODER_COMMUNITY'
    | 'VENDOR'
    | 'WIPRO_REFERRAL'

export interface Assignment {
    agreementRate: string
    candidateWiproId?: string
    /** Assignment duration in weeks (up to 2 decimals). */
    durationWeeks?: number | string
    endDate: string
    engagementId: number | string
    id: number | string
    /**
     * When the assignment's latest payment was created. Absent when it was never paid, was not
     * requested, or finance could not be read.
     */
    lastPaidAt?: string
    memberHandle: string
    memberId: number | string
    otherRemarks: string
    paymentCycle?: PaymentCycle | string
    ratePerHour?: string
    source?: AssignmentSource | string
    startDate: string
    standardHoursPerDay?: number | string
    standardHoursPerWeek?: number | string
    status: AssignmentStatus | string
    terminationReason?: string
    /** Hours allocated to the assignment overall; hours left are derived from it. Optional. */
    totalHours?: number | string
    termsAccepted: boolean
    wiproIdEndDate?: string
}

export interface Application {
    address?: string
    availability: string
    coverLetter?: string
    createdAt: string
    /** URL of the CV file the applicant uploaded to S3 through Uppy. */
    cvFileUrl?: string
    email: string
    engagementId: number | string
    /** Pay rate the applicant expects, as entered by the applicant. */
    expectedPayRate?: string
    handle: string
    id: number | string
    mobileNumber?: string
    name: string
    portfolioUrls?: string[]
    /** How the applicant came to know of the opportunity. */
    referralSource?: string
    /** Link to a resume or professional profile (LinkedIn, Google Drive CV, personal website). */
    resumeUrl?: string
    status: ApplicationStatus | string
    updatedAt?: string
    userId: number | string
    /** Only present on applications submitted before the field was removed from the form. */
    yearsOfExperience?: number
}

/**
 * A manager authorized to approve timesheets on an engagement.
 *
 * The list lives in the engagements API and is shared with the Engagements Portal: both apps read and
 * write the same endpoints, so a manager added in either one shows up in the other.
 */
export interface EngagementManager {
    handle: string
    name: string | null
    userId: string
}

/**
 * Identity of the member being granted approval authority.
 *
 * `userId` is the authoritative field - authority is keyed on it. `handle` and `name` are display
 * values the caller already has from the member picker, sent so the API does not have to look the
 * member up again.
 */
export interface AssignEngagementManagerPayload {
    handle?: string
    name?: string
    userId: string
}

export interface Engagement {
    account?: string
    anticipatedStart: EngagementAnticipatedStart | string
    applications?: Application[]
    applicationsCount?: number
    assignedMemberHandles: string[]
    assignments: Assignment[]
    compensationRange: string
    countries: string[]
    createdAt: string
    description: string
    durationWeeks: number
    id: number | string
    isPrivate: boolean
    managers?: EngagementManager[]
    project?: {
        /** Customer from the project details; only on privileged listings. */
        customer?: string
        id?: number | string
        name?: string
    }
    projectId: number | string
    projectName?: string
    receivedDateFromAccount?: string
    requiredMemberCount: number
    role: EngagementRole | string
    roleLevel?: EngagementRoleLevel | string
    skills: Skill[]
    smu?: string
    spoc?: string
    status: EngagementStatus | string
    timezones: string[]
    title: string
    updatedAt: string
    workload: EngagementWorkload | string
}

/**
 * Approved, unpaid hours available for a payment period.
 *
 * `totalHours` is an exact decimal string: it is multiplied by the hourly rate to produce money, so it
 * never travels as a float.
 */
export interface TimesheetPaymentSummary {
    alreadyPaidEntryIds: string[]
    /** Every approved hour in the period, paid or not. */
    approvedHours: string
    entryIds: string[]
    /** Standard hours for the period's weekdays inside the assignment; null when it cannot be derived. */
    expectedHours: string | null
    /** Hours in the period a payment already consumed. */
    paidHours: string
    ratePerHour: string | null
    totalDays: number
    /** Approved, unpaid hours - what this payment would cover. */
    totalHours: string
}

export interface TimesheetPaymentEntry {
    hoursWorked: string
    id: string
    paidAt: string
    paymentReference: string
    workDate: string
}

export interface EngagementFilters {
    countries?: string[]
    /** Leaves out the test projects the API is configured with. */
    excludeTestProjects?: boolean
    /** Adds `lastPaidAt` to every assignment; needs `includePrivate`. */
    includeLastPaidAt?: boolean
    includePrivate?: boolean
    page?: number
    perPage?: number
    projectId?: number | string
    projectIds?: Array<number | string>
    sortBy?: string
    sortOrder?: 'asc' | 'desc'
    status?: string | string[]
    timezones?: string[]
    title?: string
}

export interface AssignmentPayment {
    amount?: number
    attributes?: {
        agreementRate?: number | string
        assignmentId?: number | string
        hoursWorked?: number | string
        remarks?: string
        timesheetEntryIds?: string[]
    }
    billingAccountId?: number | string
    challengeFee?: number | string
    createdBy?: string
    createdByHandle?: string
    createdAt?: string
    datePaid?: string
    description?: string
    details?: Array<{
        amount?: number
        billingAccount?: number | string
        billingAccountName?: string
        challengeFee?: number | string
        datePaid?: string
        grossAmount?: number
        hoursWorked?: number | string
        releaseDate?: string
        /** Finance payment status of this installment, e.g. PAID or CANCELLED. */
        status?: string
        totalAmount?: number
    }>
    hoursWorked?: number | string
    id?: number | string
    paymentId?: number | string
    paymentAmount?: number | string
    releaseDate?: string
    status?: string
    title?: string
    updatedAt?: string
}
