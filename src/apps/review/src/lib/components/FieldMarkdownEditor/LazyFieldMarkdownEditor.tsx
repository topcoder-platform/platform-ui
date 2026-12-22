/**
 * Lazily loaded Field Markdown Editor.
 *
 * EasyMDE and CodeMirror (~430 KB of JS) are only downloaded the first time a
 * markdown editor renders instead of with every review/work page chunk.
 *
 * EasyMDE's stylesheet is imported here rather than only in the lazy chunk:
 * consumer styles (eg. FormMarkdownEditor, ScorecardQuestionEdit and
 * FieldMarkdownEditor.module.scss) override EasyMDE rules at equal specificity,
 * so it must load before them. For the same reason, do not import
 * FieldMarkdownEditor.module.scss in this wrapper.
 */
import { ComponentProps, FC, lazy, LazyExoticComponent, Suspense } from 'react'
import 'easymde/dist/easymde.min.css'

import type { FieldMarkdownEditor as FieldMarkdownEditorComponent } from './FieldMarkdownEditor'

type FieldMarkdownEditorProps = ComponentProps<typeof FieldMarkdownEditorComponent>

const FieldMarkdownEditorImpl: LazyExoticComponent<typeof FieldMarkdownEditorComponent> = lazy(
    () => import('./FieldMarkdownEditor'),
)

export const FieldMarkdownEditor: FC<FieldMarkdownEditorProps> = (props: FieldMarkdownEditorProps) => (
    <Suspense fallback={<div className={props.className} />}>
        <FieldMarkdownEditorImpl {...props} />
    </Suspense>
)

export default FieldMarkdownEditor
