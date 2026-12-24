import { useEffect, useRef } from "react";

type SectionLink = { name: string; label: string; href: string };

export function SectionLinks({ label, selected, links }: { label: string; selected: string; links: SectionLink[] }) {
  const current = useRef<HTMLAnchorElement>(null);
  useEffect(() => void current.current?.scrollIntoView({ block: "nearest", inline: "center" }), [selected]);
  return (
    <nav
      aria-label={label}
      className="flex flex-wrap gap-1 p-0.5 [scrollbar-width:none] max-md:flex-nowrap max-md:overflow-x-auto"
    >
      {links.map(({ name, label: text, href }) => (
        <a
          key={name}
          ref={name === selected ? current : undefined}
          href={href}
          aria-current={name === selected ? "page" : undefined}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium whitespace-nowrap text-muted transition-colors hover:text-ink aria-[current=page]:bg-tone-soft aria-[current=page]:text-tone max-md:min-h-10"
        >
          {text}
        </a>
      ))}
    </nav>
  );
}
