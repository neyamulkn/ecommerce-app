import { ChevronLeft, ChevronRight, Minus, Plus, RotateCcw, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import VideoPlayer from '@backend/components/media/video/VideoPlayer';

const clampZoom = (value) => Math.min(3, Math.max(1, Math.round(value * 100) / 100));
const pointerDistance = (left, right) => Math.hypot(right.x - left.x, right.y - left.y);

export default function ProductMediaLightbox({ items = [], activeIndex = 0, onSelect, onClose }) {
    const [zoom, setZoom] = useState(1);
    const [dragging, setDragging] = useState(false);
    const mediaRef = useRef(null);
    const zoomRef = useRef(1);
    const interactionRef = useRef({ pointers: new Map(), drag: null, pinch: null });
    const activeItem = items[activeIndex] || null;
    const multiple = items.length > 1;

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
        document.body.style.overflow = 'hidden';

        const handleKeyDown = (event) => {
            if (event.key === 'Escape') onClose();
            if (event.key === 'ArrowLeft' && multiple) onSelect((activeIndex - 1 + items.length) % items.length);
            if (event.key === 'ArrowRight' && multiple) onSelect((activeIndex + 1) % items.length);
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [activeIndex, items.length, multiple, onClose, onSelect]);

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
        if (!media || activeItem?.type !== 'image') return undefined;

        const handleWheel = (event) => {
            event.preventDefault();
            const direction = event.deltaY < 0 ? 1 : -1;
            applyZoom(zoomRef.current + (direction * .15), event.clientX, event.clientY);
        };

        media.addEventListener('wheel', handleWheel, { passive: false });
        return () => media.removeEventListener('wheel', handleWheel);
    }, [activeItem?.type, activeIndex, applyZoom]);

    if (!activeItem) return null;

    const previous = () => onSelect((activeIndex - 1 + items.length) % items.length);
    const next = () => onSelect((activeIndex + 1) % items.length);

    const handlePointerDown = (event) => {
        if (activeItem.type !== 'image') return;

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
            interaction.pinch = { distance: pointerDistance(left, right), zoom: zoomRef.current };
            setDragging(false);
        }
    };

    const handlePointerMove = (event) => {
        const interaction = interactionRef.current;
        if (!interaction.pointers.has(event.pointerId)) return;

        interaction.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (interaction.pointers.size >= 2 && interaction.pinch) {
            const [left, right] = [...interaction.pointers.values()];
            const distance = pointerDistance(left, right);
            const centerX = (left.x + right.x) / 2;
            const centerY = (left.y + right.y) / 2;
            applyZoom(interaction.pinch.zoom * (distance / Math.max(1, interaction.pinch.distance)), centerX, centerY);
            return;
        }

        if (interaction.drag?.pointerId === event.pointerId && zoomRef.current > 1) {
            const media = event.currentTarget;
            media.scrollLeft = interaction.drag.left - (event.clientX - interaction.drag.x);
            media.scrollTop = interaction.drag.top - (event.clientY - interaction.drag.y);
        }
    };

    const handlePointerEnd = (event) => {
        const interaction = interactionRef.current;
        interaction.pointers.delete(event.pointerId);
        interaction.pinch = null;
        try { event.currentTarget.releasePointerCapture?.(event.pointerId); } catch { /* Pointer capture may already be released. */ }

        const remaining = [...interaction.pointers.entries()];
        if (remaining.length === 1 && zoomRef.current > 1) {
            const [pointerId, pointer] = remaining[0];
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

    const handleDoubleClick = (event) => applyZoom(zoomRef.current > 1 ? 1 : 2, event.clientX, event.clientY);

    return createPortal(
        <div className="bs-media-lightbox" role="dialog" aria-modal="true" aria-label={`${activeItem.title} media preview`} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
            <div className="bs-media-lightbox__dialog">
                <header className="bs-media-lightbox__header">
                    <div><strong>{activeItem.title}</strong><span>{activeIndex + 1} / {items.length}</span></div>
                    <button type="button" onClick={onClose} aria-label="Close media preview"><X size={22} /></button>
                </header>

                <div className="bs-media-lightbox__stage">
                    {multiple ? <button type="button" className="bs-media-lightbox__nav is-previous" onClick={previous} aria-label="Previous media"><ChevronLeft size={27} /></button> : null}
                    <div
                        ref={mediaRef}
                        className={`bs-media-lightbox__media${activeItem.type === 'video' ? ' is-video' : ` is-image${zoom > 1 ? ' is-zoomed' : ''}${dragging ? ' is-dragging' : ''}`}`}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerEnd}
                        onPointerCancel={handlePointerEnd}
                        onDoubleClick={activeItem.type === 'image' ? handleDoubleClick : undefined}
                    >
                        {activeItem.type === 'video' ? (
                            <VideoPlayer source={activeItem.source} url={activeItem.url} title={`${activeItem.title} video`} />
                        ) : (
                            <div className="bs-media-lightbox__image-canvas" style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }}><img src={activeItem.url} alt={activeItem.alt || activeItem.title} draggable="false" /></div>
                        )}
                    </div>
                    {multiple ? <button type="button" className="bs-media-lightbox__nav is-next" onClick={next} aria-label="Next media"><ChevronRight size={27} /></button> : null}
                </div>

                <footer className="bs-media-lightbox__footer">
                    {activeItem.type === 'image' ? <div className="bs-media-lightbox__zoom-area"><div className="bs-media-lightbox__zoom" aria-label="Image zoom controls"><button type="button" disabled={zoom <= 1} onClick={() => applyZoom(zoomRef.current - .25)} aria-label="Zoom out"><Minus size={17} /></button><span>{Math.round(zoom * 100)}%</span><button type="button" disabled={zoom >= 3} onClick={() => applyZoom(zoomRef.current + .25)} aria-label="Zoom in"><Plus size={17} /></button><button type="button" disabled={zoom === 1} onClick={() => applyZoom(1)} aria-label="Reset zoom"><RotateCcw size={16} /></button></div></div> : <span className="bs-media-lightbox__hint">Use the player controls to watch the video.</span>}
                    {multiple ? <div className="bs-media-lightbox__thumbs">{items.map((item, index) => <button key={item.id} type="button" className={index === activeIndex ? 'is-active' : ''} onClick={() => onSelect(index)} aria-label={`View ${item.type} ${index + 1}`}>{item.type === 'video' ? <span>▶<small>Video</small></span> : <img src={item.thumbUrl || item.url} alt="" />}</button>)}</div> : null}
                </footer>
            </div>
        </div>,
        document.body,
    );
}
