import { motion } from "framer-motion";
import { useMemo } from "react";

const AnimatedTabs = ({ tabs = [], selectedTab = 0, onTabChange, tabWidth = "150px" }) => {
    // Calculate bubble position based on selected tab
    const getBubbleLeft = useMemo(() => {
        const numericWidth = parseInt(tabWidth);
        const gap = 4; // gap-x-1 = 4px
        const padding = 6; // p-1.5 = 6px

        return padding + selectedTab * (numericWidth + gap);
    }, [selectedTab, tabWidth]);

    return (
        <div className="bg-cGray100 dark:bg-[#111] p-1.5 rounded-lg w-full md:w-fit flex items-center gap-x-1 relative overflow-x-auto overflow-y-hidden scrollbar-hide">
            {tabs.map((tab, index) => (
                <button
                    onClick={() => onTabChange && onTabChange(index)}
                    type="button"
                    key={index}
                    className={`py-1.5 px-4 text-sm-semibold rounded-br8 outline-none relative z-20 text-center whitespace-nowrap flex items-center justify-center shrink-0 transition-colors duration-200 ${
                        selectedTab === index
                            ? "text-cPrimary700"
                            : "bg-transparent text-cGray700 dark:text-gray-300"
                    }`}
                    style={{ minWidth: tabWidth }}
                >
                    {tab}
                </button>
            ))}

            {/* Animated background bubble */}
            <motion.span
                layoutId="bubble"
                className="absolute z-10 rounded-br8 bg-white dark:bg-cDarkGray shadow-custom-base"
                style={{
                    top: "6px",
                    left: `${getBubbleLeft}px`,
                    width: tabWidth,
                    height: "calc(100% - 12px)",
                }}
                transition={{ type: "spring", bounce: 0.2, duration: 0.5 }}
            />
        </div>
    );
};

export default AnimatedTabs;
