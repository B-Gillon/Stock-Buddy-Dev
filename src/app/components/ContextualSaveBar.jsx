'use client';
// Shopify's contextual save bar (shown at the top of the Shopify admin while a form has unsaved changes).
// Only renders inside the Shopify admin; elsewhere the form keeps its own Save button.
import { SaveBar } from '@shopify/app-bridge-react';
import { useEmbedded } from '@/app/components/BrandingContext';

export default function ContextualSaveBar({ id, open, saving, onSave, onDiscard }) {
  const embedded = useEmbedded();
  if (!embedded) return null;
  return (
    <SaveBar id={id} open={!!open}>
      <button variant="primary" onClick={onSave} {...(saving ? { loading: '' } : {})}>Save</button>
      <button onClick={onDiscard}>Discard</button>
    </SaveBar>
  );
}
