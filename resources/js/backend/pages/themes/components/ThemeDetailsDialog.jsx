import { Check, ChevronLeft, ChevronRight, ImageOff } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";

const arrowClass =
    "absolute top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border common-border-color bg-white/95 text-cPageTitle shadow-md transition hover:bg-white";

/**
 * A theme's pages before installing or activating it: the chosen page as a full-length screenshot (scrolls inside
 * the window) with every page as a thumbnail, and the theme's details beside it. Used by Installed and Store.
 * Arrows (and the ← → keys) move between pages; the thumbnail row scrolls with its own arrows.
 *
 * theme: { name, description, meta, badge, features, screenshots: [{ label, image, thumb }] }
 */
export default function ThemeDetailsDialog({ theme, onOpenChange, actions = null }) {
    const [index, setIndex] = useState(0);
    const [edges, setEdges] = useState({ left: false, right: false });
    // Set when the thumbnail row is drawn (the dialog renders it after opening), so its arrows start correct.
    const [stripNode, setStripNode] = useState(null);
    const screenshots = theme?.screenshots || [];
    const current = screenshots[index];
    const go = useCallback(
        (step) => setIndex((value) => Math.min(screenshots.length - 1, Math.max(0, value + step))),
        [screenshots.length]
    );

    // Which thumbnail-row arrows are needed: only toward thumbnails that are out of view.
    const updateEdges = useCallback(() => {
        const element = stripNode;
        if (!element) return;
        setEdges({
            left: element.scrollLeft > 4,
            right: element.scrollLeft + element.clientWidth < element.scrollWidth - 4,
        });
    }, [stripNode]);

    useEffect(() => setIndex(0), [theme]);

    useEffect(() => {
        const element = stripNode;
        if (!element) return undefined;
        updateEdges();
        const observer = new ResizeObserver(updateEdges);
        observer.observe(element);
        return () => observer.disconnect();
    }, [stripNode, updateEdges]);

    // Keep the chosen page's thumbnail in view.
    useEffect(() => {
        stripNode?.children[index]?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
    }, [index, stripNode]);

    useEffect(() => {
        if (!theme) return undefined;
        const onKey = (event) => {
            if (event.key === "ArrowRight") go(1);
            if (event.key === "ArrowLeft") go(-1);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [theme, go]);

    const scrollStrip = (direction) =>
        stripNode?.scrollBy({ left: direction * stripNode.clientWidth * 0.8, behavior: "smooth" });

    return (
        <Dialog open={!!theme} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[92vh] w-[min(1180px,calc(100vw-2rem))] max-w-none overflow-y-auto rounded-2xl p-0 sm:max-w-none">
                {theme ? (
                    <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_320px]">
                        <div className="min-w-0 border-b common-border-color bg-cGray50 p-4 lg:border-b-0 lg:border-r">
                            {current ? (
                                <div className="relative">
                                    <div className="h-[58vh] overflow-y-auto rounded-lg border common-border-color bg-white" key={current.image}>
                                        <img src={current.image} alt={`${theme.name}: ${current.label}`} className="block w-full" />
                                    </div>
                                    {index > 0 ? (
                                        <button type="button" title="Previous page" onClick={() => go(-1)} className={`${arrowClass} left-3`}>
                                            <ChevronLeft className="h-5 w-5" />
                                        </button>
                                    ) : null}
                                    {index < screenshots.length - 1 ? (
                                        <button type="button" title="Next page" onClick={() => go(1)} className={`${arrowClass} right-3`}>
                                            <ChevronRight className="h-5 w-5" />
                                        </button>
                                    ) : null}
                                </div>
                            ) : (
                                <div className="flex h-[58vh] flex-col items-center justify-center gap-2 rounded-lg border common-border-color bg-white text-sm text-cGray400">
                                    <ImageOff className="h-8 w-8" />
                                    No screenshots yet
                                </div>
                            )}

                            {screenshots.length > 1 ? (
                                <div className="relative mt-3">
                                    <div
                                        ref={setStripNode}
                                        onScroll={updateEdges}
                                        className="flex gap-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                                    >
                                        {screenshots.map((shot, shotIndex) => (
                                            <button
                                                key={shot.image}
                                                type="button"
                                                title={shot.label}
                                                onClick={() => setIndex(shotIndex)}
                                                className={`w-36 shrink-0 overflow-hidden rounded-lg border-2 bg-white text-left transition ${
                                                    shotIndex === index ? "border-primary" : "border-transparent hover:border-cGray300"
                                                }`}
                                            >
                                                <img src={shot.thumb} alt="" loading="lazy" className="aspect-[16/10] w-full object-cover object-top" />
                                                <span className="block truncate px-2 py-1 text-xs font-medium text-cPageTitle">{shot.label}</span>
                                            </button>
                                        ))}
                                    </div>
                                    {edges.left ? (
                                        <button type="button" title="Scroll pages left" onClick={() => scrollStrip(-1)} className={`${arrowClass} -left-2`}>
                                            <ChevronLeft className="h-5 w-5" />
                                        </button>
                                    ) : null}
                                    {edges.right ? (
                                        <button type="button" title="Scroll pages right" onClick={() => scrollStrip(1)} className={`${arrowClass} -right-2`}>
                                            <ChevronRight className="h-5 w-5" />
                                        </button>
                                    ) : null}
                                </div>
                            ) : null}
                        </div>

                        <div className="flex flex-col gap-4 p-5">
                            <DialogHeader className="space-y-1 text-left">
                                <DialogTitle className="text-lg">{theme.name}</DialogTitle>
                                <DialogDescription className="text-xs text-cGray400">
                                    {[theme.meta, screenshots.length ? `${screenshots.length} pages` : null].filter(Boolean).join(" · ")}
                                </DialogDescription>
                            </DialogHeader>
                            {theme.badge}
                            {theme.description ? <p className="text-sm text-cGray600">{theme.description}</p> : null}
                            {theme.features?.length ? (
                                <ul className="space-y-1.5">
                                    {theme.features.map((feature) => (
                                        <li key={feature} className="flex gap-2 text-sm text-cGray600">
                                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                                            {feature}
                                        </li>
                                    ))}
                                </ul>
                            ) : null}
                            {actions ? <div className="mt-auto flex flex-wrap gap-2 pt-2">{actions}</div> : null}
                        </div>
                    </div>
                ) : null}
            </DialogContent>
        </Dialog>
    );
}
