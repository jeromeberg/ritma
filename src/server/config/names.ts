import { z } from "zod";

export const environmentName = z
  .string()
  .regex(/^[A-Z][A-Z0-9_]*$/, "must be the name of a variable in secrets.env")
  .refine((name) => name !== "APP_PASSWORD", "APP_PASSWORD is only for signing in");

export const serverIdentifier = z
  .string()
  .max(30)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "use lowercase letters, digits and single dashes, at most 30 characters");
