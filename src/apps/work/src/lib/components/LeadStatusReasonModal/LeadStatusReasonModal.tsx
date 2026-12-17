import {
    ChangeEvent,
    FC,
    useCallback,
    useState,
} from 'react'

import { EngagementLeadStatusInitiator } from '../../models/EngagementLead.model'
import { ConfirmationModal } from '../ConfirmationModal'

import styles from './LeadStatusReasonModal.module.scss'

const REASON_MAX_LENGTH = 2000

export type LeadStatusReasonKind = 'LOST' | 'ON_HOLD'

interface LeadStatusReasonCopy {
    confirmText: string
    message: (leadId: string) => string
    placeholder: string
    reasonLabel: string
    title: string
}

const COPY: Record<LeadStatusReasonKind, LeadStatusReasonCopy> = {
    LOST: {
        confirmText: 'Mark Lost',
        message: leadId => `Select who initiated it and enter the reason lead ${leadId} was lost.`,
        placeholder: 'Reason the lead was lost (required)',
        reasonLabel: 'Reason',
        title: 'Mark Lead as Lost',
    },
    ON_HOLD: {
        confirmText: 'Mark On Hold',
        message: leadId => `Select who initiated it and enter the reason lead ${leadId} is on hold.`,
        placeholder: 'Reason the lead is on hold (required)',
        reasonLabel: 'On Hold Reason',
        title: 'Mark Lead as On Hold',
    },
}

export const LEAD_STATUS_INITIATOR_OPTIONS: Array<{ label: string, value: EngagementLeadStatusInitiator }> = [
    { label: 'Topcoder', value: EngagementLeadStatusInitiator.TOPCODER },
    { label: 'Account', value: EngagementLeadStatusInitiator.ACCOUNT },
]

export interface LeadStatusReasonModalProps {
    /** Whether the lead is being lost or put on hold. */
    kind: LeadStatusReasonKind
    leadId: string
    /** Disables the modal while the status is being saved. */
    saving?: boolean
    onCancel: () => void
    onConfirm: (reason: string, initiatedBy: EngagementLeadStatusInitiator) => void
}

/**
 * Asks who initiated it and why before a lead is marked Lost or On Hold. The confirm button stays
 * disabled until both are given.
 */
export const LeadStatusReasonModal: FC<LeadStatusReasonModalProps> = (
    props: LeadStatusReasonModalProps,
) => {
    const onConfirm = props.onConfirm
    const copy = COPY[props.kind]
    const [reason, setReason] = useState<string>('')
    const [initiatedBy, setInitiatedBy] = useState<EngagementLeadStatusInitiator | ''>('')
    const trimmedReason = reason.trim()

    const handleReasonChange = useCallback((event: ChangeEvent<HTMLTextAreaElement>): void => {
        setReason(event.target.value)
    }, [])

    const handleInitiatedByChange = useCallback((event: ChangeEvent<HTMLSelectElement>): void => {
        setInitiatedBy(event.target.value as EngagementLeadStatusInitiator | '')
    }, [])

    const handleConfirm = useCallback((): void => {
        if (trimmedReason && initiatedBy) {
            onConfirm(trimmedReason, initiatedBy)
        }
    }, [initiatedBy, onConfirm, trimmedReason])

    return (
        <ConfirmationModal
            confirmButtonDanger={props.kind === 'LOST'}
            confirmDisabled={props.saving || !trimmedReason || !initiatedBy}
            confirmText={copy.confirmText}
            message={copy.message(props.leadId)}
            onCancel={props.onCancel}
            onConfirm={handleConfirm}
            title={copy.title}
        >
            <label className={styles.field} htmlFor='lead-status-initiated-by'>
                <span>Initiated by</span>
                <select
                    className={styles.select}
                    disabled={props.saving}
                    id='lead-status-initiated-by'
                    value={initiatedBy}
                    onChange={handleInitiatedByChange}
                >
                    <option value=''>Select (required)</option>
                    {LEAD_STATUS_INITIATOR_OPTIONS.map(option => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                </select>
            </label>
            <label className={styles.field} htmlFor='lead-status-reason'>
                <span>{copy.reasonLabel}</span>
                <textarea
                    className={styles.textarea}
                    disabled={props.saving}
                    id='lead-status-reason'
                    maxLength={REASON_MAX_LENGTH}
                    placeholder={copy.placeholder}
                    value={reason}
                    onChange={handleReasonChange}
                />
            </label>
        </ConfirmationModal>
    )
}

export default LeadStatusReasonModal
