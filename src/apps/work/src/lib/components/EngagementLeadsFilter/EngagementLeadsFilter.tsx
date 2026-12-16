import {
    ChangeEvent,
    FC,
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react'

import { Button, InputMultiselect, InputMultiselectOption } from '~/libs/ui'

import { LEAD_SMU_OPTIONS } from '../../constants'
import {
    EngagementLeadStatusGroup,
    EngagementLeadType,
} from '../../models/EngagementLead.model'

import styles from './EngagementLeadsFilter.module.scss'

/** How long typing in a search field pauses before the list follows it. */
export const LEAD_FILTER_DEBOUNCE_MS = 300

/** The applied value of a search field: what was typed, without surrounding spaces. */
function toSearchFilter(value: string): string | undefined {
    return value.trim() || undefined
}

/**
 * The field's text after the applied filter changed. Text that already means the same filter is kept
 * as typed, so a space typed between two words is not trimmed away while the list catches up.
 */
function syncSearchInput(current: string, applied: string | undefined): string {
    return toSearchFilter(current) === applied ? current : applied || ''
}

export interface EngagementLeadsListFilters {
    accountName?: string
    roleTitle?: string
    smu?: string
    sortBy?: 'createdAt'
    sortOrder?: 'asc' | 'desc'
    /** Empty or unset shows leads in every status. */
    statusGroups?: string[]
}

interface EngagementLeadsFilterProps {
    filters: EngagementLeadsListFilters
    leadType: EngagementLeadType
    onFiltersChange: (patch: Partial<EngagementLeadsListFilters>) => void
}

// The Leads page opens on the leads that still need work: new ones, the ones in Sourcing or
// Screening, and the partially fulfilled ones that still have resources to place.
export const DEFAULT_STATUS_GROUPS: string[] = [
    EngagementLeadStatusGroup.NEW,
    EngagementLeadStatusGroup.SOURCING,
    EngagementLeadStatusGroup.SCREENING,
    EngagementLeadStatusGroup.PARTIALLY_FULFILLED,
]

export const DEFAULT_FILTERS: EngagementLeadsListFilters = {
    sortBy: 'createdAt',
    sortOrder: 'desc',
    statusGroups: DEFAULT_STATUS_GROUPS,
}

export const LEAD_STATUS_GROUP_OPTIONS: InputMultiselectOption[] = [
    { label: 'New', value: EngagementLeadStatusGroup.NEW },
    { label: 'Sourcing', value: EngagementLeadStatusGroup.SOURCING },
    { label: 'Screening', value: EngagementLeadStatusGroup.SCREENING },
    { label: 'Fulfilled', value: EngagementLeadStatusGroup.FULFILLED },
    { label: 'Partially Fulfilled', value: EngagementLeadStatusGroup.PARTIALLY_FULFILLED },
    { label: 'On Hold Sourcing', value: EngagementLeadStatusGroup.ON_HOLD_SOURCING },
    { label: 'On Hold Screening', value: EngagementLeadStatusGroup.ON_HOLD_SCREENING },
    { label: 'Lost Sourcing', value: EngagementLeadStatusGroup.LOST_SOURCING },
    { label: 'Lost Screening', value: EngagementLeadStatusGroup.LOST_SCREENING },
]

/**
 * Normalizes the selected status groups for the applied filters.
 * @param statusGroups Selected status group values.
 * @returns undefined when nothing or everything is selected, as both mean every status.
 */
function normalizeStatusGroups(statusGroups: string[]): string[] | undefined {
    if (!statusGroups.length || statusGroups.length === LEAD_STATUS_GROUP_OPTIONS.length) {
        return undefined
    }

    return statusGroups
}

export const EngagementLeadsFilter: FC<EngagementLeadsFilterProps> = (
    props: EngagementLeadsFilterProps,
) => {
    const filters = props.filters
    const onFiltersChange = props.onFiltersChange
    // Wipro Direct leads have no role title, so filtering on it would only ever hide them.
    const showRoleTitle = props.leadType === EngagementLeadType.WIPRO_CONSUMPTION

    const [accountNameInput, setAccountNameInput] = useState<string>(filters.accountName || '')
    const [smu, setSmu] = useState<string>(filters.smu || '')
    const [roleTitleInput, setRoleTitleInput] = useState<string>(filters.roleTitle || '')
    const [statusGroups, setStatusGroups] = useState<string[]>(filters.statusGroups || [])

    useEffect(() => {
        setAccountNameInput(current => syncSearchInput(current, filters.accountName))
    }, [filters.accountName])

    useEffect(() => {
        setSmu(filters.smu || '')
    }, [filters.smu])

    useEffect(() => {
        setRoleTitleInput(current => syncSearchInput(current, filters.roleTitle))
    }, [filters.roleTitle])

    // Account and role title searches apply as the user types, once typing pauses; the SMU applies as
    // soon as it is picked. Only the statuses wait for Apply Filters.
    useEffect(() => {
        const timeout = setTimeout(() => {
            onFiltersChange({
                accountName: toSearchFilter(accountNameInput),
                roleTitle: showRoleTitle ? toSearchFilter(roleTitleInput) : undefined,
            })
        }, LEAD_FILTER_DEBOUNCE_MS)

        return () => clearTimeout(timeout)
    }, [accountNameInput, onFiltersChange, roleTitleInput, showRoleTitle])

    useEffect(() => {
        setStatusGroups(filters.statusGroups || [])
    }, [filters.statusGroups])

    const selectedStatusOptions = useMemo<InputMultiselectOption[]>(
        () => LEAD_STATUS_GROUP_OPTIONS.filter(option => statusGroups.includes(option.value)),
        [statusGroups],
    )

    const handleApplyFilters = useCallback((): void => {
        onFiltersChange({
            accountName: accountNameInput.trim() || undefined,
            roleTitle: showRoleTitle ? roleTitleInput.trim() || undefined : undefined,
            smu: smu || undefined,
            statusGroups: normalizeStatusGroups(statusGroups),
        })
    }, [
        accountNameInput,
        onFiltersChange,
        roleTitleInput,
        showRoleTitle,
        smu,
        statusGroups,
    ])

    const handleClearFilters = useCallback((): void => {
        setAccountNameInput(DEFAULT_FILTERS.accountName || '')
        setRoleTitleInput(DEFAULT_FILTERS.roleTitle || '')
        setSmu(DEFAULT_FILTERS.smu || '')
        setStatusGroups(DEFAULT_FILTERS.statusGroups || [])
        onFiltersChange({
            accountName: DEFAULT_FILTERS.accountName || undefined,
            roleTitle: DEFAULT_FILTERS.roleTitle || undefined,
            smu: DEFAULT_FILTERS.smu || undefined,
            statusGroups: DEFAULT_FILTERS.statusGroups,
        })
    }, [onFiltersChange])

    const handleAccountNameChange = useCallback((event: ChangeEvent<HTMLInputElement>): void => {
        setAccountNameInput(event.target.value)
    }, [])

    const handleSmuChange = useCallback((event: ChangeEvent<HTMLSelectElement>): void => {
        setSmu(event.target.value)
        onFiltersChange({ smu: event.target.value || undefined })
    }, [onFiltersChange])

    const handleRoleTitleChange = useCallback((event: ChangeEvent<HTMLInputElement>): void => {
        setRoleTitleInput(event.target.value)
    }, [])

    const handleStatusGroupsChange = useCallback((event: ChangeEvent<HTMLInputElement>): void => {
        const options = (event.target.value || []) as unknown as InputMultiselectOption[]
        setStatusGroups(options.map(option => option.value)
            .filter(Boolean))
    }, [])

    const fetchStatusOptions = useCallback(async (query: string): Promise<InputMultiselectOption[]> => {
        const normalizedQuery = query.trim()
            .toLowerCase()

        return LEAD_STATUS_GROUP_OPTIONS.filter(option => String(option.label)
            .toLowerCase()
            .includes(normalizedQuery))
    }, [])

    return (
        <div className={styles.container}>
            <label className={styles.field}>
                <span className={styles.label}>Account / Customer</span>
                <input
                    className={styles.input}
                    placeholder='Search account name'
                    value={accountNameInput}
                    onChange={handleAccountNameChange}
                />
            </label>

            <label className={styles.field}>
                <span className={styles.label}>SMU</span>
                <select
                    className={styles.select}
                    value={smu}
                    onChange={handleSmuChange}
                >
                    <option value=''>All SMUs</option>
                    {LEAD_SMU_OPTIONS.map(option => (
                        <option key={option} value={option}>{option}</option>
                    ))}
                </select>
            </label>

            {showRoleTitle && (
                <label className={styles.field}>
                    <span className={styles.label}>Role Title</span>
                    <input
                        className={styles.input}
                        placeholder='Search role title'
                        value={roleTitleInput}
                        onChange={handleRoleTitleChange}
                    />
                </label>
            )}

            <div className={styles.field}>
                <span className={styles.label}>Status</span>
                <InputMultiselect
                    className={styles.statusMultiselect}
                    label='Lead Status'
                    name='engagement-leads-status'
                    openMenuOnClick
                    options={LEAD_STATUS_GROUP_OPTIONS}
                    onFetchOptions={fetchStatusOptions}
                    onChange={handleStatusGroupsChange}
                    placeholder='All statuses'
                    value={selectedStatusOptions}
                />
            </div>

            <div className={styles.actions}>
                <Button label='Apply Filters' onClick={handleApplyFilters} primary size='md' />
                <Button label='Clear Filters' onClick={handleClearFilters} secondary size='md' />
            </div>
        </div>
    )
}

export default EngagementLeadsFilter
