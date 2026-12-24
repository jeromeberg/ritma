import type { ComponentProps } from "react";
import { Icon, type IconName } from "./Icon.tsx";

const VARIANTS = {
  primary: "bg-tone-solid text-white hover:brightness-110",
  secondary: "bg-sheet border border-line hover:bg-sunken",
  quiet: "text-muted hover:bg-ink/8 hover:text-ink",
  danger: "text-danger border border-line bg-sheet hover:bg-danger-soft",
};
const SHAPE =
  "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-colors disabled:opacity-45 disabled:pointer-events-none max-md:min-h-10";

type Variant = keyof typeof VARIANTS;
type Look = { variant?: Variant; icon?: IconName };

export const buttonClass = (variant: Variant = "secondary") => `${SHAPE} px-3 py-1.5 ${VARIANTS[variant]}`;

export function Button({
  variant = "secondary",
  icon,
  className = "",
  children,
  type = "button",
  ...props
}: ComponentProps<"button"> & Look) {
  return (
    <button type={type} className={`${buttonClass(variant)} ${className}`} {...props}>
      {icon && <Icon name={icon} className="size-4" />}
      {children}
    </button>
  );
}

export function IconButton({
  variant = "quiet",
  icon,
  label,
  className = "",
  type = "button",
  ...props
}: Omit<ComponentProps<"button">, "children"> & { variant?: Variant; icon: IconName; label: string }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`${SHAPE} size-8 max-md:size-10 ${VARIANTS[variant]} ${className}`}
      {...props}
    >
      <Icon name={icon} />
    </button>
  );
}
