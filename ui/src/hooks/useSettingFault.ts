import type { Issue } from "../model/Answers";
import type { RunSettings } from "../model/Design";
import { useView } from "./useStudio";

/**
 * What a field of the setup of the analysis in view shows when a run could not start for it: the words under it, and
 * the fault itself, whose coming hands the field the keys.
 */
export function useSettingFault(settings: RunSettings): (field: string) => { fault?: string; taking?: Issue } {
  const fault = useView((state) => (state.dialog.kind === "run" ? state.dialog.fault : undefined));
  return (field) =>
    fault?.setting?.analysis === settings.analysis && fault.setting.field === field
      ? { fault: fault.message, taking: fault }
      : {};
}
