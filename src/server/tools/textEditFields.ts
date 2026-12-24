import { z } from "zod";

export const textEditFields = {
  old_text: z.string().describe("Exact text that occurs once; empty to add to the end"),
  new_text: z.string(),
};
