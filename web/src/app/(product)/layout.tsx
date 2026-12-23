import type { ReactNode } from "react";
import { ProductRoot } from "@/components/product-root";

export default function ProductLayout({ children }: { children: ReactNode }) {
  return <ProductRoot>{children}</ProductRoot>;
}
