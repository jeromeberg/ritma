import type { McpTool } from "../../shared/types.ts";

const NEW_MARK = <span className="ml-2 rounded-md bg-attention-soft px-1.5 py-0.5 text-xs text-attention">New</span>;
const nothingIsNew = () => false;

export function ToolList({ tools, isNew = nothingIsNew }: { tools: McpTool[]; isNew?: (name: string) => boolean }) {
  return (
    <ul className="divide-y divide-line">
      {tools.map(({ name, title, description, readOnly }) => (
        <li key={name} className="py-2 first:pt-0">
          <p className="font-medium wrap-anywhere">
            {title || name}
            {isNew(name) && NEW_MARK}
          </p>
          <p className="text-muted wrap-anywhere">{description}</p>
          {readOnly && <p className="text-xs text-muted">The plugin says it only reads.</p>}
        </li>
      ))}
    </ul>
  );
}

export function FileList({ files, isNew = nothingIsNew }: { files: string[]; isNew?: (file: string) => boolean }) {
  return (
    <ul className="font-mono text-[0.8125rem]">
      {files.map((file) => (
        <li key={file} className="py-0.5 wrap-anywhere">
          {file}
          {isNew(file) && NEW_MARK}
        </li>
      ))}
    </ul>
  );
}
