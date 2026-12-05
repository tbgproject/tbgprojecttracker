import { z } from "zod";
import { permissionMapSchema } from "./common";

export const roleSchema = z.object({
  name: z.string().trim().min(2, "Enter a role name").max(60),
  description: z.string().trim().max(200).optional().default(""),
  permissions: permissionMapSchema,
});
export type RoleInput = z.input<typeof roleSchema>;
