import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findNavItem } from "@/config/navigation";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

const item = findNavItem("/entreprise");

export const metadata: Metadata = { title: item?.title };

export default function Page() {
  if (!item) notFound();
  return <ModulePlaceholder item={item} />;
}
