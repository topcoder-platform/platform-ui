/**
 * Bundled Editor.
 *
 * Renders the self-hosted TinyMCE editor. TinyMCE and its skins are loaded in a
 * separate chunk the first time an editor renders, so pages that never show
 * an editor do not download them.
 */
import { FC, lazy, LazyExoticComponent, Suspense } from 'react'
import classNames from 'classnames'

import styles from './BundledEditor.module.scss'

const TinyMceEditor: LazyExoticComponent<FC<any>> = lazy(() => import('./TinyMceEditor'))

export const BundledEditor: FC<any> = (props: any) => (
    <Suspense
        fallback={(
            // Reserve the editor height while the TinyMCE chunk loads.
            <div
                className={classNames(styles.container, props.className)}
                style={{ minHeight: props.init?.height }}
            />
        )}
    >
        <TinyMceEditor {...props} />
    </Suspense>
)

export default BundledEditor
