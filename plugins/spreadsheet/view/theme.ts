import { darkThemeVariables } from "@ironcalc/workbook";

export type Theme = "light" | "dark";

const FONT = { "--typography-font-family": '"Instrument Sans Variable", system-ui, sans-serif' };

const LIGHT = {
  ...FONT,
  "--palette-primary-main": "#2558c7",
  "--palette-primary-light": "#6e93e8",
  "--palette-primary-dark": "#1b449c",
  "--palette-primary-contrast-text": "#ffffff",
  "--palette-sheet-outline-color": "#2558c7",
  "--palette-sheet-outline-editing-color": "#d3dffa",
  "--palette-sheet-outline-background-color": "#2558c71a",
};

const DARK = {
  ...darkThemeVariables,
  ...FONT,
  "--palette-common-white": "#1e212a",
  "--palette-primary-main": "#8fb2ff",
  "--palette-primary-light": "#b3caff",
  "--palette-primary-dark": "#6d95ec",
  "--palette-primary-contrast-text": "#14161c",
  "--palette-sheet-outline-color": "#8fb2ff",
  "--palette-sheet-outline-editing-color": "#2f3d63",
  "--palette-sheet-outline-background-color": "#8fb2ff26",
};

export const gridTheme = (theme: Theme) => (theme === "dark" ? DARK : LIGHT);

export function applyTheme(theme: Theme): void {
  document.documentElement.style.colorScheme = theme;
}
