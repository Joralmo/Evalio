import { CoursesPageShell } from "@/features/courses/components/courses-page-shell";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Cursos",
};

export default function CoursesPage() {
  return <CoursesPageShell />;
}
