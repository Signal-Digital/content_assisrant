import type { Metadata } from "next";
import { EditorPage } from "@/features/studio/components/editor-page";

export const metadata: Metadata = { title: "Modifier le visuel" };

export default async function EditVisualPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditorPage projectId={id} />;
}
