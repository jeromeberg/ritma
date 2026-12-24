import { columnNameFromNumber } from "@ironcalc/wasm";
import { useEffect } from "react";
import type { Api } from "./api.ts";
import type { Model } from "./model.ts";

const CHECK_EVERY_MS = 400;

function selectedCells(model: Model): string {
  const [row, column, otherRow, otherColumn] = model.getSelectedView().range;
  const from = `${columnNameFromNumber(Math.min(column, otherColumn))}${Math.min(row, otherRow)}`;
  const to = `${columnNameFromNumber(Math.max(column, otherColumn))}${Math.max(row, otherRow)}`;
  return from === to ? `cell ${from}` : `cells ${from}:${to}`;
}

function describe(id: string, name: string, model: Model): string {
  const worksheet = model.getWorksheetsProperties()[model.getSelectedSheet()]?.name ?? "";
  return `Spreadsheet "${name}" (id ${id}), worksheet "${worksheet}", selected ${selectedCells(model)}`;
}

export function useDescribedSelection(api: Api, id: string, name: string, model: Model | undefined): void {
  useEffect(() => {
    if (!model) return;
    let described = "";
    const update = () => {
      const text = describe(id, name, model);
      if (text === described) return;
      described = text;
      api.describePage(text);
    };
    update();
    const checking = setInterval(update, CHECK_EVERY_MS);
    return () => clearInterval(checking);
  }, [api, id, name, model]);
  useEffect(() => () => api.describePage(""), [api]);
}
