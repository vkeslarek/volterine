import { useView } from "../hooks/useStudio";
import type { Catalog } from "../model/Catalog";
import { PaletteView } from "../model/PaletteView";
import type { Reachable } from "../model/Reachable";
import { Shelves } from "../model/Shelf";
import { PaletteEntry } from "./PaletteEntry";

/** The favourites and the parts last placed, at the top of the palette. */
export function Shelved(props: { catalog: Catalog; wire: Reachable | undefined }) {
  const shelf = useView((state) => state.shelf);
  const { catalog } = props;
  const rows = Shelves.rows(shelf, (id) => {
    const part = catalog.part(id);
    return part !== undefined && PaletteView.joins(props.wire, part);
  });
  return (
    <>
      {rows.map(({ title, ids }) => (
        <div key={title} className="shelf" role="group" aria-label={title}>
          <h2 className="section">{title}</h2>
          <div className="chips">
            {ids.map((id) => {
              const part = catalog.part(id);
              return part === undefined ? null : (
                <PaletteEntry key={id} catalog={catalog} part={part} wire={props.wire} />
              );
            })}
          </div>
        </div>
      ))}
    </>
  );
}
