/** Shapes shared by the Worker API and the React front end. Prices are integers in kobo. */
export type Service = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  /** Typical length in minutes, if the business wants to show it. */
  durationMinutes: number | null;
  /** Starting price in kobo ("from ₦…"); null when the price isn't shown. */
  priceFromKobo: number | null;
  /** Owner-uploaded photo, e.g. "/api/photos/<key>"; null shows no photo. */
  imageUrl: string | null;
};

export type PageMeta = { page: number; pageSize: number; total: number; totalPages: number };

export type ApiSuccess<T, M = undefined> = { success: true; data: T; meta?: M };
export type ApiFailure = { success: false; error: { code: string; message: string; details?: unknown } };

/** What the visitor gets back after sending an enquiry. No personal data is echoed back. */
export type EnquiryReceipt = { reference: string; serviceName: string | null };
