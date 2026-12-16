'use client';
// Tracks whether a form has unsaved changes: compare the current values with the last saved (or loaded) values.
// markClean(values) after loading or saving; `baseline` holds the values to put back on Discard.
import { useState } from 'react';

export default function useSavedBaseline(values) {
  const [baseline, setBaseline] = useState(null);   // null until the form has loaded
  const dirty = baseline !== null && JSON.stringify(values) !== JSON.stringify(baseline);
  return { dirty, baseline, markClean: (v) => setBaseline(v) };
}
