import { z } from "zod";

export const scopeSchema = z.enum(["all", "assigned", "self"]);
export const permissionMapSchema = z.record(
  z.string(),
  z.record(z.string(), z.union([z.boolean(), scopeSchema])),
);

export const passwordSchema = z
  .string()
  .min(8, "At least 8 characters")
  .max(128, "At most 128 characters");
