import type * as React from 'react';

/** One choice of a control that is built from a list: a select, a combobox, chips, checkboxes. */
export interface Option<Value extends string = string> {
  value: Value;
  /** The visible text, also used as the accessible name and for searching. */
  label: string;
  /** A sentence about the choice, where the control has room for one. */
  description?: React.ReactNode;
  disabled?: boolean;
}
