"use client";

import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { motion } from "framer-motion";
import { PanelLeftIcon } from "lucide-react";
import * as React from "react";

import { useIsMobile } from "@/backend/hooks/use-mobile";
import { cn } from "@/backend/lib/utils";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

import { Input } from "./input";

/* ─────────────────────────────────────────────
   DESIGN TOKENS  — edit these to retheme
───────────────────────────────────────────── */
const SIDEBAR_COOKIE_NAME = "sidebar_state";
const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;
const SIDEBAR_WIDTH = "17rem";
const SIDEBAR_WIDTH_MOBILE = "18rem";
const SIDEBAR_WIDTH_ICON = "3.2rem";
// Floating panel: the same 17rem panel (4.75rem with icons only) plus the 1.25rem gap to the page edge.
// Plain rem values, so the width can animate between them.
const SIDEBAR_WIDTH_FLOATING = "18.25rem";
const SIDEBAR_WIDTH_ICON_FLOATING = "6rem";
const SIDEBAR_KEYBOARD_SHORTCUT = "b";

// Smooth spring used everywhere
const SPRING = { type: "spring", stiffness: 380, damping: 32 };
// Width tween for the sidebar shell
const WIDTH_TRANSITION = { duration: 0.32, ease: [0.32, 0.72, 0, 1] };

/* ─────────────────────────────────────────────
   CONTEXT
───────────────────────────────────────────── */
const SidebarContext = React.createContext(null);

function useSidebar() {
    const context = React.useContext(SidebarContext);
    if (!context) throw new Error("useSidebar must be used within a SidebarProvider.");
    return context;
}

/* ─────────────────────────────────────────────
   PROVIDER  (unchanged API)
───────────────────────────────────────────── */
function SidebarProvider({
    defaultOpen = true,
    open: openProp,
    onOpenChange: setOpenProp,
    className,
    style,
    children,
    ...props
}) {
    const isMobile = useIsMobile();
    const [openMobile, setOpenMobile] = React.useState(false);
    const [_open, _setOpen] = React.useState(defaultOpen);
    const open = openProp ?? _open;

    const setOpen = React.useCallback(
        (value) => {
            const openState = typeof value === "function" ? value(open) : value;
            if (setOpenProp) setOpenProp(openState);
            else _setOpen(openState);
            document.cookie = `${SIDEBAR_COOKIE_NAME}=${openState}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}`;
        },
        [setOpenProp, open]
    );

    const toggleSidebar = React.useCallback(
        () => (isMobile ? setOpenMobile((o) => !o) : setOpen((o) => !o)),
        [isMobile, setOpen]
    );

    React.useEffect(() => {
        const handle = (e) => {
            if (e.key === SIDEBAR_KEYBOARD_SHORTCUT && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                toggleSidebar();
            }
        };
        window.addEventListener("keydown", handle);
        return () => window.removeEventListener("keydown", handle);
    }, [toggleSidebar]);

    const state = open ? "expanded" : "collapsed";

    const contextValue = React.useMemo(
        () => ({ state, open, setOpen, isMobile, openMobile, setOpenMobile, toggleSidebar }),
        [state, open, setOpen, isMobile, openMobile, setOpenMobile, toggleSidebar]
    );

    return (
        <SidebarContext.Provider value={contextValue}>
            <TooltipProvider delayDuration={0}>
                <div
                    data-slot="sidebar-wrapper"
                    style={{
                        "--sidebar-width": SIDEBAR_WIDTH,
                        "--sidebar-width-icon": SIDEBAR_WIDTH_ICON,
                        ...style,
                    }}
                    className={cn(
                        "group/sidebar-wrapper has-data-[variant=inset]:bg-sidebar flex min-h-svh w-full",
                        className
                    )}
                    {...props}
                >
                    {children}
                </div>
            </TooltipProvider>
        </SidebarContext.Provider>
    );
}

