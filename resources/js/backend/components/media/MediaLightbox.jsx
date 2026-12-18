import { ChevronLeft, ChevronRight, Minus, Plus, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import VideoPlayer from "./video/VideoPlayer";

const clampZoom = (value) => Math.min(4, Math.max(1, Math.round(value * 100) / 100));
const pointerDistance = (left, right) => Math.hypot(right.x - left.x, right.y - left.y);

/**
 * Full-screen viewer for a mixed image/video gallery.
 * Each item accepts: id, type (image|video), url, thumbUrl, title, alt, and video source.
 */
export default function MediaLightbox({ items = [], activeIndex = 0, onSelect, onClose }) {
    const [zoom, setZoom] = useState(1);
    const [dragging, setDragging] = useState(false);
    const mediaRef = useRef(null);
    const closeButtonRef = useRef(null);
    const zoomRef = useRef(1);
    const interactionRef = useRef({ pointers: new Map(), drag: null, pinch: null });
    const activeItem = items[activeIndex] || null;
    const hasMultipleItems = items.length > 1;

    const applyZoom = useCallback((requestedZoom, clientX = null, clientY = null) => {
        const media = mediaRef.current;
        const currentZoom = zoomRef.current;
        const nextZoom = clampZoom(requestedZoom);
        if (!media || nextZoom === currentZoom) return;

        const bounds = media.getBoundingClientRect();
        const originX = clientX === null ? media.clientWidth / 2 : clientX - bounds.left;
        const originY = clientY === null ? media.clientHeight / 2 : clientY - bounds.top;
        const contentX = (media.scrollLeft + originX) / currentZoom;
        const contentY = (media.scrollTop + originY) / currentZoom;

        zoomRef.current = nextZoom;
        setZoom(nextZoom);
        window.requestAnimationFrame(() => {
            media.scrollLeft = Math.max(0, contentX * nextZoom - originX);
            media.scrollTop = Math.max(0, contentY * nextZoom - originY);
        });
    }, []);

    useEffect(() => {
        const previousOverflow = document.body.style.overflow;
        const previousFocus = document.activeElement;
        document.body.style.overflow = "hidden";
        closeButtonRef.current?.focus();

        const handleKeyDown = (event) => {
            if (event.key === "Escape") onClose();
            if (event.key === "ArrowLeft" && hasMultipleItems) {
                onSelect((activeIndex - 1 + items.length) % items.length);
            }
            if (event.key === "ArrowRight" && hasMultipleItems) {
                onSelect((activeIndex + 1) % items.length);
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener("keydown", handleKeyDown);
            previousFocus?.focus?.();
        };
    }, [activeIndex, hasMultipleItems, items.length, onClose, onSelect]);

    useEffect(() => {
        zoomRef.current = 1;
        setZoom(1);
        setDragging(false);
        interactionRef.current = { pointers: new Map(), drag: null, pinch: null };
        if (mediaRef.current) {
            mediaRef.current.scrollLeft = 0;
            mediaRef.current.scrollTop = 0;
        }
    }, [activeIndex]);

    useEffect(() => {
        const media = mediaRef.current;
        if (!media || activeItem?.type !== "image") return undefined;

        const handleWheel = (event) => {
            event.preventDefault();
            applyZoom(
                zoomRef.current + (event.deltaY < 0 ? 0.15 : -0.15),
                event.clientX,
                event.clientY
            );
        };

        media.addEventListener("wheel", handleWheel, { passive: false });
        return () => media.removeEventListener("wheel", handleWheel);
    }, [activeIndex, activeItem?.type, applyZoom]);

    if (!activeItem) return null;

    const selectPrevious = () => onSelect((activeIndex - 1 + items.length) % items.length);
    const selectNext = () => onSelect((activeIndex + 1) % items.length);

    const handlePointerDown = (event) => {
        if (activeItem.type !== "image") return;

        const interaction = interactionRef.current;
        interaction.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        event.currentTarget.setPointerCapture?.(event.pointerId);

        if (interaction.pointers.size === 1 && zoomRef.current > 1) {
            interaction.drag = {
                pointerId: event.pointerId,
                x: event.clientX,
                y: event.clientY,
                left: event.currentTarget.scrollLeft,
                top: event.currentTarget.scrollTop,
            };
            setDragging(true);
        }

        if (interaction.pointers.size === 2) {
            const [left, right] = [...interaction.pointers.values()];
            interaction.drag = null;
            interaction.pinch = {
                distance: pointerDistance(left, right),
                zoom: zoomRef.current,
            };
            setDragging(false);
        }
    };

    const handlePointerMove = (event) => {
        const interaction = interactionRef.current;
        if (!interaction.pointers.has(event.pointerId)) return;

        interaction.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (interaction.pointers.size >= 2 && interaction.pinch) {
            const [left, right] = [...interaction.pointers.values()];
            applyZoom(
                interaction.pinch.zoom *
                    (pointerDistance(left, right) / Math.max(1, interaction.pinch.distance)),
                (left.x + right.x) / 2,
                (left.y + right.y) / 2
            );
            return;
        }

        if (interaction.drag?.pointerId === event.pointerId && zoomRef.current > 1) {
            event.currentTarget.scrollLeft =
                interaction.drag.left - (event.clientX - interaction.drag.x);
            event.currentTarget.scrollTop =
                interaction.drag.top - (event.clientY - interaction.drag.y);
        }
    };

    const handlePointerEnd = (event) => {
        const interaction = interactionRef.current;
        interaction.pointers.delete(event.pointerId);
        interaction.pinch = null;
        try {
            event.currentTarget.releasePointerCapture?.(event.pointerId);
        } catch {
            // Pointer capture may already be released by the browser.
        }

        const remainingPointers = [...interaction.pointers.entries()];
        if (remainingPointers.length === 1 && zoomRef.current > 1) {
            const [pointerId, pointer] = remainingPointers[0];
            interaction.drag = {
                pointerId,
                x: pointer.x,
                y: pointer.y,
                left: event.currentTarget.scrollLeft,
                top: event.currentTarget.scrollTop,
            };
            setDragging(true);
        } else {
            interaction.drag = null;
            setDragging(false);
        }
    };

    return createPortal(
        <div
            className="fixed inset-0 z-[10000] grid text-white"
            style={{ backgroundColor: "#0b0e13", gridTemplateColumns: "minmax(0, 1fr)", gridTemplateRows: "auto minmax(0, 1fr) auto" }}
            role="dialog"
            aria-modal="true"
            aria-label={`${activeItem.title || "Media"} preview`}
        >
            <header className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3 sm:px-6">
                <div className="min-w-0">
                    <strong className="block truncate text-sm">{activeItem.title}</strong>
                    <span className="text-xs text-slate-400">
                        {activeIndex + 1} of {items.length}
                    </span>
                </div>

                <div className="flex shrink-0 items-center gap-1 sm:gap-2">
                    {activeItem.type === "image" ? (
                        <>
                            <button
                                type="button"
                                disabled={zoom <= 1}
                                onClick={() => applyZoom(zoomRef.current - 0.25)}
                                className="grid size-9 place-items-center rounded-lg transition hover:bg-white/10 disabled:opacity-30"
                                title="Zoom out"
                                aria-label="Zoom out"
                            >
                                <Minus size={17} />
                            </button>
                            <span className="min-w-12 text-center text-xs font-semibold">
                                {Math.round(zoom * 100)}%
                            </span>
                            <button
                                type="button"
                                disabled={zoom >= 4}
                                onClick={() => applyZoom(zoomRef.current + 0.25)}
                                className="grid size-9 place-items-center rounded-lg transition hover:bg-white/10 disabled:opacity-30"
                                title="Zoom in"
                                aria-label="Zoom in"
                            >
                                <Plus size={17} />
                            </button>
                            <button
                                type="button"
                                disabled={zoom === 1}
                                onClick={() => applyZoom(1)}
                                className="grid size-9 place-items-center rounded-lg transition hover:bg-white/10 disabled:opacity-30"
                                title="Reset zoom"
                                aria-label="Reset zoom"
                            >
                                <RotateCcw size={16} />
                            </button>
                            <span className="mx-1 h-6 border-l border-white/15" />
                        </>
                    ) : null}
                    <button
                        ref={closeButtonRef}
                        type="button"
                        onClick={onClose}
                        className="grid size-9 place-items-center rounded-lg transition hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-white"
                        title="Close"
                        aria-label="Close media preview"
                    >
                        <X size={20} />
                    </button>
                </div>
            </header>

            <div className="relative min-h-0">
                {hasMultipleItems ? (
                    <button
                        type="button"
                        onClick={selectPrevious}
                        className="absolute left-2 top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 transition hover:bg-white/20 sm:left-4"
                        title="Previous photo"
                        aria-label="Previous media"
                    >
                        <ChevronLeft size={24} />
                    </button>
                ) : null}
                <div
                    ref={mediaRef}
                    className={`h-full w-full overflow-auto px-4 py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:px-20 ${activeItem.type === "image" ? `touch-none select-none ${zoom > 1 ? (dragging ? "cursor-grabbing" : "cursor-grab") : "cursor-zoom-in"}` : "flex items-center justify-center"}`}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerEnd}
                    onPointerCancel={handlePointerEnd}
                    onDoubleClick={
                        activeItem.type === "image"
                            ? (event) =>
                                  applyZoom(
                                      zoomRef.current > 1 ? 1 : 2,
                                      event.clientX,
                                      event.clientY
                                  )
                            : undefined
                    }
                >
                    {activeItem.type === "video" ? (
                        <VideoPlayer
                            source={activeItem.source}
                            url={activeItem.url}
                            title={`${activeItem.title} video`}
                            className="aspect-video max-h-full w-full max-w-6xl rounded-2xl border-0 bg-black shadow-2xl"
                        />
                    ) : (
                        <div
                            className="relative min-h-full min-w-full"
                            style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }}
                        >
                            <img
                                src={activeItem.url}
                                alt={activeItem.alt || activeItem.title}
                                draggable="false"
                                className="pointer-events-none absolute inset-0 h-full w-full max-w-none select-none object-contain"
                            />
                        </div>
                    )}
                </div>
                {hasMultipleItems ? (
                    <button
                        type="button"
                        onClick={selectNext}
                        className="absolute right-2 top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 transition hover:bg-white/20 sm:right-4"
                        title="Next photo"
                        aria-label="Next media"
                    >
                        <ChevronRight size={24} />
                    </button>
                ) : null}
            </div>

            {hasMultipleItems ? (
                <footer className="flex justify-center border-t border-white/10 px-4 py-3">
                    <div className="flex max-w-full gap-2 overflow-x-auto [scrollbar-width:thin]">
                        {items.map((item, index) => (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => onSelect(index)}
                                className={`grid shrink-0 place-items-center overflow-hidden rounded-lg border-2 transition ${index === activeIndex ? "border-white" : "border-transparent opacity-60 hover:opacity-100"}`}
                                style={{ width: 72, height: 52 }}
                                title={`View ${item.type} ${index + 1}`}
                                aria-label={`View ${item.type} ${index + 1}`}
                                aria-current={index === activeIndex ? "true" : undefined}
                            >
                                {item.type === "video" ? (
                                    <span className="text-center text-blue-300">
                                        <span className="block text-lg">▶</span>
                                        <small className="text-[8px] font-bold uppercase">
                                            Video
                                        </small>
                                    </span>
                                ) : (
                                    <img
                                        src={item.thumbUrl || item.url}
                                        alt=""
                                        className="h-full w-full object-cover"
                                    />
                                )}
                            </button>
                        ))}
                    </div>
                </footer>
            ) : null}
        </div>,
        document.body
    );
}
