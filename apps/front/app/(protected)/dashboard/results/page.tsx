import { ResultsPageShell } from "@/features/results/components/results-page-shell";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Resultados",
};

export default function ResultsPage() {
  return <ResultsPageShell />;
}
