"use client";
import { AnimatePresence, motion } from "framer-motion";
import { CircleHelp } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const CommonTooltip = ({ tooltipText = "", icon, placement = "top", delay = 100 }) => {
    const [isVisible, setIsVisible] = useState(false);
    const [coords, setCoords] = useState(null);
    const triggerRef = useRef(null);
    const timeoutRef = useRef(null);

    const getCoords = () => {
        if (!triggerRef.current) return null;
        const rect = triggerRef.current.getBoundingClientRect();
        const gap = 10;

        if (placement === "top") {
            return {
                top: rect.top + window.scrollY - gap,
                left: rect.left + window.scrollX + rect.width / 2,
            };
        }
        if (placement === "bottom") {
            return {
                top: rect.bottom + window.scrollY + gap,
                left: rect.left + window.scrollX + rect.width / 2,
            };
        }
        if (placement === "left") {
            return {
                top: rect.top + window.scrollY + rect.height / 2,
                left: rect.left + window.scrollX - gap,
            };
        }
        // right
        return {
            top: rect.top + window.scrollY + rect.height / 2,
            left: rect.right + window.scrollX + gap,
        };
    };

    const show = () => {
        const c = getCoords();
        if (!c) return;
        setCoords(c);
        timeoutRef.current = setTimeout(() => setIsVisible(true), delay);
    };

    const hide = () => {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        setIsVisible(false);
        setCoords(null);
    };

    useEffect(() => {
        return () => {
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
        };
    }, []);

    const bubbleTransform = {
        top: "translateX(-50%) translateY(-100%)",
        bottom: "translateX(-50%)",
        left: "translateX(-100%) translateY(-50%)",
        right: "translateY(-50%)",
    };

    const motionInitial = {
        top: { opacity: 0, y: -4 },
        bottom: { opacity: 0, y: 4 },
        left: { opacity: 0, x: -4 },
        right: { opacity: 0, x: 4 },
    };

    const arrowStyle = {
        top: {
            top: "100%",
            left: "50%",
            transform: "translateX(-50%)",
            borderLeft: "5px solid transparent",
            borderRight: "5px solid transparent",
            borderTop: "5px solid #1c1c21",
        },
        bottom: {
            bottom: "100%",
            left: "50%",
            transform: "translateX(-50%)",
            borderLeft: "5px solid transparent",
            borderRight: "5px solid transparent",
            borderBottom: "5px solid #1c1c21",
        },
        left: {
            left: "100%",
            top: "50%",
            transform: "translateY(-50%)",
            borderTop: "5px solid transparent",
            borderBottom: "5px solid transparent",
            borderLeft: "5px solid #1c1c21",
        },
        right: {
            right: "100%",
            top: "50%",
            transform: "translateY(-50%)",
            borderTop: "5px solid transparent",
            borderBottom: "5px solid transparent",
            borderRight: "5px solid #1c1c21",
        },
    };

    return (
        <>
            <div
                ref={triggerRef}
                onMouseEnter={show}
                onMouseLeave={hide}
                style={{
                    display: "inline-flex",
                    alignItems: "center",
                    cursor: "pointer",
                    lineHeight: 1,
                }}
                className="text-cGray400 hover:text-cGray600 transition-colors duration-150"
            >
                {icon ?? <CircleHelp size={15} />}
            </div>

            <AnimatePresence>
                {isVisible && tooltipText && coords && (
                    <motion.div
                        role="tooltip"
                        initial={{ ...motionInitial[placement], opacity: 0 }}
                        animate={{ opacity: 1, x: 0, y: 0 }}
                        exit={{ ...motionInitial[placement], opacity: 0 }}
                        transition={{ duration: 0.15, ease: "easeOut" }}
                        style={{
                            position: "absolute",
                            top: coords.top,
                            left: coords.left,
                            transform: bubbleTransform[placement],
                            zIndex: 99999,
                            pointerEvents: "none",
                        }}
                    >
                        <div
                            style={{
                                position: "relative",
                                background: "#1c1c21",
                                color: "#f5f5f5",
                                fontSize: "12px",
                                fontWeight: 500,
                                lineHeight: "1.5",
                                padding: "6px 10px",
                                borderRadius: "7px",
                                whiteSpace: "nowrap",
                                maxWidth: "260px",
                            }}
                        >
                            {tooltipText}
                            <div
                                style={{
                                    position: "absolute",
                                    width: 0,
                                    height: 0,
                                    ...arrowStyle[placement],
                                }}
                            />
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
};

export default CommonTooltip;
