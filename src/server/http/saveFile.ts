import { z } from "zod";
import { UserError } from "../errors.ts";

const saveBody = z.object({ base: z.string(), text: z.string() });

export function replacementFrom(body: unknown): (current: string) => string {
  const { base, text } = saveBody.parse(body);
  return (current) => {
    if (current !== base)
      throw new UserError("This file changed since you opened it. Copy your text and open it again.");
    return text;
  };
}
