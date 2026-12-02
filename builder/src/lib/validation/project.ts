import { z } from "zod";

/** Sub-domains that can never be given to a customer site. */
export const RESERVED_SLUGS = new Set([
  "www", "api", "app", "admin", "builder", "mail", "email", "smtp", "ftp", "cdn", "static",
  "assets", "docs", "help", "support", "status", "blog", "dashboard", "login", "signin",
  "signup", "account", "billing", "pay", "payments", "paystack", "xdos", "xdosdev", "dev",
  "staging", "test", "preview", "ns1", "ns2",
]);

export const TEMPLATES = [
  { value: "SHOP", label: "Online shop", hint: "Product catalogue, cart, Paystack checkout, WhatsApp orders" },
  { value: "SERVICES", label: "Services business", hint: "Clinics, churches, schools — booking and enquiry form" },
] as const;

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 characters.")
  .max(40, "Use at most 40 characters.")
  .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/, "Use letters, numbers and dashes only, not at the start or end.")
  .refine((s) => !s.includes("--"), "Don't use two dashes in a row.")
  .refine((s) => !RESERVED_SLUGS.has(s), "That address is reserved. Please choose another.");

export const projectNameSchema = z
  .string()
  .trim()
  .min(2, "Business name must be at least 2 characters.")
  .max(80, "Business name must be at most 80 characters.");

export const createProjectSchema = z.object({
  name: projectNameSchema,
  slug: slugSchema,
  template: z.enum(["SHOP", "SERVICES"], { message: "Choose a template." }),
  description: z.string().trim().max(2000, "Keep the description under 2000 characters.").optional(),
});

export const updateProjectSchema = z
  .object({
    name: projectNameSchema.optional(),
    description: z.string().trim().max(2000, "Keep the description under 2000 characters.").nullable().optional(),
  })
  .refine((v) => v.name !== undefined || v.description !== undefined, "Nothing to update.");

/** Suggests an address from a business name: "Mama Ada's Kitchen" → "mama-adas-kitchen". */
export function suggestSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

export const projectListQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  scope: z.enum(["mine", "all"]).default("mine"),
});
