import type { Metadata } from "next";
import { PaymentSettings } from "@/components/projects/payment-settings";

export const metadata: Metadata = { title: "Payments" };

export default function ProjectPaymentsPage() {
  return <PaymentSettings />;
}
