import * as React from "react";
import { cn } from "@/lib/utils";

export function Badge({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        "caption-4 inline-flex items-center gap-1 rounded-full border border-[#313131] bg-[#1F1F1F] px-3 py-1 text-white",
        className,
      )}
      {...props}
    />
  );
}
