import { init, Model } from "@ironcalc/workbook";
import engine from "@ironcalc/wasm/wasm_bg.wasm?url&inline";
import { fromBase64 } from "../../common/view/base64.ts";

export type { Model };

export async function startEngine(): Promise<void> {
  await init({ module_or_path: fromBase64(engine.slice(engine.indexOf(",") + 1)) });
}

export function loadModel(copy: Uint8Array): Model {
  const model = Model.fromBytes(copy, "en");
  model.setLanguage = () => {};
  return model;
}

function restoreView(model: Model, previous: Model): void {
  const { sheet, row, column, range, top_row: top, left_column: left } = previous.getSelectedView();
  if (sheet >= model.getWorksheetsProperties().length) return;
  model.setSelectedSheet(sheet);
  model.setSelectedCell(row, column);
  model.setSelectedRange(...range);
  model.setTopLeftVisibleCell(top, left);
}

export function reloadModel(copy: Uint8Array, previous: Model): Model {
  const model = loadModel(copy);
  restoreView(model, previous);
  return model;
}
