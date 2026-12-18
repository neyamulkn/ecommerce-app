import { Eye, LayoutGrid, Palette, ShoppingCart, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";

import ProductCardView from "../../../../components/ProductCardView";
import { PRODUCT_CARD_PRESETS, resolveProductCardSettings } from "../../../../productCardSettings";
import { SettingCard, Toggle } from "./EcommerceSettingControls";

const SHOW_OPTIONS = [
    ["show_discount_badge", "Discount badge", "\"-30%\" on the picture when the product is on sale."],
    ["show_wishlist", "Wishlist heart", "Lets shoppers save the product for later."],
    ["show_brand", "Brand name", "Small brand label above the product name."],
    ["show_rating", "Rating stars", "Average customer rating."],
    ["show_review_count", "Review count", "Number of reviews next to the stars."],
    ["show_compare_price", "Old price", "Regular price crossed out next to the sale price."],
    ["show_savings", "\"You save\" line", "How much the shopper saves, in money."],
    ["show_add_to_cart", "Add to cart button", "Products with options show \"Select options\" instead."],
];

const LOOK_OPTIONS = [
    ["image_ratio", "Picture shape", [["square", "Square"], ["portrait", "Tall 4:5"], ["landscape", "Wide 4:3"]]],
    ["image_fit", "Picture fit", [["cover", "Fill the frame"], ["contain", "Show whole picture"]]],
    ["corners", "Corners", [["sharp", "Sharp"], ["rounded", "Rounded"], ["soft", "Extra round"]]],
    ["surface", "Card style", [["border", "Border"], ["shadow", "Shadow"], ["plain", "No frame"]]],
    ["hover", "Hover effect", [["lift", "Lift"], ["zoom", "Zoom picture"], ["none", "None"]]],
    ["title_lines", "Product name", [[1, "1 line"], [2, "2 lines"]]],
    ["button_style", "Button", [["outline", "Outline"], ["filled", "Filled"], ["icon", "Icon only"]]],
    ["low_stock", "\"Only N left\" for low stock", [["never", "Never"], ["offers", "Offer pages"], ["always", "Everywhere"]]],
];

// Shown when the store has no published products yet.
const SAMPLE_PRODUCTS = [
    { id: -1, slug: "sample-headphones", title: "Wireless Noise Cancelling Headphones", brand: "Sonix", thumbnail: "", regular_price: 129.99, sale_price: 89.99, rating_average: 4.6, reviews_count: 128, manage_stock: true, stock_quantity: 6 },
    { id: -2, slug: "sample-watch", title: "Smart Fitness Watch with Heart Rate", brand: "Pulse", thumbnail: "", regular_price: 59.99, sale_price: null, rating_average: 4.2, reviews_count: 41, manage_stock: true, stock_quantity: 40 },
    { id: -3, slug: "sample-backpack", title: "Urban Commuter Backpack", brand: "Trail", thumbnail: "", regular_price: 49.99, sale_price: 34.99, rating_average: 4.8, reviews_count: 9, manage_stock: true, stock_quantity: 3 },
];

const fill = (text, values) =>
    values ? Object.entries(values).reduce((result, [name, value]) => result.replaceAll(`{${name}}`, String(value)), text) : text;

function Choice({ label, value, options, disabled, onChange }) {
    return (
        <div className={disabled ? "opacity-60" : ""}>
            <span className="text-sm font-medium text-slate-700">{label}</span>
            <div className="mt-2 flex flex-wrap gap-1.5">
                {options.map(([optionValue, optionLabel]) => (
                    <button key={optionValue} type="button" disabled={disabled} onClick={() => onChange(optionValue)}
                        className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                            String(value) === String(optionValue)
                                ? "border-blue-600 bg-blue-600 text-white"
                                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                        }`}>
                        {optionLabel}
                    </button>
                ))}
            </div>
        </div>
    );
}

/** A few real products (best discounts first) for the preview; the public shop API is cached and cheap. */
function usePreviewProducts() {
    const [products, setProducts] = useState(SAMPLE_PRODUCTS);

    useEffect(() => {
        const controller = new AbortController();
        fetch("/api/v1/ecommerce/products?per_page=3&sort=discount", { headers: { Accept: "application/json" }, signal: controller.signal })
            .then((response) => (response.ok ? response.json() : null))
            .then((data) => data?.data?.length && setProducts(data.data))
            .catch(() => {});

        return () => controller.abort();
    }, []);

    return products;
}

function Preview({ settings }) {
    const products = usePreviewProducts();
    const [wished, setWished] = useState({});
    // Phone size: most shoppers browse on phones.
    const shown = products.slice(0, 2);

    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-3">
                <h3 className="flex items-center gap-2 font-semibold text-slate-900"><Eye size={18} /> Live preview</h3>
                <span className="text-xs font-medium text-slate-500">Phone size</span>
            </div>
            <div className="mt-4 rounded-xl bg-slate-50 p-3">
                <div className="mx-auto grid max-w-[360px] grid-cols-2 gap-2.5">
                    {shown.map((product, index) => {
                        const regular = Number(product.regular_price || 0);
                        const sale = Number(product.pricing?.unit_price ?? product.sale_price ?? 0);
                        const price = sale > 0 && sale < regular ? sale : regular;
                        const compareAt = Number(product.pricing?.compare_at_price ?? (price < regular ? regular : 0));

                        return (
                            <ProductCardView
                                key={product.id}
                                product={product}
                                settings={settings}
                                t={fill}
                                price={price}
                                compareAt={compareAt}
                                percent={compareAt > price ? Math.round(((compareAt - price) / compareAt) * 100) : 0}
                                stock={Number(product.stock_quantity || 0)}
                                showLowStock={settings.low_stock !== "never" && index === 0}
                                wished={Boolean(wished[product.id])}
                                onWish={() => setWished((current) => ({ ...current, [product.id]: !current[product.id] }))}
                                action={({ className, iconOnly }) => (
                                    <button type="button" className={className} aria-label="Add to cart">
                                        <ShoppingCart size={14} />
                                        {iconOnly ? null : settings.button_text?.trim() || "Add to Cart"}
                                    </button>
                                )}
                            />
                        );
                    })}
                </div>
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-500">
                Preview uses your products. Changes reach the shop as soon as you save; visitors need no extra loading.
                {settings.low_stock !== "never" ? " The first card shows how low stock looks." : ""}
            </p>
        </section>
    );
}

/** Ecommerce settings → Product card: presets, what the card shows and how it looks, with a live preview. */
export default function ProductCardSettings({ settings: allSettings, canEdit, updateSection }) {
    const settings = resolveProductCardSettings(allSettings.product_card);
    const set = (key, value) => {
        updateSection("product_card", key, value);
        if (key !== "preset" && key !== "button_text") updateSection("product_card", "preset", "custom");
    };
    const applyPreset = (name) => {
        Object.entries(PRODUCT_CARD_PRESETS[name].values).forEach(([key, value]) => updateSection("product_card", key, value));
        updateSection("product_card", "preset", name);
    };

    return (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="space-y-5">
                <SettingCard icon={Sparkles} title="Start from a style" description="Pick one, then fine-tune anything below.">
                    <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-1">
                        {Object.entries(PRODUCT_CARD_PRESETS).map(([name, preset]) => (
                            <button key={name} type="button" disabled={!canEdit} onClick={() => applyPreset(name)}
                                className={`rounded-xl border p-3 text-left transition disabled:opacity-60 ${
                                    settings.preset === name ? "border-blue-600 bg-blue-50 ring-1 ring-blue-600" : "border-slate-200 hover:border-slate-300"
                                }`}>
                                <strong className="block text-sm text-slate-900">{preset.label}</strong>
                                <span className="mt-1 block text-xs leading-5 text-slate-500">{preset.description}</span>
                            </button>
                        ))}
                    </div>
                    {settings.preset === "custom" ? <p className="text-xs text-slate-500">Custom: you changed options after picking a style.</p> : null}
                </SettingCard>

                <SettingCard icon={LayoutGrid} title="What the card shows" description="Fewer items make a calmer, faster-to-scan list.">
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                        {SHOW_OPTIONS.map(([key, title, note]) => (
                            <Toggle key={key} checked={Boolean(settings[key])} onChange={(value) => set(key, value)} title={title} note={note} disabled={!canEdit} />
                        ))}
                    </div>
                    {settings.show_add_to_cart ? (
                        <label className={canEdit ? "block" : "block opacity-60"}>
                            <span className="text-sm font-medium text-slate-700">Button text</span>
                            <input value={settings.button_text || ""} maxLength={30} disabled={!canEdit} placeholder="Add to Cart"
                                onChange={(event) => set("button_text", event.target.value)}
                                className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50" />
                            <span className="mt-1 block text-xs text-slate-500">Leave empty for "Add to Cart". Translate it under Settings → Languages.</span>
                        </label>
                    ) : null}
                </SettingCard>

                <SettingCard icon={Palette} title="How the card looks" description="Colours and fonts come from your theme.">
                    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                        {LOOK_OPTIONS.map(([key, label, options]) => (
                            <Choice key={key} label={label} value={settings[key]} options={options} disabled={!canEdit}
                                onChange={(value) => set(key, key === "title_lines" ? Number(value) : value)} />
                        ))}
                    </div>
                </SettingCard>
            </div>

            <div className="order-first xl:sticky xl:top-24 xl:order-none"><Preview settings={settings} /></div>
        </div>
    );
}
