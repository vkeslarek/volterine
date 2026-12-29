import { useStudio } from "../hooks/useStudio";
import type { Component } from "../model/Design";
import { Fields } from "../model/Fields";
import { ParamList } from "../model/ParamList";
import type { Sheet } from "../model/Sheet";
import { Tables } from "../model/Tabled";
import { ParamField } from "./ParamField";
import { SelectField } from "./SelectField";

/** The waveform of a source and its params. */
export function WaveformFields(props: { sheet: Sheet; component: Component }) {
  const studio = useStudio();
  const { sheet, component } = props;
  const model = component.waveform?.model ?? "";
  const module = sheet.catalog.module(model);
  const choices: [string, string][] = [
    ["", "none (constant)"],
    ...sheet.catalog.data.waveforms.models.map((name): [string, string] => [name, name.replaceAll("_", " ")]),
  ];
  return (
    <section>
      <h3>Waveform</h3>
      <SelectField
        label="Shape"
        value={model}
        choices={choices}
        commit={(chosen) => {
          studio.editing.component(component.name, (current, design) =>
            Fields.replaced(design, Fields.withWaveform(current, component, chosen)),
          );
        }}
      />
      {module === undefined
        ? null
        : ParamList.all(module, sheet.catalog.part(component.part)?.signal).common.map((param) => (
            <ParamField
              key={param.name}
              param={param}
              table={Tables.waveform(model, param)}
              owner={component.name}
              value={component.waveform?.params[param.name] ?? ""}
              commit={(value) => {
                studio.editing.param(component.name, param.name, value, true);
              }}
            />
          ))}
    </section>
  );
}
