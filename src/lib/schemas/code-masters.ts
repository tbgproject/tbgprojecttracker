import { z } from "zod";
import { code2Schema } from "@/lib/project-code";

/** One row of a code list: code + name (+ active). Same shape for types, companies and phases. */
export const codeMasterRowSchema = z.object({
  id: z.string().optional(),
  code: code2Schema,
  name: z.string().trim().min(1, "Enter a name").max(80),
  isActive: z.boolean().default(true),
});

/** Save a whole list at once (like a lifecycle template). Codes must be unique in the list. */
export const codeMasterListSchema = z
  .object({ items: z.array(codeMasterRowSchema).max(99) })
  .refine((v) => new Set(v.items.map((i) => i.code)).size === v.items.length, {
    path: ["items"],
    message: "Each code can be used only once",
  });
export type CodeMasterListInput = z.input<typeof codeMasterListSchema>;
