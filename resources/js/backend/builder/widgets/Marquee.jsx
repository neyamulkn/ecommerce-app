import { useEffect, useRef, useState } from "react";

import DynamicIcon from "@backend/helpers/DynamicIcon";

import FrontendLink from "@frontend/components/navigation/FrontendLink";

import { resolveActiveDevice, resolveResponsiveValue } from "./helpers/useInlineStyle";
import "./helpers/Marquee.css";

const text = (value) => String(value ?? "").trim();
const bounded = (value, fallback, min, max) => {
    const number = Number(value ?? fallback);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

export default function Marquee({ data = {}, settings = {}, deviceType, isPreview }) {
    const viewportRef = useRef(null);
    const groupRef = useRef(null);
    const [groupCopies, setGroupCopies] = useState(1);
    const design = settings.marquee || {};
    const device = resolveActiveDevice(deviceType);
    const responsive = (key, fallback) => resolveResponsiveValue(design[key], device, fallback);
    const position = responsive("mediaPosition", "left");
    const alignment = responsive("mediaAlignment", "center");
    const mediaSize = bounded(responsive("mediaSize", 50), 50, 12, 240);
    const items = (Array.isArray(data.items) ? data.items : [])
        .map((item) => {
            const media = item?.media || {};
            const source = media.imageSource || "url";
            return {
                label: text(item?.label),
                image: source === "url" || source === "upload" ? text(media.image) : "",
                icon: source === "icon" ? text(media.image) : "",
                alt: text(item?.alt),
                link: text(item?.link),
            };
        })
        .filter((item) => item.image || item.icon || item.label);

    useEffect(() => {
        const viewport = viewportRef.current;
        if (!viewport) return undefined;
        const group = groupRef.current;
        if (!group) return undefined;
        const update = () => {
            const groupWidth = group.getBoundingClientRect().width;
            if (groupWidth > 0) {
                setGroupCopies(Math.max(1, Math.ceil(viewport.clientWidth / groupWidth)));
            }
        };
        update();
        if ("ResizeObserver" in window) {
            const observer = new ResizeObserver(update);
            observer.observe(viewport);
            observer.observe(group);
            return () => observer.disconnect();
        }
        window.addEventListener("resize", update);
        return () => window.removeEventListener("resize", update);
    }, [items.length]);

    if (!items.length && !text(data.title)) {
        return isPreview === false ? (
            <div className="flex min-h-28 items-center justify-center rounded border border-dashed border-gray-300 bg-gray-50 px-5 text-center text-sm text-gray-500">
                Marquee — add an image, icon or label from Content → Items.
            </div>
        ) : null;
    }

    return (
        <section
            className={`builder-marquee${design.pauseOnHover !== false ? " builder-marquee--pause" : ""}${design.grayscale ? " builder-marquee--grayscale" : ""}`}
            style={{
                "--marquee-media-size": `${mediaSize}px`,
                "--marquee-item-gap": `${bounded(responsive("itemGap", 60), 60, 0, 240)}px`,
                "--marquee-item-border-style": ["solid", "dashed", "dotted"].includes(
                    design.itemBorderStyle
                )
                    ? design.itemBorderStyle
                    : "none",
                "--marquee-item-border-width": `${bounded(design.itemBorderWidth, 1, 0, 10)}px`,
                "--marquee-item-border-color": design.itemBorderColor || "#e5e7eb",
                "--marquee-item-border-radius": `${bounded(design.itemBorderRadius, 0, 0, 999)}px`,
                "--marquee-item-padding-x": `${bounded(responsive("itemPaddingX", 0), 0, 0, 100)}px`,
                "--marquee-item-padding-y": `${bounded(responsive("itemPaddingY", 0), 0, 0, 100)}px`,
                "--marquee-item-width": responsive("itemWidth", 0) > 0 ? `${bounded(responsive("itemWidth", 0), 0, 0, 400)}px` : "auto",
                "--marquee-item-height": responsive("itemHeight", 0) > 0 ? `${bounded(responsive("itemHeight", 0), 0, 0, 240)}px` : "auto",
                "--marquee-media-width": responsive("mediaWidth", 0) > 0 ? `${bounded(responsive("mediaWidth", 0), 0, 0, 300)}px` : "auto",
                "--marquee-media-height": responsive("mediaWidth", 0) > 0 ? "auto" : "var(--marquee-media-size)",
                "--marquee-content-gap": `${bounded(responsive("contentGap", 12), 12, 0, 80)}px`,
                "--marquee-duration": `${bounded(design.duration, 30, 5, 120)}s`,
                "--marquee-direction": design.direction === "right" ? "reverse" : "normal",
                "--marquee-label-size": `${bounded(responsive("labelSize", 16), 16, 8, 72)}px`,
                "--marquee-label-weight": bounded(design.labelWeight, 500, 100, 900),
                "--marquee-label-color": design.labelColor || "#050505",
                "--marquee-icon-color": design.iconColor || "#050505",
                "--marquee-media-alignment":
                    { left: "flex-start", center: "center", right: "flex-end" }[alignment] ||
                    "center",
            }}
        >
            {text(data.title) ? (
                <h2
                    className="text-xl font-medium"
                    style={{
                        color: design.titleColor || "#050505",
                        fontSize: `${bounded(responsive("titleSize", 20), 20, 12, 72)}px`,
                        textAlign: responsive("titleAlign", "center"),
                        marginBottom: `${bounded(responsive("titleGap", 32), 32, 0, 120)}px`,
                    }}
                >
                    {data.title}
                </h2>
            ) : null}
            {items.length ? (
                <div ref={viewportRef} className="builder-marquee__viewport">
                    <div className="builder-marquee__track">
                        {Array.from({ length: groupCopies * 2 }, (_, groupIndex) => (
                            <div
                                key={groupIndex}
                                ref={groupIndex === 0 ? groupRef : undefined}
                                className="builder-marquee__group"
                                aria-hidden={groupIndex > 0 || undefined}
                            >
                                {items.map((item, index) => {
                                    const content = (
                                        <>
                                            {item.image ? (
                                                <img
                                                    className="builder-marquee__media"
                                                    src={item.image}
                                                    alt={item.label ? "" : item.alt}
                                                    loading="lazy"
                                                />
                                            ) : null}
                                            {item.icon ? (
                                                <span
                                                    className="builder-marquee__media builder-marquee__icon"
                                                    role={
                                                        item.label || !item.alt ? undefined : "img"
                                                    }
                                                    aria-label={
                                                        item.label
                                                            ? undefined
                                                            : item.alt || undefined
                                                    }
                                                    aria-hidden={
                                                        item.label || !item.alt ? true : undefined
                                                    }
                                                >
                                                    <DynamicIcon
                                                        name={item.icon}
                                                        size={mediaSize}
                                                    />
                                                </span>
                                            ) : null}
                                            {item.label ? (
                                                <span className="builder-marquee__label">
                                                    {item.label}
                                                </span>
                                            ) : null}
                                        </>
                                    );
                                    const props = {
                                        className: "builder-marquee__item",
                                        "data-media-position": [
                                            "left",
                                            "right",
                                            "top",
                                            "bottom",
                                        ].includes(position)
                                            ? position
                                            : "left",
                                    };
                                    return item.link ? (
                                        <FrontendLink
                                            key={index}
                                            href={item.link}
                                            title={item.label || item.alt || undefined}
                                            tabIndex={groupIndex > 0 ? -1 : undefined}
                                            {...props}
                                        >
                                            {content}
                                        </FrontendLink>
                                    ) : (
                                        <div key={index} {...props}>
                                            {content}
                                        </div>
                                    );
                                })}
                            </div>
                        ))}
                    </div>
                </div>
            ) : null}
        </section>
    );
}
