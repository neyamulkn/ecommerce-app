import { AlertTriangle, ArrowLeft, Compass, MapPinOff, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import PageTitle from "@backend/components/PageTitle";

/* ─────────────────────────────────────────────
   oklch(0.97 0.01 255) ≈ #f3f4fb  (soft lavender-white)
   Background radiates outward from this exact colour to
   a richer lavender at the edges for depth.
───────────────────────────────────────────── */

function FloatingOrbs() {
    return (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div
                style={{
                    position: "absolute",
                    top: "50%",
                    left: "50%",
                    width: 700,
                    height: 700,
                    borderRadius: "50%",
                    transform: "translate(-50%,-50%)",
                    background:
                        "radial-gradient(circle, #f3f4fb 0%, rgba(224,226,248,0.5) 55%, transparent 80%)",
                }}
            />
        </div>
    );
}

function DotGrid() {
    return (
        <div
            className="pointer-events-none absolute inset-0"
            style={{
                backgroundImage:
                    "radial-gradient(circle, rgba(99,102,241,0.16) 1px, transparent 1px)",
                backgroundSize: "28px 28px",
                maskImage:
                    "radial-gradient(ellipse 72% 72% at 50% 50%, transparent 28%, black 100%)",
                WebkitMaskImage:
                    "radial-gradient(ellipse 72% 72% at 50% 50%, transparent 28%, black 100%)",
            }}
        />
    );
}

function GlitchNumber() {
    const [glitch, setGlitch] = useState(false);
    useEffect(() => {
        const id = setInterval(() => {
            setGlitch(true);
            setTimeout(() => setGlitch(false), 180);
        }, 3500);
        return () => clearInterval(id);
    }, []);

    const base = {
        fontFamily: "'Bebas Neue', 'Anton', Impact, sans-serif",
        fontSize: "clamp(110px, 20vw, 200px)",
        fontWeight: 900,
        letterSpacing: "-2px",
        lineHeight: 1,
        display: "block",
    };

    return (
        <div style={{ position: "relative", lineHeight: 1, userSelect: "none" }}>
            <span
                style={{
                    ...base,
                    position: "absolute",
                    inset: 0,
                    color: "transparent",
                    WebkitTextStroke: "1.5px rgba(99,102,241,0.13)",
                    transform: "translate(3px, 5px)",
                }}
            >
                404
            </span>

            {glitch && (
                <>
                    <span
                        style={{
                            ...base,
                            position: "absolute",
                            inset: 0,
                            color: "rgba(239,68,68,0.3)",
                            transform: "translate(5px, -2px)",
                            clipPath: "inset(25% 0 55% 0)",
                        }}
                    >
                        404
                    </span>
                    <span
                        style={{
                            ...base,
                            position: "absolute",
                            inset: 0,
                            color: "rgba(99,102,241,0.3)",
                            transform: "translate(-5px, 3px)",
                            clipPath: "inset(62% 0 8% 0)",
                        }}
                    >
                        404
                    </span>
                </>
            )}

            <span
                style={{
                    ...base,
                    background:
                        "linear-gradient(135deg, #3730a3 0%, #4f46e5 35%, #6366f1 65%, #8b5cf6 100%)",
                    WebkitBackgroundClip: "text",
                    WebkitTextFillColor: "transparent",
                    backgroundClip: "text",
                    filter: "drop-shadow(0 6px 20px rgba(99,102,241,0.22)) drop-shadow(0 2px 4px rgba(79,70,229,0.12))",
                }}
            >
                404
            </span>
        </div>
    );
}

function SignalBars() {
    const [active, setActive] = useState(0);
    useEffect(() => {
        const t = setInterval(() => setActive((p) => (p + 1) % 5), 480);
        return () => clearInterval(t);
    }, []);
    return (
        <div style={{ display: "flex", alignItems: "flex-end", gap: 3 }}>
            {[4, 8, 12, 16].map((h, i) => (
                <div
                    key={i}
                    style={{
                        width: 3.5,
                        height: h,
                        borderRadius: 2,
                        background:
                            i < active
                                ? "linear-gradient(180deg,#818cf8,#4f46e5)"
                                : "rgba(99,102,241,0.15)",
                        transition: "background 0.35s ease",
                    }}
                />
            ))}
        </div>
    );
}

export default function NotFound() {
    const navigate = useNavigate();
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        const link = document.createElement("link");
        link.href =
            "https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap";
        link.rel = "stylesheet";
        document.head.appendChild(link);
        setTimeout(() => setMounted(true), 60);
        return () => document.head.removeChild(link);
    }, []);

    const ff = "'Plus Jakarta Sans', sans-serif";
    const ease = "cubic-bezier(0.22,1,0.36,1)";

    const fadeUp = (delay = 0) => ({
        opacity: mounted ? 1 : 0,
        transform: mounted ? "translateY(0)" : "translateY(18px)",
        transition: `opacity 0.65s ${ease} ${delay}s, transform 0.65s ${ease} ${delay}s`,
    });

    return (
        <>
            <PageTitle>Page Not Found</PageTitle>
            <main
            style={{
                position: "relative",
                display: "flex",
                height: "calc(100vh - 10rem)",
                width: "100%",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
                fontFamily: ff,

                background:
                    "radial-gradient(ellipse 70% 70% at 50% 50%, oklch(0.97 0.01 255) 0%, oklch(0.93 0.04 265) 50%, oklch(0.97 0.01 255) 100%)",
            }}
        >
            <DotGrid />
            <FloatingOrbs />

            {/* ── Centre content ── */}
            <div
                style={{
                    position: "relative",
                    zIndex: 10,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    textAlign: "center",
                    padding: "0 24px",
                }}
            >
                {/* Error badge */}
                <div
                    style={{
                        ...fadeUp(0.05),
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "6px 16px",
                        borderRadius: 100,
                        background: "rgba(239,68,68,0.07)",
                        border: "1px solid rgba(239,68,68,0.22)",
                        marginBottom: 26,
                    }}
                >
                    <span
                        style={{
                            width: 6,
                            height: 6,
                            borderRadius: "50%",
                            background: "#ef4444",
                            boxShadow: "0 0 0 3px rgba(239,68,68,0.18)",
                            display: "inline-block",
                            animation: "blink 2s ease-in-out infinite",
                        }}
                    />
                    <span
                        style={{
                            fontSize: 11,
                            fontWeight: 600,
                            color: "#ef4444",
                            letterSpacing: "0.08em",
                            textTransform: "uppercase",
                        }}
                    >
                        Navigation Error — Dashboard
                    </span>
                </div>

                {/* 404 */}
                <div
                    style={{
                        opacity: mounted ? 1 : 0,
                        transform: mounted ? "scale(1)" : "scale(0.88)",
                        transition: `opacity 0.7s ${ease} 0.12s, transform 0.7s ${ease} 0.12s`,
                    }}
                >
                    <GlitchNumber />
                </div>

                {/* Divider + signal */}
                <div
                    style={{
                        ...fadeUp(0.28),
                        display: "flex",
                        alignItems: "center",
                        gap: 14,
                        width: "100%",
                        maxWidth: 300,
                        marginTop: 4,
                        marginBottom: 20,
                    }}
                >
                    <div
                        style={{
                            flex: 1,
                            height: 1,
                            background:
                                "linear-gradient(90deg, transparent, rgba(99,102,241,0.22))",
                        }}
                    />
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            padding: "5px 10px",
                            borderRadius: 8,
                            background: "rgba(255,255,255,0.8)",
                            border: "1px solid rgba(99,102,241,0.16)",
                            backdropFilter: "blur(8px)",
                            boxShadow: "0 1px 4px rgba(99,102,241,0.07)",
                        }}
                    >
                        <SignalBars />
                        <MapPinOff size={11} color="rgba(99,102,241,0.55)" />
                    </div>
                    <div
                        style={{
                            flex: 1,
                            height: 1,
                            background:
                                "linear-gradient(90deg, rgba(99,102,241,0.22), transparent)",
                        }}
                    />
                </div>

                {/* Heading */}
                <h1
                    style={{
                        ...fadeUp(0.35),
                        fontSize: "clamp(20px, 3.5vw, 30px)",
                        fontWeight: 700,
                        color: "#1e1b4b",
                        letterSpacing: "-0.03em",
                        marginBottom: 10,
                    }}
                >
                    You've drifted off the map
                </h1>

                {/* Description */}
                <p
                    style={{
                        ...fadeUp(0.42),
                        maxWidth: 380,
                        fontSize: 14,
                        lineHeight: 1.8,
                        color: "#64748b",
                        marginBottom: 30,
                    }}
                >
                    This dashboard route doesn't exist, was removed, or you may not have permission
                    to view it.
                </p>

                {/* Chips */}
                <div
                    style={{
                        ...fadeUp(0.49),
                        display: "flex",
                        gap: 8,
                        flexWrap: "wrap",
                        justifyContent: "center",
                        marginBottom: 34,
                    }}
                >
                    {[
                        {
                            icon: <AlertTriangle size={12} />,
                            label: "Route not found",
                            color: "#ef4444",
                            bg: "rgba(239,68,68,0.07)",
                            border: "rgba(239,68,68,0.18)",
                        },
                        {
                            icon: <Compass size={12} />,
                            label: "Lost in navigation",
                            color: "#4f46e5",
                            bg: "rgba(79,70,229,0.07)",
                            border: "rgba(79,70,229,0.18)",
                        },
                        {
                            icon: <MapPinOff size={12} />,
                            label: "No destination",
                            color: "#7c3aed",
                            bg: "rgba(124,58,237,0.07)",
                            border: "rgba(124,58,237,0.18)",
                        },
                    ].map(({ icon, label, color, bg, border }) => (
                        <div
                            key={label}
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 6,
                                padding: "5px 13px",
                                borderRadius: 100,
                                background: bg,
                                border: `1px solid ${border}`,
                                fontSize: 12,
                                fontWeight: 500,
                                color,
                            }}
                        >
                            {icon}
                            {label}
                        </div>
                    ))}
                </div>

                {/* Buttons */}
                <div
                    style={{
                        ...fadeUp(0.56),
                        display: "flex",
                        gap: 10,
                        flexWrap: "wrap",
                        justifyContent: "center",
                    }}
                >
                    <button
                        type="button"
                        title="Refresh the current page"
                        onClick={() => window.location.reload()}
                        style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 8,
                            padding: "11px 26px",
                            borderRadius: 12,
                            background:
                                "linear-gradient(135deg,#3730a3 0%,#4f46e5 50%,#6366f1 100%)",
                            border: "none",
                            color: "#fff",
                            fontWeight: 600,
                            fontSize: 14,
                            cursor: "pointer",
                            boxShadow:
                                "0 4px 16px rgba(79,70,229,0.35), 0 1px 3px rgba(79,70,229,0.2), inset 0 1px 0 rgba(255,255,255,0.12)",
                            transition: `all 0.22s ${ease}`,
                            fontFamily: ff,
                        }}
                        onMouseEnter={(e) => {
                            e.currentTarget.style.transform = "translateY(-2px)";
                            e.currentTarget.style.boxShadow =
                                "0 8px 28px rgba(79,70,229,0.42), 0 2px 6px rgba(79,70,229,0.22), inset 0 1px 0 rgba(255,255,255,0.12)";
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.transform = "translateY(0)";
                            e.currentTarget.style.boxShadow =
                                "0 4px 16px rgba(79,70,229,0.35), 0 1px 3px rgba(79,70,229,0.2), inset 0 1px 0 rgba(255,255,255,0.12)";
                        }}
                    >
                        <RefreshCw size={15} />
                        Refresh Page
                    </button>

                    <button
                        onClick={() => navigate(-1)}
                        style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 8,
                            padding: "11px 26px",
                            borderRadius: 12,
                            background: "rgba(255,255,255,0.8)",
                            border: "1px solid rgba(99,102,241,0.22)",
                            color: "#4f46e5",
                            fontWeight: 600,
                            fontSize: 14,
                            cursor: "pointer",
                            backdropFilter: "blur(12px)",
                            boxShadow: "0 2px 8px rgba(99,102,241,0.08)",
                            transition: `all 0.22s ${ease}`,
                            fontFamily: ff,
                        }}
                        onMouseEnter={(e) => {
                            e.currentTarget.style.transform = "translateY(-2px)";
                            e.currentTarget.style.background = "#fff";
                            e.currentTarget.style.borderColor = "rgba(99,102,241,0.4)";
                            e.currentTarget.style.boxShadow = "0 4px 16px rgba(99,102,241,0.14)";
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.transform = "translateY(0)";
                            e.currentTarget.style.background = "rgba(255,255,255,0.8)";
                            e.currentTarget.style.borderColor = "rgba(99,102,241,0.22)";
                            e.currentTarget.style.boxShadow = "0 2px 8px rgba(99,102,241,0.08)";
                        }}
                    >
                        <ArrowLeft size={15} />
                        Go Back
                    </button>
                </div>
            </div>

            <style>{`
                @keyframes blink {
                    0%,100%{opacity:1;box-shadow:0 0 0 3px rgba(239,68,68,0.18);}
                    50%{opacity:0.5;box-shadow:0 0 0 5px rgba(239,68,68,0.07);}
                }


            `}</style>
            </main>
        </>
    );
}
