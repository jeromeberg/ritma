import { memo, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

export const OutsideLink = ({ href, children }: { href?: string; children?: ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer noopener">
    {children}
  </a>
);
export const OutsideImage = ({ src, alt }: { src: string; alt?: string }) => (
  <OutsideLink href={src}>[image: {alt || src}]</OutsideLink>
);

const markdownParts: Components = {
  a: ({ href, children }) => <OutsideLink href={href}>{children}</OutsideLink>,
  img: ({ src, alt }) => <OutsideImage src={String(src)} alt={alt} />,
};
const plugins = [remarkGfm];

export const Markdown = memo(({ text, parts = markdownParts }: { text: string; parts?: Components }) => (
  <div className="markdown">
    <ReactMarkdown remarkPlugins={plugins} components={parts}>
      {text}
    </ReactMarkdown>
  </div>
));
