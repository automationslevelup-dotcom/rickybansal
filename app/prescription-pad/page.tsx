import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_NAME, verifyToken } from "@/lib/auth";
import { PrescriptionPad } from "../components/prescription/PrescriptionModule";

export const metadata: Metadata = {
  title: "Prescription Pad — Vedic Divine Astro",
  robots: { index: false, follow: false },
};

export default async function PrescriptionPadPage() {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!verifyToken(token)) redirect("/rx-login?next=/prescription-pad");
  return <PrescriptionPad />;
}
