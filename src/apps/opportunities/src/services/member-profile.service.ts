import { EnvironmentConfig } from '~/config'
import { xhrGetAsync } from '~/libs/core'

import { MemberProfileSummary } from '../models'

const MEMBER_FIELDS = 'userId,handle,photoURL,maxRating,competitionCountryCode,homeCountryCode'
// Members API caps `perPage` at 100, so one request can resolve up to 100 ids.
const MEMBER_BATCH_SIZE = 100
const MEMBER_REQUEST_BATCH_SIZE = 4
// Profiles (and confirmed misses) are reused across pages, tabs, and SWR key changes
// so the rate-limited Members API only sees ids this browser has not resolved recently.
const MEMBER_CACHE_TTL_MS = 5 * 60 * 1000
// Failed batches (for example HTTP 429) are not retried on every re-render.
const MEMBER_FAILURE_TTL_MS = 30 * 1000

interface CachedMemberProfile {
    expiresAt: number
    profile?: MemberProfileSummary
}

const memberProfileCache = new Map<string, CachedMemberProfile>()
const pendingMemberProfiles = new Map<string, Promise<MemberProfileSummary | undefined>>()

interface UnknownRecord {
    [key: string]: unknown
}

/**
 * Converts an arbitrary member field to a trimmed string.
 *
 * @param value unknown Members API field.
 * @returns non-empty text, or undefined.
 * @throws Does not throw.
 */
function optionalString(value: unknown): string | undefined {
    if (value === undefined || value === null) return undefined
    const normalized = String(value)
        .trim()
    return normalized || undefined
}

/**
 * Converts numeric member fields, including nested max-rating payloads.
 *
 * @param value scalar rating or object containing a rating field.
 * @returns finite rating, or undefined.
 * @throws Does not throw.
 */
function optionalNumber(value: unknown): number | undefined {
    const normalized = typeof value === 'object' && value
        ? (value as UnknownRecord).rating
        : value
    const number = Number(normalized)
    return Number.isFinite(number) ? number : undefined
}

/**
 * Allows only absolute HTTP(S) member photos before passing them to an image.
 *
 * @param value candidate Members API photo URL.
 * @returns normalized safe URL, or undefined.
 * @throws Does not throw.
 */
function safePhotoUrl(value: unknown): string | undefined {
    const candidate = optionalString(value)
    if (!candidate) return undefined
    try {
        const url = new URL(candidate)
        return ['http:', 'https:'].includes(url.protocol) ? url.toString() : undefined
    } catch (error) {
        return undefined
    }
}

/**
 * Normalizes one unknown Members API row into the shared summary contract.
 *
 * @param value raw member row.
 * @returns valid member summary, or undefined when identity fields are absent.
 * @throws Does not throw.
 */
function normalizeMember(value: unknown): MemberProfileSummary | undefined {
    if (typeof value !== 'object' || !value) return undefined
    const row = value as UnknownRecord
    const userId = optionalString(row.userId)
    const handle = optionalString(row.handle)
    if (!userId || !handle) return undefined
    return {
        countryCode: optionalString(row.competitionCountryCode) ?? optionalString(row.homeCountryCode),
        handle,
        maxRating: optionalNumber(row.maxRating ?? row.rating),
        photoURL: safePhotoUrl(row.photoURL),
        userId,
    }
}

/**
 * Accepts the bare and envelope response variants deployed by Members API.
 *
 * @param value unknown Members API payload.
 * @returns normalized valid member summaries.
 * @throws Does not throw.
 */
function extractMembers(value: unknown): MemberProfileSummary[] {
    if (Array.isArray(value)) {
        return value.map(normalizeMember)
            .filter((member): member is MemberProfileSummary => !!member)
    }

    if (typeof value !== 'object' || !value) return []
    const response = value as UnknownRecord
    const candidates = [response.data, response.result, (response.result as UnknownRecord | undefined)?.content]
    const list = candidates.find(Array.isArray)

    return Array.isArray(list)
        ? list.map(normalizeMember)
            .filter((member): member is MemberProfileSummary => !!member)
        : []
}

/**
 * Builds a public Members API query for one bounded batch of user IDs.
 *
 * @param userIds unique member identifiers in the current batch.
 * @returns absolute field-projection URL.
 * @throws Does not throw.
 */
function memberBatchUrl(userIds: string[]): string {
    const url = new URL(`${EnvironmentConfig.API.V6}/members`)
    url.searchParams.set('fields', MEMBER_FIELDS)
    url.searchParams.set('page', '1')
    url.searchParams.set('perPage', String(userIds.length))
    userIds.forEach(userId => url.searchParams.append('userIds[]', userId))
    return url.toString()
}

/**
 * Clears the shared member-profile cache. Intended for tests and sign-out flows.
 *
 * @returns nothing.
 * @throws Does not throw.
 */
export function clearMemberProfileCache(): void {
    memberProfileCache.clear()
    pendingMemberProfiles.clear()
}

