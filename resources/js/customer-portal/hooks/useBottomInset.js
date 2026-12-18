import { useEffect, useState } from "react";

/**
 * Height of whatever the site pins to the bottom of the screen (a theme's tab bar on phones), so a page's own bottom
 * bar can sit just above it. 0 when nothing is pinned there.
 */
export default function useBottomInset(deps = []) {
    const [inset, setInset] = useState(0);

    useEffect(() => {
        const measure = () => setInset(Math.max(0, ...[...document.body.querySelectorAll("nav, div")]
            .filter((element) => {
                const box = element.getBoundingClientRect();
                return getComputedStyle(element).position === "fixed" && box.height < 120 && box.width > window.innerWidth * 0.6 && Math.abs(box.bottom - window.innerHeight) < 2;
            })
            .map((element) => element.getBoundingClientRect().height)));
        const timer = setTimeout(measure, 300);
        window.addEventListener("resize", measure);
        return () => {
            clearTimeout(timer);
            window.removeEventListener("resize", measure);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);

    return inset;
}
