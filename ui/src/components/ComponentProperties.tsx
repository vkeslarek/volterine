import { FlipHorizontal2, RotateCw, Trash2 } from "lucide-react";

import { useStudio } from "../hooks/useStudio";
import type { Component } from "../model/Design";
import { Fields } from "../model/Fields";
import { ParamList } from "../model/ParamList";
import type { Sheet } from "../model/Sheet";
import { MoreParams } from "./MoreParams";
import { ParamField } from "./ParamField";
import { SelectField } from "./SelectField";
import { TextField } from "./TextField";
import { WaveformFields } from "./WaveformFields";

/** Name, model and params of one component. */
export function ComponentProperties(props: { sheet: Sheet; component: Component }) {
  const studio = useStudio();
  const { sheet, component } = props;
  const part = sheet.catalog.part(component.part);
  const module = sheet.catalog.module(component.model);
  if (part === undefined || module === undefined) {
    return <p className="hint">This part is not in the catalog.</p>;
  }
  const list = ParamList.of(module, part);
  const commit = (name: string, value: string) => {
    studio.editing.param(component.name, name, value, false);
  };
  return (
    <>
      <p className="kind">{part.title}</p>
      <TextField
        label="name"
        value={component.name}
        commit={(name) => {
          studio.editing.fields((current) => Fields.renamedComponent(current, component, name));
        }}
      />
      {part.models.length > 1 ? (
        <SelectField
          label="model"
          value={component.model}
          choices={part.models.map((model): [string, string] => [model, model])}
          commit={(model) => {
            studio.editing.component(component.name, (current, design) =>
              Fields.replaced(design, current.catalog.remodelled(component, model)),
            );
          }}
        />
      ) : null}
      {Object.entries(part.sets)
        .filter(([name, values]) => values.length > 1 && module.params.some((param) => param.name === name))
        .map(([name, values]) => (
          <SelectField
            key={name}
            label={name}
            value={component.params[name] ?? values[0] ?? ""}
            choices={values.map((value): [string, string] => [value, value])}
            commit={(value) => {
              commit(name, value);
            }}
          />
        ))}
      <div className="row">
        <button
          type="button"
          title="Rotate (R)"
          onClick={() => {
            studio.editing.rotate();
          }}
        >
          <RotateCw size={14} /> Rotate
        </button>
        <button
          type="button"
          title="Mirror (M)"
          onClick={() => {
            studio.editing.mirror();
          }}
        >
          <FlipHorizontal2 size={14} /> Mirror
        </button>
        <button
          type="button"
          title="Delete"
          aria-label="Delete"
          onClick={() => {
            studio.editing.remove();
          }}
        >
          <Trash2 size={14} />
        </button>
      </div>
      {part.hasWaveform ? <WaveformFields sheet={sheet} component={component} /> : null}
      <section>
        <h3>Parameters</h3>
        {list.common.map((param) => (
          <ParamField
            key={param.name}
            param={param}
            value={component.params[param.name] ?? ""}
            commit={(value) => {
              commit(param.name, value);
            }}
          />
        ))}
        <MoreParams key={component.model} list={list} values={component.params} commit={commit} />
      </section>
    </>
  );
}