/* ─────────────────────────────────────────────
   SIDEBAR SHELL  — animated width
───────────────────────────────────────────── */
function Sidebar({
    side = "left",
    variant = "sidebar",
    collapsible = "offcanvas",
    className,
    children,
    ...props
}) {
    const { isMobile, state, openMobile, setOpenMobile } = useSidebar();
    const isFloating = variant === "floating";
    const expandedWidth = isFloating ? SIDEBAR_WIDTH_FLOATING : SIDEBAR_WIDTH;

    if (collapsible === "none") {
        return (
            <div
                data-slot="sidebar"
                className={cn(
                    "bg-sidebar text-sidebar-foreground flex h-full w-(--sidebar-width) flex-col",
                    className
                )}
                {...props}
            >
                {children}
            </div>
        );
    }

    if (isMobile) {
        return (
            <Sheet open={openMobile} onOpenChange={setOpenMobile} {...props}>
                <SheetContent
                    data-sidebar="sidebar"
                    data-slot="sidebar"
                    data-mobile="true"
                    className="bg-sidebar text-sidebar-foreground w-(--sidebar-width) p-0 [&>button]:hidden"
                    style={{ "--sidebar-width": SIDEBAR_WIDTH_MOBILE }}
                    side={side}
                >
                    <SheetHeader className="sr-only">
                        <SheetTitle>Sidebar</SheetTitle>
                        <SheetDescription>Displays the mobile sidebar.</SheetDescription>
                    </SheetHeader>
                    <div className="flex h-full w-full flex-col">{children}</div>
                </SheetContent>
            </Sheet>
        );
    }

    return (
        <div
            className="group peer text-sidebar-foreground hidden md:block "
            data-state={state}
            data-collapsible={state === "collapsed" ? collapsible : ""}
            data-variant={variant}
            data-side={side}
            data-slot="sidebar"
        >
            {/* Gap spacer — animated */}
            <motion.div
                data-slot="sidebar-gap"
                animate={{
                    width:
                        state === "collapsed" && collapsible === "offcanvas"
                            ? "0px"
                            : state === "collapsed" && collapsible === "icon"
                              ? isFloating
                                  ? SIDEBAR_WIDTH_ICON_FLOATING
                                  : variant === "inset"
                                    ? `calc(${SIDEBAR_WIDTH_ICON} + 1rem)`
                                    : SIDEBAR_WIDTH_ICON
                              : expandedWidth,
                }}
                transition={WIDTH_TRANSITION}
                className="relative bg-transparent"
            />

            {/* Actual sidebar container — animated */}
            <motion.div
                data-slot="sidebar-container"
                animate={{
                    width:
                        state === "collapsed" && collapsible === "icon"
                            ? isFloating
                                ? SIDEBAR_WIDTH_ICON_FLOATING
                                : variant === "inset"
                                  ? `calc(${SIDEBAR_WIDTH_ICON} + 1rem + 2px)`
                                  : SIDEBAR_WIDTH_ICON
                            : expandedWidth,
                    [side === "left" ? "left" : "right"]:
                        state === "collapsed" && collapsible === "offcanvas"
                            ? `calc(${expandedWidth} * -1)`
                            : "0px",
                }}
                transition={WIDTH_TRANSITION}
                className={cn(
                    "fixed inset-y-0 z-10 hidden h-svh md:flex",
                    isFloating
                        ? "p-5 group-data-[side=left]:pr-0 group-data-[side=right]:pl-0"
                        : variant === "inset"
                          ? "p-2"
                          : cn(
                                "group-data-[side=left]:border-r group-data-[side=right]:border-l",
                                "border-primary/10"
                            ),
                    className
                )}
                {...props}
            >
                <div
                    data-sidebar="sidebar"
                    data-slot="sidebar-inner"
                    className={cn(
                        "bg-sidebar flex h-full w-full flex-col overflow-hidden",
                        isFloating
                            ? "rounded-2xl"
                            : "shadow-[inset_-1px_0_0_hsl(var(--primary)/0.08)]",
                        variant === "inset" && "rounded-xl shadow-sm"
                    )}
                >
                    {children}
                </div>
            </motion.div>
        </div>
    );
}

