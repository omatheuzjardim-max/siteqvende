import { cn } from "@/lib/utils";
import { ReactNode } from "react";

interface SectionProps {
  id?: string;
  className?: string;
  children: ReactNode;
  darker?: boolean;
}

export function Section({ id, className, children, darker }: SectionProps) {
  return (
    <section
      id={id}
      className={cn(
        "py-20 md:py-32 px-4 sm:px-6 lg:px-8 relative overflow-hidden",
        darker ? "bg-secondary" : "bg-background",
        className
      )}
    >
      <div className="max-w-7xl mx-auto w-full relative z-10">
        {children}
      </div>
    </section>
  );
}
