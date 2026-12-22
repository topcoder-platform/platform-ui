import React, { FocusEvent, lazy, LazyExoticComponent, Suspense, SVGProps } from 'react'
import cn from 'classnames'

import { textFormatMoneyLocaleString } from '~/libs/shared/lib/utils'
import { useCheckIsMobile } from '~/libs/shared/lib/hooks'

import {
    Button,
    IconCheck,
    IconOutline,
    IconSolid,
    Tooltip,
} from '../../..'
import { FormCard, FormInputModel } from '../../form-input.model'

import styles from './FormCardSet.module.scss'

interface FormCardSetProps extends FormInputModel {
    readonly onChange: (event: FocusEvent<HTMLInputElement>) => void
}

type HeroIcon = React.FC<SVGProps<SVGSVGElement>>

const EmptyIcon: HeroIcon = () => <></>
const cardRowIcons: Map<string, LazyExoticComponent<HeroIcon>> = new Map()

/**
 * Card rows name their outline icon at runtime (eg. `check-circle`).
 * Indexing the `IconOutline` namespace with a runtime key would mark every
 * heroicon as used and keep all of them in the main bundle, so the named icon
 * is loaded on demand from a single lazily loaded chunk of outline icons.
 */
function getCardRowIcon(baseName: string): LazyExoticComponent<HeroIcon> {
    let icon: LazyExoticComponent<HeroIcon> | undefined = cardRowIcons.get(baseName)
    if (!icon) {
        icon = lazy(() => import(
            /* webpackChunkName: "heroicons-outline", webpackMode: "lazy-once" */
            `@heroicons/react/outline/esm/${baseName}Icon.js`
        )
            .then((module: { default?: HeroIcon }) => ({ default: module.default ?? EmptyIcon }))
            .catch(() => ({ default: EmptyIcon })))
        cardRowIcons.set(baseName, icon)
    }

    return icon
}

const FormCardSet: React.FC<FormCardSetProps> = (props: FormCardSetProps) => {

    const isMobile: boolean = useCheckIsMobile()

    const iconFromName: (icon: string) => JSX.Element = (icon: string) => {
        if (!icon) {
            return <></>
        }

        const iconBaseName: string = icon.split('-')
            .map((chunk: string) => chunk.charAt(0)
                .toUpperCase() + chunk.slice(1))
            .join('')
        const IconComponent: LazyExoticComponent<HeroIcon> = getCardRowIcon(iconBaseName)
        return (
            <Suspense fallback={<></>}>
                <IconComponent className={styles['card-row-icon']} />
            </Suspense>
        )
    }

    const getButton: (card: FormCard, selected: boolean) => JSX.Element = (card, selected) => (
        <Button
            {...{ [selected ? 'primary' : 'secondary']: true }}
            onClick={props.onChange as any}
            label={selected ? 'Selected' : 'Choose package'}
            type={selected ? 'button' : 'submit'}
            size='md'
            icon={selected ? IconCheck : undefined}
            value={card.id}
            name={props.name}
            className={selected ? 'flex-row' : ''}
        />
    )

    return (
        <div className={styles['form-card-set']}>
            {
                props.cards?.map((card, index: number) => {
                    const formattedPrice: string | undefined = textFormatMoneyLocaleString(card.price)
                    const selected: boolean = props.value === card.id

                    return (
                        <div
                            key={`card-${card.id}`}
                            className={cn(
                                styles.card,
                                selected && styles.selected,
                                isMobile && card.mostPopular && styles['mobile-popular'],
                                {
                                    [styles.feature]: index === 0,
                                    [styles.mobile]: isMobile,
                                },
                            )}
                        >
                            {card.mostPopular && <div className={styles['popular-card']}>MOST POPULAR</div>}
                            <div
                                className={cn(
                                    styles['card-header'],
                                    isMobile && styles.mobile,
                                    { [styles.feature]: index === 0 },
                                )}
                            >
                                <div className='body-large-bold'>{card.title}</div>
                                <h3>{formattedPrice}</h3>
                                {getButton(card, selected)}
                            </div>
                            {card.sections.map(section => (
                                <div
                                    key={`section-${section.rows?.[0]?.label}`}
                                    className={cn(
                                        styles['card-section'],
                                        {
                                            [styles.mobile]: isMobile,
                                            [styles.feature]: index === 0,
                                        },
                                    )}
                                >
                                    {section.rows.map(row => (
                                        <div className={styles.row} key={`row-${row.label}`}>
                                            <div className={styles['row-divider']} />
                                            <div
                                                key={`row-${row.label}`}
                                                className={styles['card-row']}
                                            >
                                                {((isMobile) || (index === 0)) && (
                                                    <span className={cn(
                                                        styles['card-row-col'],
                                                        styles.mobile,
                                                        styles['feature-name'],
                                                    )}
                                                    >
                                                        {row.icon && iconFromName(row.icon)}
                                                        {row.label
                                                            ? (
                                                                <span className={cn('overline', styles.label)}>
                                                                    {row.label}
                                                                </span>
                                                            )
                                                            : <span className='body-main'>{row.text}</span>}
                                                        {row.infoIcon && (
                                                            <Tooltip content={row.tooltipText}>
                                                                <IconSolid.InformationCircleIcon
                                                                    className={styles['info-icon']}
                                                                />
                                                            </Tooltip>
                                                        )}
                                                    </span>
                                                )}
                                                <span className={cn(styles['card-row-col'], styles.center)}>
                                                    {row.valueIcon
                                                        ? <IconOutline.CheckIcon className={styles['check-icon']} />
                                                        : <span className='body-main'>{row.text}</span>}
                                                </span>
                                            </div>
                                            <div className={styles['row-divider']} />
                                        </div>
                                    ))}
                                </div>
                            ))}
                        </div>
                    )
                })
            }
        </div>
    )
}

export default FormCardSet
