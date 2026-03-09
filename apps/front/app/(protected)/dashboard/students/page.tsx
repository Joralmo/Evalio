import { StudentsPageShell } from "@/features/students/components/students-page-shell";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Estudiantes",
};

export default function StudentsPage() {
  return <StudentsPageShell />;
}
