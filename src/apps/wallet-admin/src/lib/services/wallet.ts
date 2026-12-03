/* eslint-disable camelcase */
import { EnvironmentConfig } from '~/config'
import { CHALLENGE_API_URL, CHALLENGE_API_VERSION } from '~/config/environments/default.env'
import {
    xhrCreateInstance,
    xhrDeleteAsync,
    xhrGetAsync,
    xhrPatchAsync,
    xhrPostAsync,
} from '~/libs/core'
import { getPaginatedAsync, postAsyncWithBlobHandling } from '~/libs/core/lib/xhr/xhr-functions/xhr.functions'
import { fetchChallenge } from '~/apps/work/src/lib/services/challenges.service'

import { resolveAssignmentDurationWeeks } from '../util/assignmentDuration'
import { WalletDetails } from '../models/WalletDetails'
import {
    PaymentEngagementDetails,
    Winning,
    WinningDetail,
    WinningPaymentDetails,
    WinningsType,
} from '../models/WinningDetail'
import { TransactionResponse } from '../models/TransactionId'
import { PaginationInfo } from '../models/PaginationInfo'
import { WinningsAudit } from '../models/WinningsAudit'
import { PayoutAudit } from '../models/PayoutAudit'
import { TrolleyLogReleasePair } from '../models/TrolleyLogReleasePair'
import { ActionLogEntry, ActionLogFilters, MemberContact } from '../models/ActionLogEntry'
import { WALLET_ADMIN_ACTION_ROLES } from '../../config/access.config'
import ApiResponse from '../models/ApiResponse'

const baseUrl = `${EnvironmentConfig.TC_FINANCE_API}`
const memberApiBaseUrl = `${EnvironmentConfig.API.V6}/members`
const rolesApiBaseUrl = `${EnvironmentConfig.API.V6}/roles`
const engagementsApiBaseUrl = `${EnvironmentConfig.API.V6}/engagements/engagements`
const challengeApiBaseUrl = CHALLENGE_API_URL.replace(/\/$/, '')
const challengeApiXhr = xhrCreateInstance()

if (CHALLENGE_API_VERSION) {
    challengeApiXhr.defaults.headers.common['app-version'] = CHALLENGE_API_VERSION
}

interface ChallengePaymentSummaryResponse {
    approvalApprovedBy?: string
    createdBy?: string
}

export interface ChallengePaymentSummary {
    budgetApproverHandle?: string
    creatorHandle?: string
    paymentApproverHandle?: string
}

interface EngagementAssignmentContextResponse {
    assignmentId: string
    /** Legacy assignment duration in months, returned by older API versions. */
    durationMonths?: number | null
    durationWeeks?: number | string | null
    engagementId: string
    engagementTitle: string
    otherRemarks?: string | null
    paymentCycle?: string | null
    projectId: string
    projectName?: string
    ratePerHour?: string | null
    standardHoursPerDay?: number | null
    standardHoursPerWeek?: number | null
    startDate?: string | null
}

interface EngagementAssignmentResponse {
    /** Legacy assignment duration in months, returned by older API versions. */
    durationMonths?: number | string | null
    durationWeeks?: number | string | null
    id: number | string
    memberHandle?: string | null
    memberId?: number | string | null
    otherRemarks?: string | null
    paymentCycle?: string | null
    ratePerHour?: string | null
    standardHoursPerDay?: number | string | null
    standardHoursPerWeek?: number | string | null
    startDate?: string | null
}

type FinanceEngagementDetailsResponse = PaymentEngagementDetails & {
    /** Legacy assignment duration in months, returned by older finance API versions. */
    durationMonths?: number | null
}

type FinanceWinningPaymentDetailsResponse = Omit<WinningPaymentDetails, 'engagementDetails'> & {
    engagementDetails?: FinanceEngagementDetailsResponse
}

interface EngagementResponse {
    assignments?: EngagementAssignmentResponse[] | null
    id: number | string
    project?: {
        id?: number | string | null
        name?: string | null
    } | null
    projectId?: number | string | null
    projectName?: string | null
    title?: string | null
}

/**
 * Normalizes optional string-like API values into trimmed strings.
 *
 * @param value raw API field value.
 * @returns trimmed string when the value is present; otherwise `undefined`.
 * @remarks Used by wallet-admin payment-detail fallbacks to safely reuse
 * identifiers returned by finance and engagements APIs.
 */
