"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

type SidebarContextValue = {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  animate: boolean;
};

const SidebarContext = createContext<SidebarContextValue | undefined>(undefined);

export function useSidebar(): SidebarContextValue {
  const context = useContext(SidebarContext);
  if (!context) throw new Error("useSidebar must be used within a SidebarProvider");
  return context;
}

export function SidebarProvider({
  children,
  open: openProp,
  setOpen: setOpenProp,
  animate = true,
}: {
  children: ReactNode;
  open?: boolean;
  setOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  animate?: boolean;
}) {
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = setOpenProp ?? setOpenState;
  return <SidebarContext.Provider value={{ open, setOpen, animate }}>{children}</SidebarContext.Provider>;
}

export function Sidebar({
  children,
  open,
  setOpen,
  animate,
}: {
  children: ReactNode;
  open?: boolean;
  setOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  animate?: boolean;
}) {
  return (
    <SidebarProvider open={open} setOpen={setOpen} animate={animate}>
      {children}
    </SidebarProvider>
  );
}

export function SidebarBody(props: React.ComponentProps<typeof motion.div>) {
  return (
    <>
      <DesktopSidebar {...props} />
      <MobileSidebar className={props.className as string}>{props.children as React.ReactNode}</MobileSidebar>
    </>
  );
}

export function DesktopSidebar({ className, children, ...props }: React.ComponentProps<typeof motion.div>) {
  const { open, setOpen, animate } = useSidebar();
  return (
    <motion.div
      className={cn(
        "hidden h-full w-[225px] shrink-0 flex-col bg-sidebar px-4 py-5 md:flex",
        className,
      )}
      animate={{ width: animate ? (open ? "225px" : "75px") : "225px" }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      {...props}
    >
      {children}
    </motion.div>
  );
}

export function MobileSidebar({ className, children }: { className?: string; children?: ReactNode }) {
  const { open, setOpen } = useSidebar();
  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={{ x: "-100%", opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: "-100%", opacity: 0 }}
          transition={{ duration: 0.3, ease: "easeInOut" }}
          className={cn(
            "fixed inset-0 z-[100] flex h-full w-full flex-col bg-sidebar px-6 py-8 md:hidden",
            className,
          )}
        >
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
            className="absolute right-4 top-8 flex size-9 items-center justify-center text-foreground"
          >
            <X className="size-5" />
          </button>
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export function SidebarLink({
  link,
  className,
  onClick,
  active,
}: {
  link: { label: string; href: string; icon: ReactNode };
  className?: string;
  onClick?: () => void;
  active?: boolean;
}) {
  const { open, animate } = useSidebar();
  return (
    <Link
      href={link.href}
      onClick={onClick}
      aria-label={link.label}
      aria-current={active ? "page" : undefined}
      className={cn("group/sidebar flex items-center gap-2 py-2", className)}
    >
      {link.icon}
      <motion.span
        animate={{
          display: animate ? (open ? "inline-block" : "none") : "inline-block",
          opacity: animate ? (open ? 1 : 0) : 1,
        }}
        className="whitespace-pre text-2xl transition duration-150 group-hover/sidebar:translate-x-1 md:text-sm"
      >
        {link.label}
      </motion.span>
    </Link>
  );
}
