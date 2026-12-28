import { type Document, isCollection, isMap, isScalar, parseDocument } from "yaml";
import { isRecord } from "../../shared/isRecord.ts";
import { UserError } from "../errors.ts";

export function editYaml(file: string, change: (document: Document) => void): (text: string) => string {
  return (text) => {
    const document = parseDocument(text);
    if (document.errors.length > 0) throw new UserError(`${file} has an error. Fix it in the ${file} editor first.`);
    change(document as unknown as Document);
    return document.toString({ lineWidth: 0 });
  };
}

function removeMissingKeys(document: Document, path: string[], value: Record<string, unknown>) {
  const current = document.getIn(path);
  if (!isMap(current)) return;
  const keys = current.items.map(({ key }) => String(key));
  for (const key of keys) if (!(key in value)) document.deleteIn([...path, key]);
}

function removeEmptyParents(document: Document, path: string[]) {
  const parents = path.slice(1).map((_, index) => path.slice(0, index + 1));
  for (const parent of parents) if (document.getIn(parent) === null) document.deleteIn(parent);
}

export function setValue(document: Document, path: string[], value: unknown) {
  const current = document.getIn(path, true);
  if (isRecord(value) && isMap(current)) {
    removeMissingKeys(document, path, value);
    for (const [key, item] of Object.entries(value)) setValue(document, [...path, key], item);
    return;
  }
  removeEmptyParents(document, path);
  const node = document.createNode(value);
  if (isCollection(node) && isCollection(current)) node.flow = current.flow;
  document.setIn(path, isCollection(node) ? node : value);
}

export function setListed(document: Document, key: string, item: string, isListed: boolean) {
  const items = (document.toJS() as Record<string, string[] | null> | null)?.[key] ?? [];
  const index = items.indexOf(item);
  if (!isListed && index !== -1) document.deleteIn([key, index]);
  if (!isListed || index !== -1) return;
  if (items.length > 0) document.addIn([key], item);
  else setValue(document, [key], [item]);
}

export function setValues(file: string, values: Record<string, unknown>): (text: string) => string {
  return editYaml(file, (document) => {
    for (const [key, value] of Object.entries(values)) {
      if (value === null) document.delete(key);
      else setValue(document, [key], value);
    }
  });
}

export function removeKeys(document: Document, key: string, isRemoved: (name: string) => boolean) {
  const map = document.get(key);
  if (!isMap(map)) return;
  for (const { key: name } of [...map.items]) if (isScalar(name) && isRemoved(String(name.value))) map.delete(name);
  if (map.items.length === 0) document.delete(key);
}