function normalizeOptionalString(value: unknown): string | undefined {
    if (typeof value === 'string') {
        const trimmed = value.trim()
        return trimmed || undefined
    }

    if (typeof value === 'number' && Number.isFinite(value)) {
        return String(value)
    }

    return undefined
}

/**
 * Normalizes optional numeric API values into finite numbers.
 *
 * @param value raw API field value.
 * @returns finite number when present; otherwise `undefined`.
 * @remarks The finance and engagements APIs can return numeric fields as either
 * strings or numbers, so wallet-admin normalizes them before rendering.
 */
function normalizeOptionalNumber(value: unknown): number | undefined {
    if (value === undefined || value === null || value === '') {
        return undefined
    }

    const parsedValue = Number(value)
    return Number.isFinite(parsedValue) ? parsedValue : undefined
}

/**
 * Maps assignment-context API data into wallet-admin engagement details.
 *
 * @param context assignment context returned by the engagements API.
 * @returns wallet-admin engagement details for the payment modal.
 * @remarks This keeps the finance payment-details response contract stable even
 * when wallet-admin has to recover missing engagement metadata on the client.
 */
// eslint-disable-next-line complexity
function mergeEngagementDetails(
    primary?: PaymentEngagementDetails,
    fallback?: PaymentEngagementDetails,
): PaymentEngagementDetails | undefined {
    if (!primary && !fallback) {
        return undefined
    }

    return {
        ...fallback,
        ...primary,
        assignmentId: primary?.assignmentId ?? fallback?.assignmentId,
        billingStartDate: primary?.billingStartDate ?? fallback?.billingStartDate,
        durationWeeks: primary?.durationWeeks ?? fallback?.durationWeeks,
        engagementId: primary?.engagementId ?? fallback?.engagementId,
        engagementTitle: primary?.engagementTitle ?? fallback?.engagementTitle,
        otherRemarks: primary?.otherRemarks ?? fallback?.otherRemarks,
        paymentApproverHandle:
            primary?.paymentApproverHandle ?? fallback?.paymentApproverHandle,
        paymentCycle: primary?.paymentCycle ?? fallback?.paymentCycle,
        projectId: primary?.projectId ?? fallback?.projectId,
        projectName: primary?.projectName ?? fallback?.projectName,
        ratePerHour: primary?.ratePerHour ?? fallback?.ratePerHour,
        standardHoursPerDay:
            primary?.standardHoursPerDay ?? fallback?.standardHoursPerDay,
        standardHoursPerWeek:
            primary?.standardHoursPerWeek ?? fallback?.standardHoursPerWeek,
    }
}

function mapAssignmentContextToEngagementDetails(
    context: EngagementAssignmentContextResponse,
): PaymentEngagementDetails {
    const standardHoursPerDay = normalizeOptionalNumber(context.standardHoursPerDay)
        ?? (normalizeOptionalNumber(context.standardHoursPerWeek) !== undefined
            ? Number((Number(context.standardHoursPerWeek) / 5).toFixed(2))
            : undefined)

    return {
        assignmentId: normalizeOptionalString(context.assignmentId),
        billingStartDate: normalizeOptionalString(context.startDate),
        durationWeeks: resolveAssignmentDurationWeeks(context.durationWeeks, context.durationMonths),
        engagementId: normalizeOptionalString(context.engagementId),
        engagementTitle: normalizeOptionalString(context.engagementTitle),
        otherRemarks: normalizeOptionalString(context.otherRemarks),
        paymentCycle: normalizeOptionalString(context.paymentCycle) || 'WEEKLY',
        projectId: normalizeOptionalString(context.projectId),
        projectName: normalizeOptionalString(context.projectName),
        ratePerHour: normalizeOptionalString(context.ratePerHour),
        standardHoursPerDay,
        standardHoursPerWeek: normalizeOptionalNumber(context.standardHoursPerWeek),
    }
}

/**
 * Finds the engagement assignment that best matches a wallet-admin payment row.
 *
 * @param assignments assignments returned by the engagements API.
 * @param winning payment row opened in wallet-admin.
 * @returns the matching assignment, or the only assignment when just one exists.
 * @remarks Wallet-admin may need to resolve details from either a stored
 * assignment ID, a winner ID, or the member handle shown in the payment table.
 */
