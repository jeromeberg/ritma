import { SecretInput } from "../SecretInput.tsx";

export function MissingKey({ name, message }: { name: string; message: string }) {
  return (
    <section className="grid min-w-0 gap-3">
      <div>
        <p className="font-medium">A key is missing</p>
        <p className="text-muted wrap-anywhere">
          {message} It stays in secrets.env on the server and agents never see it.
        </p>
      </div>
      <SecretInput name={name} label={`Value of ${name}`} placeholder={name} variant="primary" />
    </section>
  );
}