/* ─────────────────────────────────────────────
   TRIGGER  — smooth icon rotation
───────────────────────────────────────────── */
function SidebarTrigger({ className, onClick, ...props }) {
    const { toggleSidebar, open } = useSidebar();

    return (
        <Button
            data-sidebar="trigger"
            data-slot="sidebar-trigger"
            variant="ghost"
            size="icon"
            className={cn(
                "size-7 transition-colors hover:bg-primary/10 hover:text-primary",
                className
            )}
            onClick={(e) => {
                onClick?.(e);
                toggleSidebar();
            }}
            {...props}
        >
            <motion.div animate={{ rotate: open ? 0 : 180 }} transition={SPRING}>
                <PanelLeftIcon className="size-4" />
            </motion.div>
            <span className="sr-only">Toggle Sidebar</span>
        </Button>
    );
}

/* ─────────────────────────────────────────────
   RAIL
───────────────────────────────────────────── */
function SidebarRail({ className, ...props }) {
    const { toggleSidebar } = useSidebar();

    return (
        <button
            data-sidebar="rail"
            data-slot="sidebar-rail"
            aria-label="Toggle Sidebar"
            tabIndex={-1}
            onClick={toggleSidebar}
            title="Toggle Sidebar"
            className={cn(
                "hover:after:bg-primary/30 absolute inset-y-0 z-20 hidden w-4 -translate-x-1/2 transition-all ease-linear",
                "group-data-[side=left]:-right-4 group-data-[side=right]:left-0",
                "after:absolute after:inset-y-0 after:left-1/2 after:w-px sm:flex",
                "in-data-[side=left]:cursor-w-resize in-data-[side=right]:cursor-e-resize",
                className
            )}
            {...props}
        />
    );
}

/* ─────────────────────────────────────────────
   INSET
───────────────────────────────────────────── */
function SidebarInset({ className, ...props }) {
    return (
        <main
            data-slot="sidebar-inset"
            className={cn(
                "bg-background relative flex w-full flex-1 flex-col",
                "md:peer-data-[variant=inset]:m-2 md:peer-data-[variant=inset]:ml-0",
                "md:peer-data-[variant=inset]:rounded-xl md:peer-data-[variant=inset]:shadow-sm",
                className
            )}
            {...props}
        />
    );
}

/* ─────────────────────────────────────────────
   INPUT
───────────────────────────────────────────── */
function SidebarInput({ className, ...props }) {
    return (
        <Input
            data-slot="sidebar-input"
            data-sidebar="input"
            className={cn(
                "bg-background/60 h-8 w-full shadow-none",
                "border-primary/20 focus-visible:border-primary/50 focus-visible:ring-primary/20",
                "transition-colors duration-200",
                className
            )}
            {...props}
        />
    );
}

/* ─────────────────────────────────────────────
   HEADER / FOOTER  — fade labels on collapse
───────────────────────────────────────────── */
function SidebarHeader({ className, ...props }) {
    return (
        <div
            data-slot="sidebar-header"
            data-sidebar="header"
            className={cn("flex flex-col gap-2 p-2", className)}
            {...props}
        />
    );
}

function SidebarFooter({ className, ...props }) {
    return (
        <div
            data-slot="sidebar-footer"
            data-sidebar="footer"
            className={cn("flex flex-col gap-2 p-2", className)}
            {...props}
        />
    );
}

/* ─────────────────────────────────────────────
   SEPARATOR
───────────────────────────────────────────── */
function SidebarSeparator({ className, ...props }) {
    return (
        <Separator
            data-slot="sidebar-separator"
            data-sidebar="separator"
            className={cn("bg-primary/10 mx-2 w-auto", className)}
            {...props}
        />
    );
}

