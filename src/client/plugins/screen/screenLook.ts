export type ScreenLook = { theme: "light" | "dark"; styles: { variables: Record<string, string> } };

const COLORS = {
  "--color-background-primary": "--sheet",
  "--color-background-secondary": "--sunken",
  "--color-background-tertiary": "--chrome",
  "--color-background-inverse": "--ink",
  "--color-background-info": "--tone-soft",
  "--color-background-danger": "--danger-soft",
  "--color-background-warning": "--attention-soft",
  "--color-background-disabled": "--sunken",
  "--color-text-primary": "--ink",
  "--color-text-secondary": "--muted",
  "--color-text-tertiary": "--muted",
  "--color-text-inverse": "--sheet",
  "--color-text-info": "--tone",
  "--color-text-danger": "--danger",
  "--color-text-success": "--success",
  "--color-text-warning": "--attention",
  "--color-text-disabled": "--muted",
  "--color-border-primary": "--line",
  "--color-border-secondary": "--line",
  "--color-border-tertiary": "--line",
  "--color-border-info": "--tone",
  "--color-border-danger": "--danger",
  "--color-border-success": "--success",
  "--color-border-warning": "--attention",
  "--color-ring-primary": "--tone",
  "--color-ring-danger": "--danger",
};

const FIXED = {
  "--font-sans": "system-ui, sans-serif",
  "--font-mono": 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
  "--font-weight-normal": "400",
  "--font-weight-medium": "500",
  "--font-weight-semibold": "600",
  "--font-weight-bold": "700",
  "--font-text-xs-size": "0.75rem",
  "--font-text-sm-size": "0.875rem",
  "--font-text-md-size": "1rem",
  "--font-text-lg-size": "1.125rem",
  "--border-radius-xs": "0.25rem",
  "--border-radius-sm": "0.375rem",
  "--border-radius-md": "0.5rem",
  "--border-radius-lg": "0.75rem",
  "--border-radius-xl": "1rem",
  "--border-radius-full": "9999px",
  "--border-width-regular": "1px",
};

function readColors(place: HTMLElement): Record<string, string> {
  const probe = document.createElement("span");
  probe.hidden = true;
  place.append(probe);
  const colors = Object.entries(COLORS).map(([name, source]) => {
    probe.style.color = `var(${source})`;
    return [name, getComputedStyle(probe).color];
  });
  probe.remove();
  return Object.fromEntries(colors);
}

export const readLook = (place: HTMLElement): ScreenLook => ({
  theme: matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
  styles: { variables: { ...readColors(place), ...FIXED } },
});
