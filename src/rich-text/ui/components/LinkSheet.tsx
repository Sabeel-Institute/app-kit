/**
 * Adding a link, or editing the one under the cursor — one sheet, both
 * surfaces.
 *
 * A `prompt()` would have been shorter and is not available on native; a
 * separate inline row would cost vertical space on a screen that has none to
 * spare. The existing `Sheet` is what the app already uses for "one decision,
 * then get out of the way".
 *
 * Validation is the SHARED `isSafeHref`, not a second opinion: the renderer
 * refuses anything it disallows, so a link accepted here and dropped at render
 * would be a silent, confusing loss.
 */
import { useState } from 'react';
import { isSafeHref, linkEdit, type LinkEdit, type LinkTarget } from '../../core';
import { Sheet } from './Sheet';
import { Button, Hint, Row, TextField } from './ui';

/**
 * The link panel. What it opens with, and what a save writes, are the shared
 * link rules (`linkTarget`, `linkEdit` in core); this only shows them.
 */
export function LinkSheet({
  visible,
  target,
  onCancel,
  onSave,
  onRemove,
}: {
  visible: boolean;
  target: LinkTarget;
  onCancel: () => void;
  onSave: (edit: LinkEdit) => void;
  /** Takes the links in the target off and keeps their words. Offered only when editing. */
  onRemove: () => void;
}) {
  const editing = target.kind === 'edit';
  return (
    <Sheet visible={visible} title={editing ? 'Edit link' : 'Add a link'} onClose={onCancel}>
      {/* Unmount-scoped: `Sheet` renders nothing while closed, so the fields
          below mount fresh on each open and the lifecycle IS the reseed. */}
      <LinkFields target={target} onSave={onSave} onRemove={editing ? onRemove : null} />
    </Sheet>
  );
}

/**
 * The fields own their drafts: a parent re-render cannot reach in and
 * overwrite what was typed.
 */
function LinkFields({
  target,
  onSave,
  onRemove,
}: {
  target: LinkTarget;
  onSave: (edit: LinkEdit) => void;
  onRemove: (() => void) | null;
}) {
  const [href, setHref] = useState(target.href);
  const [text, setText] = useState(target.text);
  const confirmLabel = target.kind === 'edit' ? 'Save link' : 'Add link';
  const save = () => {
    const edit = linkEdit(target, { text, href });
    if (edit) onSave(edit);
  };

  const trimmed = href.trim();
  const ok = isSafeHref(trimmed);

  return (
    <>
      {/*
        LABELS, not just placeholders — a placeholder is gone the moment there
        is anything in the field, and these two fields are otherwise identical.
        Filmed on a phone: the same URL pasted into both, because by then
        nothing on screen said which was which.

        Address first, and it takes the focus: it is the required one — the
        button stays disabled until it validates — and the label is optional,
        defaulting to the address itself.
      */}
      <Hint>Address</Hint>
      <TextField
        value={href}
        onChangeText={setHref}
        placeholder="https://…"
        label="Link address"
        testID="link-address"
        autoFocus
        kind="url"
        onSubmit={save}
      />
      <Hint>Text to show</Hint>
      <TextField
        value={text}
        onChangeText={setText}
        placeholder="Text to show"
        label="Text to show"
        testID="link-text"
      />
      {trimmed.length > 0 && !ok ? (
        <Hint>Links must start with http://, https:// or mailto:.</Hint>
      ) : null}
      <Row>
        <Button
          label={confirmLabel}
          testID={target.kind === 'edit' ? 'link-save' : 'link-add'}
          disabled={!ok}
          onPress={save}
        />
        {/* Not destructive: the words stay, only the address goes, and the
            Link button puts one back. So no confirmation. */}
        {onRemove ? <Button label="Remove link" testID="link-remove" variant="secondary" onPress={onRemove} /> : null}
      </Row>
    </>
  );
}