function findMatchingEngagementAssignment(
    assignments: EngagementAssignmentResponse[] | null | undefined,
    winning: Winning,
): EngagementAssignmentResponse | undefined {
    if (!Array.isArray(assignments) || assignments.length === 0) {
        return undefined
    }

    const assignmentId = normalizeOptionalString(winning.assignmentId)
    if (assignmentId) {
        const assignmentMatch = assignments.find(assignment => (
            normalizeOptionalString(assignment.id) === assignmentId
        ))

        if (assignmentMatch) {
            return assignmentMatch
        }
    }

    const winnerId = normalizeOptionalString(winning.winnerId)
    if (winnerId) {
        const winnerMatch = assignments.find(assignment => (
            normalizeOptionalString(assignment.memberId) === winnerId
        ))

        if (winnerMatch) {
            return winnerMatch
        }
    }

    const winningHandle = normalizeOptionalString(winning.handle)
    const normalizedWinningHandle = winningHandle
        ? winningHandle.toLowerCase()
        : undefined

    if (normalizedWinningHandle) {
        const handleMatch = assignments.find(assignment => (
            normalizeOptionalString(assignment.memberHandle)
                ?.toLowerCase() === normalizedWinningHandle
        ))

        if (handleMatch) {
            return handleMatch
        }
    }

    return assignments.length === 1 ? assignments[0] : undefined
}

/**
 * Builds wallet-admin engagement details from an engagement record fallback.
 *
 * @param engagement engagement details returned by the engagements API.
 * @param winning payment row opened in wallet-admin.
 * @returns wallet-admin engagement details when the engagement can be mapped.
 * @remarks This fallback is used when finance cannot hydrate engagement details
 * but wallet-admin still has enough identifiers to recover them directly.
 */
function buildEngagementDetailsFromEngagement(
    engagement: EngagementResponse,
    winning: Winning,
): PaymentEngagementDetails | undefined {
    const engagementId = normalizeOptionalString(engagement.id)

    if (!engagementId) {
        return undefined
    }

    const assignment = findMatchingEngagementAssignment(engagement.assignments, winning)
    const standardHoursPerDay = normalizeOptionalNumber(assignment?.standardHoursPerDay)
        ?? (normalizeOptionalNumber(assignment?.standardHoursPerWeek) !== undefined
            ? Number((Number(assignment?.standardHoursPerWeek) / 5).toFixed(2))
            : undefined)

    return {
        assignmentId: normalizeOptionalString(assignment?.id) || normalizeOptionalString(winning.assignmentId),
        billingStartDate: normalizeOptionalString(assignment?.startDate),
        durationWeeks: resolveAssignmentDurationWeeks(
            assignment?.durationWeeks,
            assignment?.durationMonths,
        ),
        engagementId,
        engagementTitle: normalizeOptionalString(engagement.title),
        otherRemarks: normalizeOptionalString(assignment?.otherRemarks),
        paymentCycle: normalizeOptionalString(assignment?.paymentCycle) || 'WEEKLY',
        projectId:
            normalizeOptionalString(engagement.projectId)
            || normalizeOptionalString(engagement.project?.id),
        projectName:
            normalizeOptionalString(engagement.projectName)
            || normalizeOptionalString(engagement.project?.name),
        ratePerHour: normalizeOptionalString(assignment?.ratePerHour),
        standardHoursPerDay,
        standardHoursPerWeek: normalizeOptionalNumber(assignment?.standardHoursPerWeek),
    }
}

export async function getWalletDetails(): Promise<WalletDetails> {
    const response = await xhrGetAsync<ApiResponse<WalletDetails>>(`${baseUrl}/wallet`)

    if (response.status === 'error') {
        throw new Error('Error fetching wallet details')
    }

    return response.data
}

export async function fetchAuditLogs(paymentId: string): Promise<WinningsAudit[]> {
    const response = await xhrGetAsync<ApiResponse<WinningsAudit[]>>(`${baseUrl}/admin/winnings/${paymentId}/audit`)

    if (response.status === 'error') {
        throw new Error('Error fetching audit logs')
    }

    return response.data

}

/**
 * Fetches the Trolley Logs: pairs of payment releases that contain the same payments.
 * The API only returns releases created from October 2025, when payouts moved to Trolley.
 *
 * @param days Only include pairs created in the last N days; omit for everything since October 2025.
 * @returns The release pairs, newest first.
 */