/* ─────────────────────────────────────────────
   CONTENT
───────────────────────────────────────────── */
function SidebarContent({ className, ...props }) {
    return (
        <div
            data-slot="sidebar-content"
            data-sidebar="content"
            className={cn(
                "flex min-h-0 flex-1 flex-col gap-2 overflow-auto group-data-[collapsible=icon]:overflow-hidden",
                className
            )}
            {...props}
        />
    );
}

/* ─────────────────────────────────────────────
   GROUP
───────────────────────────────────────────── */
function SidebarGroup({ className, ...props }) {
    return (
        <div
            data-slot="sidebar-group"
            data-sidebar="group"
            className={cn("relative flex w-full min-w-0 flex-col", className)}
            {...props}
        />
    );
}

/* ─────────────────────────────────────────────
   GROUP LABEL  — animated fade + slide
───────────────────────────────────────────── */
function SidebarGroupLabel({ className, asChild = false, children, ...props }) {
    const Comp = asChild ? Slot : "div";

    return (
        <Comp
            data-slot="sidebar-group-label"
            data-sidebar="group-label"
            className={cn(
                "ring-sidebar-ring flex h-8 shrink-0 items-center rounded-md px-2",
                "text-xs font-semibold uppercase tracking-widest",
                "text-primary/50",
                "outline-hidden transition-[margin,opacity] duration-200 ease-linear",
                "focus-visible:ring-2 [&>svg]:size-4 [&>svg]:shrink-0",
                "group-data-[collapsible=icon]:-mt-8 group-data-[collapsible=icon]:opacity-0",
                className
            )}
            {...props}
        >
            {children}
        </Comp>
    );
}

/* ─────────────────────────────────────────────
   GROUP ACTION
───────────────────────────────────────────── */
function SidebarGroupAction({ className, asChild = false, ...props }) {
    const Comp = asChild ? Slot : "button";
    return (
        <Comp
            data-slot="sidebar-group-action"
            data-sidebar="group-action"
            className={cn(
                "text-sidebar-foreground/60 ring-sidebar-ring",
                "hover:bg-primary/10 hover:text-primary",
                "absolute top-3.5 right-3 flex aspect-square w-5 items-center justify-center",
                "rounded-md p-0 outline-hidden transition-all duration-200",
                "focus-visible:ring-2 [&>svg]:size-4 [&>svg]:shrink-0",
                "after:absolute after:-inset-2 md:after:hidden",
                "group-data-[collapsible=icon]:hidden",
                className
            )}
            {...props}
        />
    );
}

/* ─────────────────────────────────────────────
   GROUP CONTENT
───────────────────────────────────────────── */
function SidebarGroupContent({ className, ...props }) {
    return (
        <div
            data-slot="sidebar-group-content"
            data-sidebar="group-content"
            className={cn("w-full text-sm", className)}
            {...props}
        />
    );
}

/* ─────────────────────────────────────────────
   MENU / MENU ITEM
───────────────────────────────────────────── */
function SidebarMenu({ className, ...props }) {
    return (
        <ul
            data-slot="sidebar-menu"
            data-sidebar="menu"
            className={cn("flex w-full min-w-0 flex-col gap-0.5", className)}
            {...props}
        />
    );
}

function SidebarMenuItem({ className, ...props }) {
    return (
        <li
            data-slot="sidebar-menu-item"
            data-sidebar="menu-item"
            className={cn("group/menu-item relative", className)}
            {...props}
        />
    );
}

