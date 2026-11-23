"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

function Progress({ className, value = 0, ...props }: Omit<React.ComponentProps<"div">, "value"> & { value?: number | null }) {
  const progress = Number.isFinite(value) ? Math.min(100, Math.max(0, value ?? 0)) : 0;
  return <div data-slot="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)} className={cn("relative h-2 w-full overflow-hidden rounded-full bg-primary/10", className)} {...props}>
    <div data-slot="progress-indicator" className="h-full w-full flex-1 rounded-full bg-primary transition-transform duration-500 motion-reduce:transition-none" style={{ transform: `translateX(-${100 - progress}%)` }} />
  </div>;
}
export { Progress };