export async function fetchTrolleyLogs(days?: number): Promise<TrolleyLogReleasePair[]> {
    const query = days ? `?days=${days}` : ''
    const response = await xhrGetAsync<ApiResponse<TrolleyLogReleasePair[]>>(
        `${baseUrl}/admin/payment-releases/duplicates${query}`,
    )

    if (response.status === 'error') {
        throw new Error('Error fetching Trolley logs')
    }

    return response.data
}

export async function fetchActionLog(filters: ActionLogFilters): Promise<ActionLogEntry[]> {
    const params = new URLSearchParams({
        dateFrom: filters.dateFrom.toISOString(),
        dateTo: filters.dateTo.toISOString(),
    })

    if (filters.paymentSource) {
        params.set('paymentSource', filters.paymentSource)
    }

    if (filters.categories?.length) {
        params.set('categories', filters.categories.join(','))
    }

    if (filters.adminUserId) {
        params.set('adminUserId', filters.adminUserId)
    }

    const response = await xhrGetAsync<ApiResponse<ActionLogEntry[]>>(
        `${baseUrl}/admin/action-log?${params.toString()}`,
    )

    if (response.status === 'error') {
        throw new Error('Error fetching action log')
    }

    return response.data
}

/**
 * @returns user IDs of every admin with at least one Wallet Admin payment
 *   change, including admins who no longer hold a payment role.
 */
export async function fetchActionLogAdminIds(): Promise<string[]> {
    const response = await xhrGetAsync<ApiResponse<string[]>>(`${baseUrl}/admin/action-log/admins`)

    if (response.status === 'error') {
        throw new Error('Error fetching action log admins')
    }

    return response.data
}

interface RoleResponse {
    id: string | number
    roleName: string
}

interface RoleSubjectResponse {
    userId?: number | null
}

const ROLE_SUBJECTS_PER_PAGE = 200
const ROLE_SUBJECTS_MAX_PAGES = 20

async function fetchRoleSubjectIds(roleId: string | number): Promise<string[]> {
    const userIds: string[] = []

    for (let page = 1; page <= ROLE_SUBJECTS_MAX_PAGES; page++) {
        // pages are fetched one after the other until the last one
        // eslint-disable-next-line no-await-in-loop
        const response = await getPaginatedAsync<RoleSubjectResponse[]>(
            `${rolesApiBaseUrl}/${roleId}/subjects?page=${page}&perPage=${ROLE_SUBJECTS_PER_PAGE}`,
        )
        const subjects = Array.isArray(response.data) ? response.data : []

        subjects.forEach(subject => {
            if (subject.userId) {
                userIds.push(String(subject.userId))
            }
        })

        if (subjects.length < ROLE_SUBJECTS_PER_PAGE || page >= (response.totalPages || page)) {
            break
        }
    }

    return userIds
}

/**
 * @returns user IDs of the members holding a role that can change payments
 *   in Wallet Admin (WALLET_ADMIN_ACTION_ROLES).
 */
export async function fetchPaymentActionRoleMemberIds(): Promise<string[]> {
    const actionRoles = new Set(WALLET_ADMIN_ACTION_ROLES.map(role => role.toLowerCase()))
    const roles = await xhrGetAsync<RoleResponse[]>(rolesApiBaseUrl)
    const matchingRoles = (roles ?? []).filter(role => actionRoles.has(role.roleName?.toLowerCase()))
    const userIds = await Promise.all(matchingRoles.map(role => fetchRoleSubjectIds(role.id)))

    return [...new Set(userIds.flat())]
}

export async function fetchPayoutAuditLogs(paymentId: string): Promise<PayoutAudit[]> {
    // eslint-disable-next-line max-len
    const response = await xhrGetAsync<ApiResponse<PayoutAudit[]>>(`${baseUrl}/admin/winnings/${paymentId}/audit-payout`)

    if (response.status === 'error') {
        throw new Error('Error fetching audit logs')
    }

    if (response.data.length === 0) {
        throw new Error('No payout audit logs found')
    }

    return response.data

}

/**
 * Fetches wallet-admin payment details and repairs missing engagement metadata
 * with direct engagements API lookups when finance cannot enrich the response.
 *
 * @param winning payment row opened in wallet-admin.
 * @returns work-log details and, when recoverable, engagement details for the
 * payment modal.
 * @throws {Error} When the finance payment-details request returns an error.
 * @remarks Engagement payments can legitimately return only `workLog` when the
 * finance enrichment call fails. Wallet-admin retries those lookups with the
 * authenticated user so the modal still renders engagement details.
 */

