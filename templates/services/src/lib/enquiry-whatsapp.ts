import type { EnquiryReceipt } from "@shared/api-types";
import { TIME_OF_DAY_LABEL, type Enquiry } from "@shared/enquiry";
import { siteConfig } from "@shared/site-config";

/** The WhatsApp message a visitor can send after the form, so the business sees it at once. */
export function enquiryWhatsappText(receipt: EnquiryReceipt, enquiry: Enquiry): string {
  const lines = [`Hello ${siteConfig.businessName}, I just sent a request on your website (ref ${receipt.reference}).`];
  if (receipt.serviceName) lines.push(`Service: ${receipt.serviceName}`);
  if (enquiry.preferredDate) {
    const when = new Date(`${enquiry.preferredDate}T12:00:00Z`).toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "short" });
    lines.push(`Preferred: ${when}${enquiry.timeOfDay ? `, ${TIME_OF_DAY_LABEL[enquiry.timeOfDay].toLowerCase()}` : ""}`);
  }
  lines.push(`Name: ${enquiry.name}`);
  return lines.join("\n");
}
