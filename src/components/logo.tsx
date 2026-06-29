import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Theme-aware Veil wordmark. Renders both light/dark variants and toggles them
 * with the Tailwind `dark:` variant (driven by the `.dark` class on <html>),
 * so there is no theme flash and it works without client JS.
 */
export function Logo({ className, priority }: { className?: string; priority?: boolean }) {
  return (
    <span className={cn("inline-flex items-center", className)} aria-label="Veil">
      <Image
        src="/brand/veil-wordmark-light.png"
        alt="Veil"
        width={463}
        height={492}
        priority={priority}
        className="block h-full w-auto dark:hidden"
      />
      <Image
        src="/brand/veil-wordmark-dark.png"
        alt="Veil"
        width={463}
        height={492}
        priority={priority}
        className="hidden h-full w-auto dark:block"
      />
    </span>
  );
}
