import { useStudio } from "../hooks/useStudio";
import type { Component } from "../model/Design";
import { Fields } from "../model/Fields";
import { ParamList } from "../model/ParamList";
import { Resizing } from "../model/Resizing";
import type { Sheet } from "../model/Sheet";
import { Tables } from "../model/Tabled";
import { DeviceValues } from "./DeviceValues";
import { GroupsField } from "./GroupsField";
import { MoreParams } from "./MoreParams";
import { PanelHead } from "./PanelHead";
import { ParamField } from "./ParamField";
import { PartHelp } from "./PartHelp";
import { SelectField } from "./SelectField";
import { SignsField } from "./SignsField";
import { TextField } from "./TextField";
import { WaveformFields } from "./WaveformFields";

/** Name, model and params of one component. */
export function ComponentProperties(props: { sheet: Sheet; component: Component; taking: object | undefined }) {
  const studio = useStudio();
  const { sheet, component } = props;
  const part = sheet.catalog.part(component.part);
  const module = sheet.catalog.module(component.model);
  if (part === undefined || module === undefined) {
    return (
      <>
        <PanelHead />
        <p className="hint">This part is not in the catalog.</p>
      </>
    );
  }
  const list = ParamList.of(module, part);
  const signs = module.params.find((param) => param.name === part.repeats?.param && param.kind === "signs");
  const [value] = list.common;
  const naming = value === undefined ? props.taking : undefined;
  const commit = (name: string, value: string) => {
    studio.editing.param(component.name, name, value, false);
  };
  // The param of the repeated port is what is typed, which for a power of two is not the count of its terminals.
  const shaped =
    part.repeats === undefined
      ? ""
      : part.repeats.ofTwo === true
        ? (component.params[part.repeats.param] ?? part.starts[part.repeats.param] ?? "")
        : String(sheet.catalog.count(part, component));
  return (
    <>
      <PanelHead kind={part.title}>
        <TextField
          label="Name"
          words
          value={component.name}
          taking={naming}
          commit={(name) => studio.editing.fields((current) => Fields.renamedComponent(current, component, name))}
        />
      </PanelHead>
      {part.help === undefined ? null : <PartHelp key={part.id} words={part.help} />}
      {part.models.length > 1 ? (
        <SelectField
          label="Model"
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
            label={ParamList.labelOf(module, name)}
            value={component.params[name] ?? values[0] ?? ""}
            choices={values.map((value): [string, string] => [value, value])}
            commit={(value) => {
              commit(name, value);
            }}
          />
        ))}
      {(part.settings ?? [])
        .filter((setting) => setting.param !== part.repeats?.param)
        .map((setting) => (
          <TextField
            key={setting.param}
            label={setting.title}
            value={component.params[setting.param] ?? part.starts[setting.param] ?? ""}
            taking={undefined}
            hint={setting.why}
            fault={Resizing.beyond(setting, component.params[setting.param] ?? part.starts[setting.param] ?? "")}
            commit={(value) => {
              if (part.repeats?.groupsOf === setting.param) {
                return studio.editing.fields((current) => Resizing.resized(current, component, value, setting.param));
              }
              commit(setting.param, value);
              return undefined;
            }}
          />
        ))}
      {signs === undefined ? null : (
        <SignsField
          label={signs.title}
          value={component.params[signs.name] ?? part.starts[signs.name] ?? ""}
          least={part.repeats?.least ?? 0}
          most={part.repeats?.most ?? 0}
          commit={(value) => studio.editing.fields((current) => Resizing.resized(current, component, value))}
        />
      )}
      {part.repeats === undefined || signs !== undefined ? null : part.repeats.groupsOf === undefined ? (
        <TextField
          label={part.repeats.title}
          value={shaped}
          taking={undefined}
          commit={(value) => studio.editing.fields((current) => Resizing.resized(current, component, value))}
        />
      ) : (
        <GroupsField
          sheet={sheet}
          component={component}
          repeats={part.repeats}
          commit={(value) => studio.editing.fields((current) => Resizing.resized(current, component, value))}
        />
      )}
      {part.hasWaveform && (!part.constant || component.waveform !== undefined) ? (
        <WaveformFields sheet={sheet} component={component} />
      ) : null}
      <DeviceValues sheet={sheet} component={component} />
      <section>
        <h3>Parameters</h3>
        {list.common.map((param) => (
          <ParamField
            key={param.name}
            param={param}
            table={Tables.of(part, component.model, component.params, param)}
            owner={component.id}
            taking={param === value ? props.taking : undefined}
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
