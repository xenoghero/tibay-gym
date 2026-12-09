import type { Metadata } from "next";
import { CheckInFlow } from "@/components/checkin/checkin-flow";

export const metadata: Metadata = {
  title: "Create account — Tibay Gym",
  description: "Create your Tibay Gym profile before your first visit. No payment required.",
};

export default function RegisterPage() {
  return <CheckInFlow registrationIntent registrationOnly />;
}