async function enrichTaskDescription(
    winning: Winning,
    paymentDetails: WinningPaymentDetails,
): Promise<void> {
    if (!winning.externalId || !paymentDetails.taskDetails) {
        return
    }

    try {
        const challenge = await fetchChallenge(winning.externalId)
        if (challenge.description) {
            paymentDetails.taskDetails.taskDescription = challenge.description
        }
    } catch {
        // Fall through — keep whatever description the finance API returned
    }
}

/**
 * Normalizes finance-provided engagement details so the assignment duration is in weeks.
 *
 * @param details engagement details returned by tc-finance-api.
 * @returns details with `durationWeeks` resolved and the legacy `durationMonths` dropped.
 * @remarks tc-finance-api returned `durationMonths` before assignment durations moved to weeks.
 */
function normalizeFinanceEngagementDetails(
    details?: FinanceEngagementDetailsResponse,
): PaymentEngagementDetails | undefined {
    if (!details) {
        return undefined
    }

    const { durationMonths, ...rest }: FinanceEngagementDetailsResponse = details
    const durationWeeks = resolveAssignmentDurationWeeks(details.durationWeeks, durationMonths)

    return durationWeeks === undefined
        ? rest
        : { ...rest, durationWeeks }
}

export async function fetchWinningPaymentDetails(
    winning: Winning,
): Promise<WinningPaymentDetails> {
    const response = await xhrGetAsync<ApiResponse<FinanceWinningPaymentDetailsResponse>>(
        `${baseUrl}/admin/winnings/${winning.id}/payment-details`,
    )

    if (response.status === 'error') {
        throw new Error('Error fetching payment details')
    }

    const rawPaymentDetails = response.data || {}
    const paymentDetails: WinningPaymentDetails = rawPaymentDetails.engagementDetails
        ? {
            ...rawPaymentDetails,
            engagementDetails: normalizeFinanceEngagementDetails(rawPaymentDetails.engagementDetails),
        }
        : rawPaymentDetails

    if (winning.type.toLowerCase() !== 'engagement payment') {
        if (winning.type.toLowerCase() === 'task payment') {
            await enrichTaskDescription(winning, paymentDetails)
        }

        return paymentDetails
    }

    let engagementDetails: PaymentEngagementDetails | undefined = paymentDetails.engagementDetails

    if (engagementDetails?.ratePerHour) {
        return paymentDetails
    }

    const assignmentLookupId
        = normalizeOptionalString(winning.assignmentId)
        || normalizeOptionalString(winning.externalId)

    if (assignmentLookupId) {
        try {
            const assignmentContext = await xhrGetAsync<EngagementAssignmentContextResponse>(
                `${engagementsApiBaseUrl}/assignments/${assignmentLookupId}/context`,
            )

            engagementDetails = mergeEngagementDetails(
                engagementDetails,
                mapAssignmentContextToEngagementDetails(assignmentContext),
            )
        } catch {}
    }

    if (!engagementDetails?.ratePerHour) {
        const engagementId = normalizeOptionalString(winning.externalId)

        if (engagementId) {
            try {
                const engagement = await xhrGetAsync<EngagementResponse>(
                    `${engagementsApiBaseUrl}/${engagementId}`,
                )
                const fallbackEngagementDetails = buildEngagementDetailsFromEngagement(
                    engagement,
                    winning,
                )

                engagementDetails = mergeEngagementDetails(
                    engagementDetails,
                    fallbackEngagementDetails,
                )
            } catch {}
        }
    }

    return engagementDetails
        ? {
            ...paymentDetails,
            engagementDetails,
        }
        : paymentDetails
}

export async function editPayment(updates: {
    winningsId: string,
    paymentStatus?: 'ON_HOLD_ADMIN' | 'OWED' | 'CANCELLED',
    paymentAmount?: number,
    releaseDate?: string,
}): Promise<string> {
    const body = JSON.stringify(updates)
    const url = `${baseUrl}/admin/winnings`

    const response = await xhrPatchAsync<string, ApiResponse<string>>(url, body)

    if (response.status === 'error') {
        if (response.error && response.error.message) {
            throw new Error(response.error.message)
        }

        throw new Error('Error editing payment')
    }

    return response.data
}

