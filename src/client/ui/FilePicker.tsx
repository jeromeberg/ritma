import { type ReactNode, useRef } from "react";

type Props = { label: string; onFiles: (files: File[]) => void; children: (open: () => void) => ReactNode };

export function FilePicker({ label, onFiles, children }: Props) {
  const picker = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        aria-label={label}
        onChange={(event) => {
          onFiles([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
      />
      {children(() => picker.current?.click())}
    </>
  );
}
