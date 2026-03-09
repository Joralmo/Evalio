import { ExamsPageShell } from "@/features/exams/components/exams-page-shell";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Examenes",
};

export default function ExamsPage() {
  return <ExamsPageShell />;
}
