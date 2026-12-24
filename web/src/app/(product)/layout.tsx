import { ViewTransition, type ReactNode } from "react";
import { ProductRoot } from "@/components/product-root";

export default function ProductLayout({ children }: { children: ReactNode }) {
  return <ViewTransition enter="veil" exit="veil" default="none"><div className="bg-graphite"><ProductRoot>{children}</ProductRoot></div></ViewTransition>;
}
