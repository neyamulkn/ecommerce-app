/**
 * Product card look, set in Ecommerce settings → Product card. Shared by the storefront card and the admin preview,
 * so both always agree. Keep the keys in step with Config/settings.php ("product_card").
 */
export const DEFAULT_PRODUCT_CARD = {
    preset: "standard",
    show_discount_badge: true,
    show_wishlist: true,
    show_brand: false,
    show_rating: true,
    show_review_count: true,
    show_compare_price: true,
    show_savings: false,
    low_stock: "offers",
    show_add_to_cart: true,
    image_ratio: "square",
    image_fit: "cover",
    corners: "rounded",
    surface: "border",
    hover: "lift",
    title_lines: 2,
    button_style: "outline",
    button_text: "",
};

/** One click starting points; every option can still be changed after picking one. */
export const PRODUCT_CARD_PRESETS = {
    minimal: {
        label: "Minimal",
        description: "Picture, name and price. Clean and calm.",
        values: {
            show_discount_badge: true, show_wishlist: true, show_brand: false, show_rating: false, show_review_count: false,
            show_compare_price: true, show_savings: false, low_stock: "never", show_add_to_cart: false,
            surface: "plain", hover: "zoom", corners: "rounded", title_lines: 2, button_style: "outline",
        },
    },
    standard: {
        label: "Standard",
        description: "Adds rating and an Add to cart button.",
        values: {
            show_discount_badge: true, show_wishlist: true, show_brand: false, show_rating: true, show_review_count: true,
            show_compare_price: true, show_savings: false, low_stock: "offers", show_add_to_cart: true,
            surface: "border", hover: "lift", corners: "rounded", title_lines: 2, button_style: "outline",
        },
    },
    deal: {
        label: "Deal",
        description: "Discount, savings, low stock and a bold button.",
        values: {
            show_discount_badge: true, show_wishlist: true, show_brand: true, show_rating: true, show_review_count: true,
            show_compare_price: true, show_savings: true, low_stock: "always", show_add_to_cart: true,
            surface: "shadow", hover: "lift", corners: "soft", title_lines: 2, button_style: "filled",
        },
    },
};

/** Saved settings merged over the defaults (older installs may miss newer keys). */
export const resolveProductCardSettings = (saved) => ({ ...DEFAULT_PRODUCT_CARD, ...(saved && typeof saved === "object" ? saved : {}) });
