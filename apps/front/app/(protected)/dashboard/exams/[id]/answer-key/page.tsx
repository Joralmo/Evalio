import { AnswerKeyPageShell } from "@/features/exams/components/answer-key-page-shell";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Clave de respuestas",
};

export default async function ExamAnswerKeyPage({
  params,
}: Readonly<{
  params: Promise<{
    id: string;
  }>;
}>) {
  const { id } = await params;

  return <AnswerKeyPageShell examId={id} />;
}
