import { useEffect, useRef, useState } from "react";

import { resolveTypographyStyle } from "./helpers/typographyStyle";
import { resolveActiveDevice, resolveResponsiveValue } from "./helpers/useInlineStyle";

/** One counter per widget; use builder columns to arrange any number of counters. */
export default function Counter({ data = {}, settings = {}, deviceType }) {
    const rootRef = useRef(null);
    const start = Number(data.start) || 0;
    const end = Number(data.end) || 0;
    const duration = Math.min(30000, Math.max(200, Number(data.duration) || 1200));
    const animate = data.animate !== false;
    const trigger = data.trigger === "load" ? "load" : "viewport";
    const decimals = Math.min(6, Math.max(0, Math.trunc(Number(data.decimals) || 0)));
    const [count, setCount] = useState(animate ? start : end);
    const design = settings.counter || {};
    const activeDevice = resolveActiveDevice(deviceType);
    const gap = resolveResponsiveValue(design.gap, activeDevice, 12);
    const labelSize = resolveResponsiveValue(design.labelSize, activeDevice, 16);
    const numberStyle = resolveTypographyStyle(settings, deviceType, {
        color: "#111827",
        fontSize: 40,
        fontWeight: 700,
        lineHeight: 1,
    });
    const numberSize = resolveResponsiveValue(design.numberSize, activeDevice, null);
    if (numberSize != null) numberStyle.fontSize = `${Math.max(8, Number(numberSize) || 40)}px`;

    useEffect(() => {
        let frame = 0;
        let observer;
        const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        if (!animate || reducedMotion) {
            setCount(end);
            return undefined;
        }

        setCount(start);
        const begin = () => {
            observer?.disconnect();
            const startedAt = performance.now();
            const tick = (now) => {
                const progress = Math.min((now - startedAt) / duration, 1);
                setCount(start + (end - start) * progress);
                if (progress < 1) frame = window.requestAnimationFrame(tick);
            };
            frame = window.requestAnimationFrame(tick);
        };

        if (trigger === "viewport" && "IntersectionObserver" in window && rootRef.current) {
            observer = new IntersectionObserver(
                (entries) => {
                    if (entries.some((entry) => entry.isIntersecting)) begin();
                },
                { threshold: 0.15 }
            );
            observer.observe(rootRef.current);
        } else {
            begin();
        }

        return () => {
            window.cancelAnimationFrame(frame);
            observer?.disconnect();
        };
    }, [start, end, duration, animate, trigger]);

    const formatted = new Intl.NumberFormat("en-US", {
        useGrouping: data.useGrouping !== false,
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
    }).format(count);
    const label = data.label ? (
        <span
            className="block whitespace-pre-line"
            style={{
                fontSize: `${Number(labelSize) || 16}px`,
                color: design.labelColor || "#4b5563",
                fontWeight: Number(design.labelWeight) || 400,
                lineHeight: Number(design.labelLineHeight) || 1.6,
            }}
        >
            {data.label}
        </span>
    ) : null;

    return (
        <div
            ref={rootRef}
            className="w-full"
            style={{ textAlign: numberStyle.textAlign || "left" }}
        >
            <div className="flex flex-col" style={{ gap: `${Math.max(0, Number(gap) || 0)}px` }}>
                {design.labelPosition === "above" ? label : null}
                <div
                    style={numberStyle}
                    aria-label={`${data.prefix || ""}${end}${data.suffix || ""}`}
                >
                    <span
                        aria-hidden="true"
                        className="inline-flex items-baseline"
                        style={{ gap: `${Math.max(0, Number(design.affixGap) || 0)}px` }}
                    >
                        {data.prefix ? <span>{data.prefix}</span> : null}
                        <span>{formatted}</span>
                        {data.suffix ? <span>{data.suffix}</span> : null}
                    </span>
                </div>
                {design.labelPosition !== "above" ? label : null}
            </div>
        </div>
    );
}