export async function exportSearchResults(
    filters: Record<string, string[]>,
    type: WinningsType = WinningsType.PAYMENT,
): Promise<Blob> {
    const url = `${baseUrl}/admin/winnings/export`

    const filteredFilters: Record<string, string | string[]> = {}

    for (const key in filters) {
        if (['categories', 'winnerIds'].includes(key)) {
            filteredFilters[key] = filters[key]
        } else if (filters[key].length > 0 && key !== 'pageSize') {
            if (key === 'status' && filters[key].length > 1) {
                filteredFilters[key] = filters[key]
            } else if (key === 'status') {
                filteredFilters[key] = filters[key][0]
            } else {
                filteredFilters[key] = filters[key][0]
            }
        }
    }

    const payload: {
        winnerIds?: string[], [key: string]: string | number | string[] | undefined
    } = {
        ...filteredFilters,
        type,
    }

    if (filters.winnerIds && filters.winnerIds.length > 0) {
        payload.winnerIds = filters.winnerIds.map(id => id.toString())
    }

    const body = JSON.stringify(payload)

    try {
        return await postAsyncWithBlobHandling<string, Blob>(url, body, {
            responseType: 'blob',
        })
    } catch (err) {
        throw new Error('Failed to export search results')
    }
}

// eslint-disable-next-line max-len
export async function fetchWinnings(
    type: WinningsType,
    limit: number,
    offset: number,
    filters: Record<string, string[]>,
): Promise<{
    winnings: WinningDetail[],
    pagination: PaginationInfo
}> {
    const filteredFilters: Record<string, string | string[]> = {}

    for (const key in filters) {
        if (['categories', 'winnerIds'].includes(key)) {
            filteredFilters[key] = filters[key]
        } else if (filters[key].length > 0 && key !== 'pageSize') {
            if (key === 'status' && filters[key].length > 1) {
                filteredFilters[key] = filters[key]
            } else if (key === 'status') {
                filteredFilters[key] = filters[key][0]
            } else {
                filteredFilters[key] = filters[key][0]
            }
        }
    }

    const payload: {
        limit: number, offset: number, winnerIds?: string[], [key: string]: string | number | string[] | undefined
    } = {
        limit,
        offset,
        ...filteredFilters,
        type,
    }

    if (filters.winnerIds && filters.winnerIds.length > 0) {
        payload.winnerIds = filters.winnerIds.map(id => id.toString())
    }

    const body = JSON.stringify(payload)

    const url = `${baseUrl}/admin/winnings/search`
    const response = await xhrPostAsync<string, ApiResponse<{
        winnings: WinningDetail[],
        pagination: PaginationInfo
    }>>(url, body)

    if (response.status === 'error') {
        throw new Error('Error fetching winnings')
    }

    if (response.data.winnings === null || response.data.winnings === undefined) {
        response.data.winnings = []
    }

    return response.data
}

export async function getPayments(
    limit: number,
    offset: number,
    filters: Record<string, string[]>,
): Promise<{
    winnings: WinningDetail[],
    pagination: PaginationInfo
}> {
    return fetchWinnings(WinningsType.PAYMENT, limit, offset, filters)
}

export async function getPoints(
    limit: number,
    offset: number,
    filters: Record<string, string[]>,
): Promise<{
    winnings: WinningDetail[],
    pagination: PaginationInfo
}> {
    return fetchWinnings(WinningsType.POINTS, limit, offset, filters)
}

export async function setPaymentProvider(
    type: string,
): Promise<TransactionResponse> {
    const body = JSON.stringify({
        details: {},
        setDefault: true,
        type,
    })

    const url = `${baseUrl}/user/payment-method`
    const response = await xhrPostAsync<string, ApiResponse<TransactionResponse>>(url, body)

    if (response.status === 'error') {
        throw new Error('Error setting payment provider')
    }

    return response.data
}

export async function confirmPaymentProvider(provider: string, code: string, transactionId: string): Promise<string> {
    const body = JSON.stringify({
        code,
        provider,
        transactionId,
    })

    const url = `${baseUrl}/payment-provider/paypal/confirm`
    const response = await xhrPostAsync<string, ApiResponse<string>>(url, body)

    if (response.status === 'error') {
        throw new Error('Error confirming payment provider')
    }

    return response.data
}

