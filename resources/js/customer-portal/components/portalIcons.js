import { Heart, LayoutDashboard, LifeBuoy, Luggage, Package, ShieldCheck, ShoppingBag, UserRound } from "lucide-react";

const icons = { Heart, LayoutDashboard, LifeBuoy, Luggage, Package, ShieldCheck, ShoppingBag, UserRound };

/** The icon of an account menu entry (its `icon` name), Package when unknown. */
export const portalIcon = (name) => icons[name] || Package;

export const customerInitials = (name) =>
    String(name || "Customer")
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")
        .toUpperCase();
