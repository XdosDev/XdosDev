import { z } from "zod";

/**
 * Checkout input, shared by the React form and the Worker API so both validate the same way.
 * Prices are never part of the input: the server reads them from the products table.
 */
export const MAX_CART_LINES = 50;
export const MAX_QUANTITY = 99;

export const cartLineSchema = z.object({
  productId: z.string().trim().min(1).max(64),
  quantity: z.number().int().min(1, "Quantity must be at least 1.").max(MAX_QUANTITY, `Quantity can't be more than ${MAX_QUANTITY}.`),
});

export const cartSchema = z
  .array(cartLineSchema)
  .min(1, "Your cart is empty.")
  .max(MAX_CART_LINES, `A cart can hold at most ${MAX_CART_LINES} different items.`)
  .refine((lines) => new Set(lines.map((l) => l.productId)).size === lines.length, "Each product can appear only once.");

/** Nigerian mobile number in local (0803…) or international (+234803… / 234803…) form. */
export const nigerianPhoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s()-]/g, ""))
  .refine((v) => /^(?:\+?234|0)[789][01]\d{8}$/.test(v), "Enter a Nigerian mobile number, e.g. 0803 123 4567.")
  .transform((v) => `+234${v.replace(/^(?:\+?234|0)/, "")}`);

export const customerSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name.").max(80, "Name is too long."),
  phone: nigerianPhoneSchema,
  email: z.string().trim().toLowerCase().email("Enter a valid email address — Paystack sends your receipt there.").max(120),
  address: z.string().trim().min(10, "Enter your delivery address, with area and city.").max(300, "Address is too long."),
  note: z.string().trim().max(500, "Keep the note under 500 characters.").optional(),
});

export const checkoutSchema = z.object({
  items: cartSchema,
  customer: customerSchema,
  /** The customer agreed to the privacy notice (NDPA 2023 transparency requirement). */
  acceptedPrivacy: z.literal(true, { message: "Please confirm you've read the privacy notice." }),
});

export type CartLineInput = z.infer<typeof cartLineSchema>;
export type CheckoutInput = z.input<typeof checkoutSchema>;
export type CustomerInput = z.input<typeof customerSchema>;

/** Order references are random and unguessable: they are the only key to an order's public page. */
export const orderReferenceSchema = z.string().regex(/^ord_[A-Za-z0-9]{20}$/, "Invalid order reference.");
