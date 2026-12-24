import type { OpenPage } from "../../../shared/plugins.ts";

export function SharedPage({ page }: { page: OpenPage | undefined }) {
  if (!page) return null;
  return (
    <p className="line-clamp-2 px-1 text-xs text-muted wrap-anywhere" title={page.text}>
      Sent along: {page.text}
    </p>
  );
}
