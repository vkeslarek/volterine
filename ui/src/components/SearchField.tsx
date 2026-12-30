import { X } from "lucide-react";
import type { InputHTMLAttributes } from "react";

/** A search, with a button of the page that empties it: the engine's own cross is not drawn. */
export function SearchField(
  props: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange"> & {
    value: string;
    change: (words: string) => void;
  },
) {
  const { value, change, ...input } = props;
  return (
    <span className="search-field">
      <input
        {...input}
        type="search"
        value={value}
        onChange={(event) => {
          change(event.target.value);
        }}
      />
      {value === "" ? null : (
        <button
          type="button"
          className="tool icon"
          aria-label="Clear the search"
          title="Clear"
          onClick={(event) => {
            change("");
            event.currentTarget.parentElement?.querySelector("input")?.focus();
          }}
        >
          <X size={14} />
        </button>
      )}
    </span>
  );
}
