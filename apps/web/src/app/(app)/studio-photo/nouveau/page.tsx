import type { Metadata } from "next";
import { EditorPage } from "@/features/studio/components/editor-page";

export const metadata: Metadata = { title: "Nouveau visuel" };

export default async function NewVisualPage({ searchParams }: { searchParams: Promise<{ photo?: string }> }) {
  const { photo } = await searchParams;
  return <EditorPage photoId={photo} />;
}
