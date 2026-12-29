import type { ParamSpec } from "../model/Catalog";
import { ParamList } from "../model/ParamList";
import { ParamGrid } from "../model/ParamGrid";
import { ParamValue } from "../model/ParamValue";
import type { Tabled } from "../model/Tabled";
import { GridField } from "./GridField";
import { SelectField } from "./SelectField";
import { TextField } from "./TextField";

/** The field of one param, shaped by its type. */
export function ParamField(props: {
  param: ParamSpec;
  value: string;
  commit: (value: string) => void;
  taking?: object | undefined;
  /** For a param edited as a grid. */
  table?: Tabled | undefined;
  /** The identity of the component whose param this is. */
  owner?: string | undefined;
}) {
  const { param, value, commit } = props;
  const hint = [param.description, param.writtenType, param.condition].filter(Boolean).join(" · ");
  const kind = ParamGrid.kindOf(param);
  if (props.table !== undefined && kind !== undefined) {
    const owner = props.owner ?? "";
    return <GridField owner={owner} param={param} kind={kind} table={props.table} value={value} commit={commit} />;
  }
  if (param.kind === "boolean" || param.kind === "choice") {
    const variants = param.kind === "boolean" ? ["true", "false"] : param.variants;
    const fallback: [string, string] = ["", `default ${param.default ?? ""}`.trim()];
    return (
      <SelectField
        label={ParamList.label(param)}
        code={ParamList.code(param)}
        hint={hint}
        value={value}
        commit={commit}
        choices={[fallback, ...variants.map((variant): [string, string] => [variant, variant])]}
      />
    );
  }
  return (
    <TextField
      label={ParamList.label(param)}
      code={ParamList.code(param)}
      hint={hint}
      value={value}
      commit={commit}
      taking={props.taking}
      placeholder={param.default ?? (param.required ? "required" : "")}
      fault={ParamValue.fault(param, value)}
    />
  );
}
