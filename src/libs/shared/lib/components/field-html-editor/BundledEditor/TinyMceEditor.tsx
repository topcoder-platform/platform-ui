/**
 * TinyMCE editor with the TinyMCE runtime, theme, skins and plugins bundled.
 *
 * Loaded on demand by `BundledEditor` so TinyMCE (~1.2 MB) stays out of the
 * main bundle. The side-effect imports below must stay in this module: they
 * register the global `tinymce` and its skins before `Editor` mounts.
 */
import { FC } from 'react'
import classNames from 'classnames'
import 'tinymce/tinymce'
import 'tinymce/models/dom/model.min.js'
import 'tinymce/themes/silver/theme.min.js'
import 'tinymce/icons/default/icons.min.js'
import 'tinymce/skins/ui/oxide/skin'
import 'tinymce/skins/content/default/content'
import 'tinymce/skins/ui/oxide/content'
import 'tinymce/plugins/table/plugin.min.js'
import 'tinymce/plugins/link/plugin.min.js'

import { Editor } from '@tinymce/tinymce-react'

import styles from './BundledEditor.module.scss'

export const TinyMceEditor: FC<any> = (props: any) => (
    <div className={classNames(styles.container, props.className)}>
        <Editor {...props} />
    </div>
)

export default TinyMceEditor