export async function getPaymentProviderRegistrationLink(type: string): Promise<TransactionResponse> {
    const url = `${baseUrl}/user/payment-method/${type}/registration-link`
    const response = await xhrGetAsync<ApiResponse<TransactionResponse>>(url)

    if (response.status === 'error') {
        throw new Error('Error getting payment provider registration link')
    }

    return response.data
}

export async function removePaymentProvider(type: string): Promise<TransactionResponse> {
    const url = `${baseUrl}/user/payment-method/${type}`
    const response = await xhrDeleteAsync<ApiResponse<TransactionResponse>>(url)

    if (response.status === 'error') {
        throw new Error('Error getting payment provider registration link')
    }

    return response.data
}

async function resolveUserRefAsMemberHandle(userRef: string): Promise<string> {
    if (/^\d+$/.test(userRef)) {
        const handleMap = await getMemberHandle([userRef])

        return handleMap.get(parseInt(userRef, 10)) ?? userRef
    }

    return userRef
}

/**
 * Loads challenge creator and budget approver handles for wallet-admin challenge
 * payments from challenge-api.
 *
 * @param challengeId challenge id stored on the winning `externalId`.
 * @returns `creatorHandle` from `createdBy`, `budgetApproverHandle` and
 * `paymentApproverHandle` from `approvalApprovedBy`, each resolved to a member
 * handle when needed.
 * @remarks Challenge payments should not use finance `paymentCreatorHandle`
 * because finance can return a client id instead of the creator handle.
 */
export async function fetchChallengePaymentSummary(
    challengeId: string,
): Promise<ChallengePaymentSummary> {
    const normalizedChallengeId = normalizeOptionalString(challengeId)

    if (!normalizedChallengeId) {
        return {}
    }

    try {
        const challenge = await xhrGetAsync<ChallengePaymentSummaryResponse>(
            `${challengeApiBaseUrl}/${normalizedChallengeId}`,
            challengeApiXhr,
        )
        const createdBy = normalizeOptionalString(challenge.createdBy)
        const approvalApprovedBy = normalizeOptionalString(challenge.approvalApprovedBy)

        const [creatorHandle, approvalApproverHandle] = await Promise.all([
            createdBy ? resolveUserRefAsMemberHandle(createdBy) : Promise.resolve(undefined),
            approvalApprovedBy
                ? resolveUserRefAsMemberHandle(approvalApprovedBy)
                : Promise.resolve(undefined),
        ])

        return {
            budgetApproverHandle: approvalApproverHandle,
            creatorHandle,
            paymentApproverHandle: approvalApproverHandle,
        }
    } catch {
        return {}
    }
}

export async function getMemberHandle(userIds: string[]): Promise<Map<number, string>> {
    const BATCH_SIZE = 50

    const handleMap = new Map<number, string>()

    for (let i = 0; i < userIds.length; i += BATCH_SIZE) {
        const batch = userIds.slice(i, i + BATCH_SIZE)

        const url = `${memberApiBaseUrl}?userIds=[${batch.join(',')}]&fields=handle,userId`
        // eslint-disable-next-line no-await-in-loop
        const response = await xhrGetAsync<{ handle: string, userId: number }[]>(url)

        response.forEach(member => {
            handleMap.set(member.userId, member.handle)
        })
    }

    return handleMap
}

/**
 * Looks up handle, email and name for the given members. Email and the full
 * last name are only returned to Admins.
 *
 * @param userIds User IDs to look up. IDs that are not numeric (e.g. M2M
 *                client IDs) are skipped, as the members API rejects them.
 * @returns A map of user ID to member contact details. Members that are not
 *          found are left out.
 */
export async function getMemberContacts(userIds: string[]): Promise<Map<string, MemberContact>> {
    const BATCH_SIZE = 50
    const uniqueUserIds = [...new Set(userIds.map(userId => userId?.trim())
        .filter(userId => /^\d+$/.test(userId ?? '')))]

    const batches: string[][] = []
    for (let i = 0; i < uniqueUserIds.length; i += BATCH_SIZE) {
        batches.push(uniqueUserIds.slice(i, i + BATCH_SIZE))
    }

    const responses = await Promise.all(batches.map(batch => xhrGetAsync<MemberContact[]>(
        `${memberApiBaseUrl}?${batch.map(userId => `userIds[]=${encodeURIComponent(userId)}`)
            .join('&')}`
        + `&fields=userId,handle,email,firstName,lastName&perPage=${batch.length}`,
    )))

    return new Map(responses.flat()
        .map(member => [String(member.userId), member]))
}
