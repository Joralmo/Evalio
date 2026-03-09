import { ScanReviewPageShell } from "@/features/scans/components/scan-review-page-shell";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Revisión manual de capturas",
};

export default async function ExamScanReviewPage({
  params,
}: Readonly<{
  params: Promise<{
    id: string;
  }>;
}>) {
  const { id } = await params;

  return <ScanReviewPageShell examId={id} />;
}
