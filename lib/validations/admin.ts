import {
  emailSchema,
  paginationQuerySchema,
  passwordSchema,
  phoneSchema,
} from "@/lib/validations/common";
import { ASSIGNABLE_PERMISSIONS } from "@/constants/permissions";
import { AdminRole, Permission } from "@prisma/client";
import { z } from "zod";

const adminRoleSchema = z.nativeEnum(AdminRole);
const assignablePermissionSchema = z.enum(
  ASSIGNABLE_PERMISSIONS as [Permission, ...Permission[]],
);

function rejectManageAdminsPermission(
  permissions: Permission[] | undefined,
  ctx: z.RefinementCtx,
) {
  if (permissions?.includes(Permission.MANAGE_ADMINS)) {
    ctx.addIssue({
      code: "custom",
      message: "Only super admins can manage admin accounts",
      path: ["permissions"],
    });
  }
}

export const createAdminSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
    email: emailSchema,
    phoneNumber: phoneSchema,
    password: passwordSchema,
    permissions: z.array(assignablePermissionSchema).min(1, "Select at least one permission"),
    isActive: z.boolean().default(true),
    profileImageUrl: z.string().url().optional().nullable(),
    profileImagePublicId: z.string().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    rejectManageAdminsPermission(data.permissions, ctx);
  });

export const updateAdminSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    email: emailSchema.optional(),
    phoneNumber: phoneSchema.optional(),
    password: passwordSchema.optional(),
    permissions: z.array(assignablePermissionSchema).optional(),
    isActive: z.boolean().optional(),
    profileImageUrl: z.string().url().optional().nullable(),
    profileImagePublicId: z.string().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.permissions && data.permissions.length === 0) {
      ctx.addIssue({
        code: "custom",
        message: "Regular admins must have at least one permission",
        path: ["permissions"],
      });
    }
    rejectManageAdminsPermission(data.permissions, ctx);
  });

export const listAdminsQuerySchema = paginationQuerySchema.extend({
  role: adminRoleSchema.optional(),
  isActive: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === "true")),
});

export type CreateAdminInput = z.infer<typeof createAdminSchema>;
export type UpdateAdminInput = z.infer<typeof updateAdminSchema>;
export type ListAdminsQuery = z.infer<typeof listAdminsQuerySchema>;

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
    email: emailSchema,
    phoneNumber: phoneSchema,
    currentPassword: z.string().optional(),
    password: z.union([passwordSchema, z.literal("")]).optional(),
    profileImageUrl: z.string().url().optional().nullable(),
    profileImagePublicId: z.string().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.password && data.password.length > 0 && !data.currentPassword) {
      ctx.addIssue({
        code: "custom",
        message: "Current password is required to set a new password",
        path: ["currentPassword"],
      });
    }
  });

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
