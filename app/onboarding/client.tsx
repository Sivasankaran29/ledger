"use client";
import ProfileWizard from "@/components/ProfileWizard";
export default function OnboardingClient({ name }: { name: string }) {
  return <ProfileWizard initial={{ fullName: name }} onDone={() => { window.location.href = "/"; }} />;
}
