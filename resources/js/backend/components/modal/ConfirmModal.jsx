import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle, ShieldCheck, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
/* ─── Sub: Icon Badge ─── */
function IconBadge({ variant }) {
    const isDanger = variant === "danger";

    return (
        <div className="flex items-center justify-center mb-5">
            <div
                className="flex items-center justify-center rounded-full"
                style={{
                    width: 60,
                    height: 60,
                    background: isDanger
                        ? "linear-gradient(135deg, #fecaca, #fde7e7)"
                        : "linear-gradient(135deg, #dbeafe, #e0ecff)",
                    boxShadow: isDanger
                        ? "0 0 0 5px rgba(254,202,202,0.4), 0 4px 14px rgba(239,68,68,0.18)"
                        : "0 0 0 5px rgba(219,234,254,0.45), 0 4px 14px rgba(59,130,246,0.15)",
                    animation: "modalIconPop 0.35s cubic-bezier(0.34,1.56,0.64,1) forwards",
                }}
            >
                {isDanger ? (
                    <AlertTriangle size={26} color="#dc2626" strokeWidth={2.2} />
                ) : (
                    <ShieldCheck size={26} color="#2563eb" strokeWidth={2.2} />
                )}
            </div>
        </div>
    );
}

/* ─── Main Modal ─── */
export default function ConfirmModal({
    isOpen,
    variant = "primary",
    title,
    message,
    confirmLabel,
    onConfirm,
    onCancel,
}) {
    const [portalElement, setPortalElement] = useState(null);

    useEffect(() => {
        if (typeof window !== "undefined") {
            let el = document.getElementById("modal-portal");
            if (!el) {
                el = document.createElement("div");
                el.id = "modal-portal";
                document.body.appendChild(el);
            }
            setPortalElement(el);
        }
    }, []);

    useEffect(() => {
        const body = document?.body;
        if (isOpen) {
            const scrollBarWidth = window?.innerWidth - document.documentElement.clientWidth;
            body.style.overflow = "hidden";
            body.style.paddingRight = `${scrollBarWidth}px`;
        } else {
            body.style.overflow = "";
            body.style.paddingRight = "";
        }
        return () => {
            body.style.overflow = "";
            body.style.paddingRight = "";
        };
    }, [isOpen]);

    useEffect(() => {
        const handleEscKey = (event) => {
            if (event.key === "Escape" && isOpen) {
                onCancel();
            }
        };
        if (isOpen) {
            document.addEventListener("keydown", handleEscKey);
        }
        return () => {
            document.removeEventListener("keydown", handleEscKey);
        };
    }, [isOpen, onCancel]);

    const isDanger = variant === "danger";
    const btnLabel = confirmLabel ?? (isDanger ? "Delete" : "Confirm");

    const backdropVariants = {
        hidden: { opacity: 0 },
        visible: {
            opacity: 1,
            transition: { duration: 0.2, ease: [0.4, 0, 0.2, 1] },
        },
        exit: {
            opacity: 0,
            transition: { duration: 0.15, ease: [0.4, 0, 1, 1] },
        },
    };

    const modalVariants = {
        hidden: { opacity: 0, scale: 0.95, y: -20 },
        visible: {
            opacity: 1,
            scale: 1,
            y: 0,
            transition: { type: "spring", stiffness: 300, damping: 30, mass: 0.8 },
        },
        exit: {
            opacity: 0,
            scale: 0.95,
            y: 20,
            transition: { duration: 0.15, ease: [0.4, 0, 1, 1] },
        },
    };

    const handleBackdropClick = (e) => {
        if (e.target === e.currentTarget) {
            onCancel();
        }
    };

    if (!portalElement) return null;

    const modalContent = (
        <>
            <style>{`
        @keyframes modalIconPop {
          0% { transform: scale(0.5); opacity: 0; }
          50% { transform: scale(1.05); }
          100% { transform: scale(1); opacity: 1; }
        }
      `}</style>

            <AnimatePresence mode="wait">
                {isOpen && (
                    <motion.div
                        className="fixed inset-0 z-9999 flex items-center justify-center bg-black/60 bg-opacity-60 backdrop-blur-[0.5px]"
                        initial="hidden"
                        animate="visible"
                        exit="exit"
                        variants={backdropVariants}
                        onClick={handleBackdropClick}
                    >
                        <motion.div
                            className="relative bg-white dark:bg-gray-900 rounded-3xl shadow-2xl dark:shadow-black/40 flex flex-col items-center text-center px-7 pt-7 pb-6 w-full mx-4"
                            style={{ maxWidth: 400 }}
                            initial="hidden"
                            animate="visible"
                            exit="exit"
                            variants={modalVariants}
                        >
                            {/* close ✕ */}
                            <button
                                onClick={onCancel}
                                aria-label="Close"
                                className="absolute top-4 right-4 text-gray-300 hover:text-gray-500 dark:text-gray-600 dark:hover:text-gray-400 transition-colors duration-150"
                                style={{
                                    background: "none",
                                    border: "none",
                                    cursor: "pointer",
                                    padding: 2,
                                }}
                            >
                                <X size={18} strokeWidth={2} />
                            </button>

                            {/* icon badge */}
                            <IconBadge variant={variant} />

                            {/* title */}
                            <h2
                                className="font-bold text-gray-900 dark:text-gray-50 mb-1.5"
                                style={{ fontSize: 21, letterSpacing: "-0.3px" }}
                            >
                                {title}
                            </h2>

                            {/* message */}
                            <p
                                className="text-gray-500 dark:text-gray-400 leading-relaxed mb-6"
                                style={{ fontSize: 13.5, maxWidth: 280 }}
                            >
                                {message}
                            </p>

                            {/* buttons row */}
                            <div className="flex gap-3 w-full">
                                {/* Cancel */}
                                <button
                                    onClick={onCancel}
                                    className="flex-1 font-semibold text-gray-600 dark:text-gray-300 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl
                           hover:bg-gray-100 dark:hover:bg-gray-700 hover:border-gray-300 dark:hover:border-gray-600 active:scale-95 transition-all duration-150"
                                    style={{
                                        height: 42,
                                        fontSize: 13.5,
                                        cursor: "pointer",
                                    }}
                                >
                                    Cancel
                                </button>

                                {/* Confirm / Delete */}
                                <button
                                    onClick={onConfirm}
                                    className="flex-1 font-semibold text-white rounded-xl active:scale-95
                           transition-all duration-150 flex items-center justify-center gap-1.5"
                                    style={{
                                        height: 42,
                                        fontSize: 13.5,
                                        cursor: "pointer",
                                        background: isDanger
                                            ? "linear-gradient(135deg, #ef4444, #dc2626)"
                                            : "linear-gradient(135deg, #3b82f6, #2563eb)",
                                        boxShadow: isDanger
                                            ? "0 4px 12px rgba(239,68,68,0.32)"
                                            : "0 4px 12px rgba(59,130,246,0.32)",
                                    }}
                                >
                                    {isDanger ? (
                                        <Trash2 size={15} strokeWidth={2.2} />
                                    ) : (
                                        <CheckCircle size={15} strokeWidth={2.2} />
                                    )}
                                    {btnLabel}
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );

    return createPortal(modalContent, portalElement);
}
