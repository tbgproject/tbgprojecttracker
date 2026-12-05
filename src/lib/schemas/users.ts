import { z } from "zod";
import { passwordSchema, permissionMapSchema } from "./common";

const optionalText = (max: number) => z.string().trim().max(max).optional().default("");

/** Profile picture: an https image link, or empty for initials. */
export const photoURLSchema = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => v === "" || /^https:\/\/\S+$/i.test(v), "Use an https:// image link")
  .optional()
  .default("");

export const userProfileFields = {
  fullName: z.string().trim().min(2, "Enter the full name").max(100),
  phone: optionalText(30),
  designation: optionalText(80),
  department: optionalText(80),
};

export const createUserSchema = z.object({
  ...userProfileFields,
  email: z.email("Enter a valid email").trim().toLowerCase(),
  roleId: z.string().min(1, "Choose a role"),
  photoURL: photoURLSchema,
  password: passwordSchema,
  permissionOverrides: permissionMapSchema.optional(),
});
export type CreateUserInput = z.input<typeof createUserSchema>;

export const updateUserSchema = z.object({
  ...userProfileFields,
  roleId: z.string().min(1, "Choose a role"),
  photoURL: photoURLSchema,
  /** Full override map; replaces the existing one. */
  permissionOverrides: permissionMapSchema,
});
export type UpdateUserInput = z.input<typeof updateUserSchema>;

export const setStatusSchema = z.object({ status: z.enum(["active", "disabled"]) });

export const resetPasswordSchema = z.object({ password: passwordSchema });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords don't match",
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ["newPassword"],
    message: "Choose a different password from the current one",
  });

export const profileSchema = z.object({
  fullName: userProfileFields.fullName,
  photoURL: photoURLSchema,
});
