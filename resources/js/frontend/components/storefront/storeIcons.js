import {
    Backpack, BadgeCheck, BadgePercent, Car, Clock3, Coffee, CreditCard, Dumbbell, Flame, Gamepad2, Gift, Headphones,
    Headset, Laptop, LayoutGrid, Lock, NotebookPen, Package, Percent, RotateCcw, ShieldCheck, Shirt, ShoppingBag, Smartphone,
    Sofa, Sparkles, Star, Store, Tag, Ticket, ToyBrick, TrendingUp, Truck, Warehouse, Watch, Wrench, Zap,
} from 'lucide-react';

/**
 * The icons storefront content can name (category icons, feature lists, promo strips). A small fixed set keeps
 * the storefront bundle light; an unknown name falls back to a tag.
 */
const STORE_ICONS = {
    Backpack, BadgeCheck, BadgePercent, Car, Clock3, Coffee, CreditCard, Dumbbell, Flame, Gamepad2, Gift, Headphones,
    Headset, Laptop, LayoutGrid, Lock, NotebookPen, Package, Percent, RotateCcw, ShieldCheck, Shirt, ShoppingBag, Smartphone,
    Sofa, Sparkles, Star, Store, Tag, Ticket, ToyBrick, TrendingUp, Truck, Warehouse, Watch, Wrench, Zap,
};

export const STORE_ICON_NAMES = Object.keys(STORE_ICONS);

export function storeIcon(name) {
    return STORE_ICONS[name] || Tag;
}
