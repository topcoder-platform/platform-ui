import {
    EngagementLeadStatus,
    EngagementLeadStatusUpdate,
    EngagementLeadType,
} from '../models/EngagementLead.model'

import {
    canCreateEngagementFromLead,
    getEngagementLeadsTabPath,
    getLeadDisplayStatus,
    getLeadStatusUpdateValue,
    getLeadTypeFromQueryValue,
    getLeadTypeQueryValue,
} from './engagement-leads.utils'

describe('getLeadDisplayStatus', () => {
    it.each([
        [EngagementLeadStatus.SUBMITTED, 'New'],
        [EngagementLeadStatus.SOURCING, 'Sourcing'],
        [EngagementLeadStatus.QUALIFIED, 'Sourcing'],
        [EngagementLeadStatus.CONVERTED, 'Sourcing'],
        [EngagementLeadStatus.SCREENING, 'Screening'],
        [EngagementLeadStatus.FULFILLED, 'Fulfilled'],
        [EngagementLeadStatus.PARTIALLY_FULFILLED, 'Partially Fulfilled'],
        [EngagementLeadStatus.ON_HOLD_SOURCING, 'On Hold Sourcing'],
        [EngagementLeadStatus.ON_HOLD_SCREENING, 'On Hold Screening'],
        [EngagementLeadStatus.LOST_SOURCING, 'Lost Sourcing'],
        [EngagementLeadStatus.LOST_SCREENING, 'Lost Screening'],
    ])('shows %s leads as %s', (status, displayStatus) => {
        expect(getLeadDisplayStatus(status))
            .toBe(displayStatus)
    })
})

describe('getLeadStatusUpdateValue', () => {
    it.each([
        [EngagementLeadStatus.SUBMITTED, EngagementLeadStatusUpdate.NEW],
        [EngagementLeadStatus.SOURCING, EngagementLeadStatusUpdate.SOURCING],
        [EngagementLeadStatus.CONVERTED, EngagementLeadStatusUpdate.SOURCING],
        [EngagementLeadStatus.SCREENING, EngagementLeadStatusUpdate.SCREENING],
        [EngagementLeadStatus.FULFILLED, EngagementLeadStatusUpdate.FULFILLED],
        [EngagementLeadStatus.PARTIALLY_FULFILLED, EngagementLeadStatusUpdate.PARTIALLY_FULFILLED],
        [EngagementLeadStatus.ON_HOLD_SOURCING, EngagementLeadStatusUpdate.ON_HOLD],
        [EngagementLeadStatus.ON_HOLD_SCREENING, EngagementLeadStatusUpdate.ON_HOLD],
        [EngagementLeadStatus.LOST_SOURCING, EngagementLeadStatusUpdate.LOST],
        [EngagementLeadStatus.LOST_SCREENING, EngagementLeadStatusUpdate.LOST],
    ])('shows a %s lead as %s in the Status dropdown', (status, value) => {
        expect(getLeadStatusUpdateValue(status))
            .toBe(value)
    })
})

describe('canCreateEngagementFromLead', () => {
    it.each([
        [EngagementLeadStatus.SUBMITTED, true],
        [EngagementLeadStatus.SOURCING, true],
        [EngagementLeadStatus.SCREENING, true],
        [EngagementLeadStatus.FULFILLED, false],
        [EngagementLeadStatus.ON_HOLD_SCREENING, false],
        [EngagementLeadStatus.LOST_SOURCING, false],
    ])('allows it for a %s lead: %s', (status, expected) => {
        expect(canCreateEngagementFromLead({ status }))
            .toBe(expected)
    })

    it('does not allow a second engagement from the same lead', () => {
        expect(canCreateEngagementFromLead({
            convertedEngagementId: 'eng-1',
            status: EngagementLeadStatus.SOURCING,
        }))
            .toBe(false)
    })
})

describe('lead type query value', () => {
    it('round-trips both lead types', () => {
        expect(getLeadTypeFromQueryValue(getLeadTypeQueryValue(EngagementLeadType.WIPRO_DIRECT)))
            .toBe(EngagementLeadType.WIPRO_DIRECT)
        expect(getLeadTypeFromQueryValue(getLeadTypeQueryValue(EngagementLeadType.WIPRO_CONSUMPTION)))
            .toBe(EngagementLeadType.WIPRO_CONSUMPTION)
    })

    it('falls back to the Wipro Consumption tab', () => {
        expect(getLeadTypeFromQueryValue(undefined))
            .toBe(EngagementLeadType.WIPRO_CONSUMPTION)
        expect(getLeadTypeFromQueryValue('unknown'))
            .toBe(EngagementLeadType.WIPRO_CONSUMPTION)
    })
})

describe('getEngagementLeadsTabPath', () => {
    it('opens the Leads tab of the Engagements page on the lead type tab', () => {
        expect(getEngagementLeadsTabPath(EngagementLeadType.WIPRO_DIRECT))
            .toBe('/engagements?tab=leads&leadType=wipro-direct')
        expect(getEngagementLeadsTabPath(undefined))
            .toBe('/engagements?tab=leads&leadType=wipro-consumption')
    })
})
