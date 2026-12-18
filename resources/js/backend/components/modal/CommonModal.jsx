import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

// Assuming MotionDiv was just a motion.div wrapper from your utils
const MotionDiv = motion.div;

const CommonModal = ({
    isOpen,
    onClose,
    children,
    title,
    width = "max-w-[90%] md:max-w-[70%]",
    contentPadding = "px-4 md:px-6 pb-4",
    showNavigation = false,
    onClickPrevious,
    cusTomTitle,
    height = "max-h-[60vh] 2x:max-h-[75vh]",
    footer,
}) => {
    const [internalOpen, setInternalOpen] = useState(isOpen);
    const [portalElement, setPortalElement] = useState(null);

    // Synchronize internal state
    useEffect(() => {
        setInternalOpen(isOpen);
    }, [isOpen]);

    // Handle Portal Creation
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

    // Handle body scrolling lock
    useEffect(() => {
        const body = document.body;
        if (isOpen) {
            const scrollBarWidth = window.innerWidth - document.documentElement.clientWidth;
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

    // Handle ESC key
    useEffect(() => {
        const handleEscKey = (event) => {
            if (event.key === "Escape" && isOpen) {
                onClose();
            }
        };
        if (isOpen) {
            document.addEventListener("keydown", handleEscKey);
        }
        return () => {
            document.removeEventListener("keydown", handleEscKey);
        };
    }, [isOpen, onClose]);

    // Framer Motion variants
    const backdropVariants = {
        hidden: { opacity: 0 },
        visible: { opacity: 1, transition: { duration: 0.4, ease: "easeInOut" } },
        exit: { opacity: 0, transition: { duration: 0.4, ease: "easeInOut" } },
    };

    const modalVariants = {
        hidden: { opacity: 0, scale: 0.8, y: "-20%" },
        visible: {
            opacity: 1,
            scale: 1,
            y: "0%",
            transition: {
                type: "spring",
                stiffness: 120,
                damping: 20,
                duration: 0.5,
            },
        },
        exit: {
            opacity: 0,
            scale: 0.8,
            y: "20%",
            transition: { duration: 0.4 },
        },
    };

    const handleBackdropClick = (e) => {
        if (e.target === e.currentTarget) {
            // onClose(); // Uncomment if you want click-outside-to-close
        }
    };

    if (!portalElement) return null;

    const modalContent = (
        <AnimatePresence mode="wait">
            {internalOpen && (
                <MotionDiv
                    className={`fixed inset-0 z-50 flex items-center justify-center bg-black/60 bg-opacity-60 backdrop-blur-[0.5px]`}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    variants={backdropVariants}
                    onClick={handleBackdropClick}
                >
                    <MotionDiv
                        className={`relative w-full ${width} pt-4 mx-4 dark:bg-[#1A1D21F5] bg-white rounded-lg shadow-lg`}
                        initial="hidden"
                        animate="visible"
                        exit="exit"
                        variants={modalVariants}
                    >
                        {/* Close Button */}
                        <button
                            onClick={onClose}
                            className="absolute top-3 right-3 size-8.5 flex items-center justify-center rounded-md bg-white dark:bg-[#1A1D21F5] hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors duration-200"
                        >
                            <X className="text-gray-700 dark:text-white" size={20} />
                        </button>

                        {/* Title Logic */}
                        {cusTomTitle ? (
                            <div className="pl-4 md:pl-6 pb-4 border-b border-gray-200 dark:border-gray-700">
                                {cusTomTitle}
                            </div>
                        ) : (
                            <>
                                {title && (
                                    <div className="flex pb-3 border-b border-gray-200 dark:border-gray-700">
                                        <div className="flex items-center pl-4 md:pl-6 gap-x-2">
                                            {showNavigation && (
                                                <div
                                                    onClick={onClickPrevious}
                                                    className="cursor-pointer"
                                                >
                                                    <ChevronLeft className="dark:text-white text-gray-800" />
                                                </div>
                                            )}
                                            <div className="font-semibold leading-7 text-gray-800 dark:text-white text-lg truncate">
                                                {title}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </>
                        )}

                        {/* Modal Body */}
                        <div className={`${contentPadding} ${height} overflow-y-auto no-scrollbar`}>
                            {children}
                        </div>

                        {/* Footer */}
                        {footer && (
                            <div className="flex justify-end w-full p-3.5 border-t border-gray-200 dark:border-gray-700">
                                {footer}
                            </div>
                        )}
                    </MotionDiv>
                </MotionDiv>
            )}
        </AnimatePresence>
    );

    return createPortal(modalContent, portalElement);
};

export default CommonModal;
