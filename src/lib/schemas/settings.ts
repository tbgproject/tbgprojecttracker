import { z } from "zod";

export const settingsSchema = z
  .object({
    companyName: z.string().trim().min(1, "Enter the company name").max(80),
    logoUrl: z.union([z.literal(""), z.url("Enter a valid image link (https://…)")]).default(""),
    healthThresholds: z.object({
      atRiskGap: z.number().int().min(1).max(50),
      delayedGap: z.number().int().min(2).max(80),
    }),
  })
  .refine((s) => s.healthThresholds.delayedGap > s.healthThresholds.atRiskGap, {
    path: ["healthThresholds", "delayedGap"],
    message: "The Delayed threshold must be larger than the At risk threshold",
  });
export type SettingsInput = z.input<typeof settingsSchema>;

export type AppSettings = z.output<typeof settingsSchema>;
export const DEFAULT_SETTINGS: AppSettings = {
  companyName: "TBG",
  logoUrl: "",
  healthThresholds: { atRiskGap: 5, delayedGap: 15 },
};
