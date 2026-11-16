import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import Board from "./Board";

export const metadata: Metadata = { title: "Project board" };

export default function BoardPage() {
  return (
    <>
      <PageHeader code="SEC-07.4 // Board" title="Project board" subtitle="PMO/pipeline.md live · summary against rows · in line with git?" />
      <Board />
    </>
  );
}
