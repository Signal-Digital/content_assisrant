"use client";

import { usePathname } from "next/navigation";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { allNavItems } from "@/config/navigation";

export function AppHeader() {
  const pathname = usePathname();
  const current = allNavItems.find(
    (i) => pathname === i.href || pathname.startsWith(`${i.href}/`),
  );

  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/90 px-4 backdrop-blur">
      <SidebarTrigger
        className="-ml-1"
        aria-label="Afficher ou masquer le menu"
      />
      <Separator
        orientation="vertical"
        className="mr-2 self-center data-[orientation=vertical]:h-4"
      />
      <span className="truncate text-sm font-medium">
        {pathname.startsWith("/admin")
          ? "Administration"
          : (current?.title ?? "Espace client")}
      </span>
    </header>
  );
}