/* ─────────────────────────────────────────────
   MENU BUTTON VARIANTS  (polished)
───────────────────────────────────────────── */
const sidebarMenuButtonVariants = cva(
    [
        "peer/menu-button flex w-full items-center gap-3 overflow-hidden rounded-xl px-2.5 text-left text-sm",
        "outline-hidden ring-sidebar-ring focus-visible:ring-2",
        "transition-colors duration-300 ease-out",
        "text-sidebar-foreground/80",
        // hover
        "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        // active
        "active:scale-[0.98]",
        // disabled
        "disabled:pointer-events-none disabled:opacity-40",
        "aria-disabled:pointer-events-none aria-disabled:opacity-40",
        // data-active  — the current page: filled with the sidebar colour
        "data-[active=true]:bg-sidebar-primary data-[active=true]:text-sidebar-primary-foreground",
        "data-[active=true]:font-semibold",
        // icon-only mode
        "group-data-[collapsible=icon]:size-11! group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0!",
        "[&>span:last-child]:truncate [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:transition-colors",
    ].join(" "),
    {
        variants: {
            variant: {
                default: "",
                outline:
                    "bg-background shadow-[0_0_0_1px_hsl(var(--primary)/0.15)] hover:shadow-[0_0_0_1px_hsl(var(--primary)/0.4)]",
            },
            size: {
                default: "h-11 text-sm font-medium",
                sm: "h-7 text-xs",
                lg: "h-12 text-sm group-data-[collapsible=icon]:p-0!",
            },
        },
        defaultVariants: { variant: "default", size: "default" },
    }
);

/* ─────────────────────────────────────────────
   MENU BUTTON  — animated active indicator
───────────────────────────────────────────── */
function SidebarMenuButton({
    asChild = false,
    isActive = false,
    variant = "default",
    size = "default",
    tooltip,
    className,
    children,
    ...props
}) {
    const Comp = asChild ? Slot : "button";
    const { isMobile, state } = useSidebar();

    const button = (
        <Comp
            data-slot="sidebar-menu-button"
            data-sidebar="menu-button"
            data-size={size}
            data-active={isActive}
            className={cn(sidebarMenuButtonVariants({ variant, size }), "relative", className)}
            {...props}
        >
            {children}
        </Comp>
    );

    if (!tooltip) return button;

    if (typeof tooltip === "string") tooltip = { children: tooltip };

    return (
        <Tooltip>
            <TooltipTrigger asChild>{button}</TooltipTrigger>
            <TooltipContent
                side="right"
                align="center"
                hidden={state !== "collapsed" || isMobile}
                className="bg-popover text-popover-foreground border-primary/20 border shadow-lg"
                {...tooltip}
            />
        </Tooltip>
    );
}

/* ─────────────────────────────────────────────
   MENU ACTION
───────────────────────────────────────────── */
function SidebarMenuAction({ className, asChild = false, showOnHover = false, ...props }) {
    const Comp = asChild ? Slot : "button";
    return (
        <Comp
            data-slot="sidebar-menu-action"
            data-sidebar="menu-action"
            className={cn(
                "text-sidebar-foreground/50 ring-sidebar-ring",
                "hover:bg-primary/10 hover:text-primary",
                "peer-hover/menu-button:text-primary",
                "absolute top-1.5 right-1 flex aspect-square w-5 items-center justify-center",
                "rounded-md p-0 outline-hidden transition-all duration-200",
                "focus-visible:ring-2 [&>svg]:size-4 [&>svg]:shrink-0",
                "after:absolute after:-inset-2 md:after:hidden",
                "peer-data-[size=sm]/menu-button:top-1",
                "peer-data-[size=default]/menu-button:top-1.5",
                "peer-data-[size=lg]/menu-button:top-2.5",
                "group-data-[collapsible=icon]:hidden",
                showOnHover &&
                    "peer-data-[active=true]/menu-button:text-primary group-focus-within/menu-item:opacity-100 group-hover/menu-item:opacity-100 data-[state=open]:opacity-100 md:opacity-0",
                className
            )}
            {...props}
        />
    );
}

