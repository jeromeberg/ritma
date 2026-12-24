import { useMemo } from "react";
import type { Components } from "react-markdown";
import { PLUGIN_IMAGES } from "../../shared/plugins.ts";
import { pluginFileUrl } from "../api.ts";
import { Markdown, OutsideImage, OutsideLink } from "../Markdown.tsx";

const WEB_ADDRESS = /^https?:\/\//i;

function decoded(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

function partsFor(base: string, files: string[]): Components {
  return {
    a: ({ href, children }) =>
      WEB_ADDRESS.test(href ?? "") ? <OutsideLink href={href}>{children}</OutsideLink> : <>{children}</>,
    img: ({ src, alt = "" }) => {
      const path = decoded(String(src)).replace(/^\.\//, "");
      if (path.startsWith(PLUGIN_IMAGES) && files.includes(path))
        return <img src={pluginFileUrl(base, path)} alt={alt} className="max-w-full rounded-lg border border-line" />;
      return WEB_ADDRESS.test(String(src)) ? <OutsideImage src={String(src)} alt={alt} /> : <>[image: {alt || path}]</>;
    },
  };
}

function withoutTitle(readme: string, name: string): string {
  const [first = "", ...rest] = readme.trimStart().split("\n");
  return first.trim() === `# ${name}` ? rest.join("\n") : readme;
}

export function PluginReadme({
  name,
  readme,
  base,
  files,
}: {
  name: string;
  readme: string;
  base: string;
  files: string[];
}) {
  const parts = useMemo(() => partsFor(base, files), [base, files]);
  return <Markdown text={withoutTitle(readme, name)} parts={parts} />;
}
