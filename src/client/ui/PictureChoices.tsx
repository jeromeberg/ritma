import { type ReactNode, useId } from "react";

type Props<Option extends string> = {
  legend: string;
  options: readonly Option[];
  value: Option;
  onChange: (value: Option) => void;
  children: (option: Option) => ReactNode;
};

export function PictureChoices<Option extends string>({ legend, options, value, onChange, children }: Props<Option>) {
  const group = useId();
  return (
    <fieldset>
      <legend className="mb-1.5 font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <label
            key={option}
            title={option}
            className="relative cursor-pointer rounded-2xl p-1 has-checked:outline-2 has-checked:outline-tone has-focus-visible:bg-ink/15"
          >
            <input
              type="radio"
              name={group}
              aria-label={option}
              checked={value === option}
              onChange={() => onChange(option)}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            {children(option)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