/**
 * Records one batch outcome for every requested id, including ids the API omitted.
 *
 * @param userIds ids requested in the batch.
 * @param members normalized members returned for the batch, or undefined on failure.
 * @returns nothing.
 * @throws Does not throw.
 */
function cacheMemberBatch(userIds: string[], members?: MemberProfileSummary[]): void {
    const expiresAt = Date.now() + (members ? MEMBER_CACHE_TTL_MS : MEMBER_FAILURE_TTL_MS)
    const byId = new Map((members ?? []).map(member => [member.userId, member]))
    userIds.forEach(userId => memberProfileCache.set(userId, { expiresAt, profile: byId.get(userId) }))
}

/**
 * Requests uncached ids in bounded batches with bounded concurrency.
 *
 * @param userIds de-duplicated ids that are neither cached nor in flight.
 * @returns nothing; outcomes are written to the shared cache.
 * @throws Does not throw; failed batches are cached briefly as misses.
 */
async function fetchMemberBatches(userIds: string[]): Promise<void> {
    const batches = Array.from(
        { length: Math.ceil(userIds.length / MEMBER_BATCH_SIZE) },
        (_, index) => userIds.slice(index * MEMBER_BATCH_SIZE, (index + 1) * MEMBER_BATCH_SIZE),
    )
    for (let offset = 0; offset < batches.length; offset += MEMBER_REQUEST_BATCH_SIZE) {
        const requestBatch = batches.slice(offset, offset + MEMBER_REQUEST_BATCH_SIZE)
        // eslint-disable-next-line no-await-in-loop
        await Promise.all(requestBatch.map(async batch => {
            try {
                cacheMemberBatch(batch, extractMembers(await xhrGetAsync<unknown>(memberBatchUrl(batch))))
            } catch (error) {
                cacheMemberBatch(batch)
            }
        }))
    }
}

/**
 * Loads public avatar and rating projections for a de-duplicated member-id set.
 * Ids resolved recently (or already in flight from another caller) are served
 * from a shared in-memory cache; only the remaining ids are requested, in
 * batches of up to 100 per Members API call. Failed batches resolve to missing
 * profiles so consuming surfaces can retain their initials fallback without
 * failing their primary domain request.
 *
 * @param userIds Forums, Resources, or Winners API member identifiers.
 * @returns valid member summaries in first-requested id order.
 * @throws Does not throw; individual Members API failures become missing profiles.
 */
export async function getMemberProfilesByUserIds(userIds: string[]): Promise<MemberProfileSummary[]> {
    const uniqueIds = Array.from(new Set(
        userIds.map(optionalString)
            .filter((userId): userId is string => !!userId),
    ))
    if (!uniqueIds.length) return []

    const now = Date.now()
    const missingIds = uniqueIds.filter(userId => (
        !pendingMemberProfiles.has(userId)
        && !((memberProfileCache.get(userId)?.expiresAt ?? 0) > now)
    ))
    if (missingIds.length) {
        const request = fetchMemberBatches(missingIds)
        missingIds.forEach(userId => {
            const pending = request
                .then(() => memberProfileCache.get(userId)?.profile)
                .finally(() => {
                    if (pendingMemberProfiles.get(userId) === pending) pendingMemberProfiles.delete(userId)
                })
            pendingMemberProfiles.set(userId, pending)
        })
    }

    const profiles = await Promise.all(uniqueIds.map(userId => (
        pendingMemberProfiles.get(userId) ?? Promise.resolve(memberProfileCache.get(userId)?.profile)
    )))
    return profiles.filter((member): member is MemberProfileSummary => !!member)
}

/**
 * Looks up a mentioned handle's public profile and rating for forum rendering.
 * @param handle authored Topcoder handle.
 * @returns normalized public member, or undefined if unavailable.
 * @throws Does not throw; failed lookups retain the profile-link fallback.
 */
export async function getMemberProfileByHandle(handle: string): Promise<MemberProfileSummary | undefined> {
    try {
        const response = await xhrGetAsync<unknown>(
            `${EnvironmentConfig.API.V6}/members/${encodeURIComponent(handle)}?fields=${MEMBER_FIELDS}`,
        )
        return normalizeMember(response)
    } catch (error) {
        return undefined
    }
}

/**
 * Searches public handles using the member-accessible autocomplete endpoint.
 * @param term handle prefix typed after @ in a forum editor.
 * @returns up to ten matching member identities.
 * @throws Propagates network/API errors for the editor's retry hint.
 */
export async function searchForumMentionMembers(term: string): Promise<MemberProfileSummary[]> {
    if (!term.trim()) return []
    const query = new URLSearchParams({ fields: 'userId,handle', page: '1', perPage: '10', term: term.trim() })
    return extractMembers(await xhrGetAsync<unknown>(`${EnvironmentConfig.API.V6}/members/autocomplete?${query}`))
}
