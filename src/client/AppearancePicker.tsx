import { useId } from "react";
import { AGENT_COLORS, AGENT_ICONS, type Appearance } from "../shared/agents.ts";
import { Avatar } from "./Avatar.tsx";

type Props = { value: Appearance; onChange: (value: Appearance) => void };

export function AppearanceChoices({
  field,
  options,
  value,
  onChange,
}: Props & { field: keyof Appearance; options: readonly string[] }) {
  const group = useId();
  return (
    <fieldset>
      <legend className="mb-1.5 font-medium">{field === "icon" ? "Picture" : "Color"}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => {
          const appearance = { ...value, [field]: option } as Appearance;
          return (
            <label
              key={option}
              title={option}
              className="relative cursor-pointer rounded-2xl p-1 has-checked:outline-2 has-checked:outline-tone has-focus-visible:bg-ink/15"
            >
              <input
                type="radio"
                name={group}
                aria-label={option}
                checked={value[field] === option}
                onChange={() => onChange(appearance)}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              <Avatar {...appearance} />
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function AppearancePicker(props: Props) {
  return (
    <div className="grid gap-4">
      <AppearanceChoices {...props} field="icon" options={AGENT_ICONS} />
      <AppearanceChoices {...props} field="color" options={AGENT_COLORS} />
    </div>
  );
}