/* ─────────────────────────────────────────────
   MENU BADGE  — primary tinted
───────────────────────────────────────────── */
function SidebarMenuBadge({ className, ...props }) {
    return (
        <div
            data-slot="sidebar-menu-badge"
            data-sidebar="menu-badge"
            className={cn(
                "bg-primary/10 text-primary",
                "pointer-events-none absolute right-1 flex h-5 min-w-5 items-center justify-center",
                "rounded-full px-1.5 text-[10px] font-semibold tabular-nums select-none",
                "peer-data-[size=sm]/menu-button:top-1",
                "peer-data-[size=default]/menu-button:top-1.5",
                "peer-data-[size=lg]/menu-button:top-2.5",
                "group-data-[collapsible=icon]:hidden",
                "transition-colors duration-200",
                "peer-data-[active=true]/menu-button:bg-primary peer-data-[active=true]/menu-button:text-primary-foreground",
                className
            )}
            {...props}
        />
    );
}

/* ─────────────────────────────────────────────
   MENU SKELETON
───────────────────────────────────────────── */
function SidebarMenuSkeleton({ className, showIcon = false, ...props }) {
    const width = React.useMemo(() => `${Math.floor(Math.random() * 40) + 50}%`, []);

    return (
        <div
            data-slot="sidebar-menu-skeleton"
            data-sidebar="menu-skeleton"
            className={cn("flex h-11 items-center gap-3 rounded-xl px-2.5", className)}
            {...props}
        >
            {showIcon && <Skeleton className="size-7 rounded-lg bg-sidebar-foreground/10" />}
            <Skeleton
                className="h-3.5 max-w-(--skeleton-width) flex-1 rounded-full bg-sidebar-foreground/10"
                style={{ "--skeleton-width": width }}
            />
        </div>
    );
}

/* ─────────────────────────────────────────────
   SUB MENU
───────────────────────────────────────────── */
function SidebarMenuSub({ className, ...props }) {
    return (
        <ul
            data-slot="sidebar-menu-sub"
            data-sidebar="menu-sub"
            className={cn(
                "border-sidebar-foreground/12 ml-[23px] flex min-w-0 flex-col gap-0.5 border-l pt-1 pb-2 pl-4",
                "group-data-[collapsible=icon]:hidden",
                className
            )}
            {...props}
        />
    );
}

function SidebarMenuSubItem({ className, ...props }) {
    return (
        <li
            data-slot="sidebar-menu-sub-item"
            data-sidebar="menu-sub-item"
            className={cn("group/menu-sub-item relative", className)}
            {...props}
        />
    );
}

function SidebarMenuSubButton({
    asChild = false,
    size = "md",
    isActive = false,
    className,
    ...props
}) {
    const Comp = asChild ? Slot : "a";
    return (
        <Comp
            data-slot="sidebar-menu-sub-button"
            data-sidebar="menu-sub-button"
            data-size={size}
            data-active={isActive}
            className={cn(
                "ring-sidebar-ring flex h-[38px] min-w-0 items-center gap-2",
                "overflow-hidden rounded-[10px] px-2.5 font-medium outline-hidden",
                "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                "transition-colors duration-300",
                "focus-visible:ring-2",
                "disabled:pointer-events-none disabled:opacity-40",
                "aria-disabled:pointer-events-none aria-disabled:opacity-40",
                "[&>span:last-child]:truncate [&>svg]:size-4 [&>svg]:shrink-0",
                "data-[active=true]:bg-sidebar-primary data-[active=true]:text-sidebar-primary-foreground",
                "data-[active=true]:font-semibold",
                size === "sm" && "text-xs",
                size === "md" && "text-[13.5px]",
                "group-data-[collapsible=icon]:hidden",
                className
            )}
            {...props}
        />
    );
}

/* ─────────────────────────────────────────────
   EXPORTS  (identical to original)
───────────────────────────────────────────── */
export {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupAction,
    SidebarGroupContent,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarInput,
    SidebarInset,
    SidebarMenu,
    SidebarMenuAction,
    SidebarMenuBadge,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarMenuSkeleton,
    SidebarMenuSub,
    SidebarMenuSubButton,
    SidebarMenuSubItem,
    SidebarProvider,
    SidebarRail,
    SidebarSeparator,
    SidebarTrigger,
    useSidebar,
};
