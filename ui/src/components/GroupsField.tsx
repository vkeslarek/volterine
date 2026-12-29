import type { Component } from "../model/Design";
import { Sizing } from "../model/Sizing";
import type { Sheet } from "../model/Sheet";
import type { Repeats } from "../model/Catalog";
import { TextField } from "./TextField";

/** The widths of a bus's groups: one button for each common way, and a field for any other. */
export function GroupsField(props: {
  sheet: Sheet;
  component: Component;
  repeats: Repeats;
  commit: (value: string) => unknown;
}) {
  const { sheet, component, repeats, commit } = props;
  const part = sheet.catalog.part(component.part);
  if (part === undefined) {
    return null;
  }
  const sizing = new Sizing(part, component.params);
  const value = sizing.written();
  return (
    <>
      <div className="segmented" role="radiogroup" aria-label={repeats.title}>
        {sizing.presets().map(([title, widths]) => (
          <button
            key={title}
            type="button"
            role="radio"
            aria-checked={widths === value}
            onClick={() => {
              commit(widths);
            }}
          >
            {title}
          </button>
        ))}
      </div>
      <TextField label={repeats.title} value={value} commit={commit} taking={undefined} fault={sizing.groupsFault()} />
    </>
  );
}
