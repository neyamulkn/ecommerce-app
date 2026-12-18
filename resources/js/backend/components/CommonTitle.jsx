"use client";
import { ChevronLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const CommonTitle = ({ title = "", icon = false, link = null, sticky = true }) => {
    const navigate = useNavigate();

    const handleNavigate = () => {
        if (typeof link === "string") {
            navigate(link);
        } else {
            navigate(-1);
        }
    };

    return (
        <div
            className={`flex items-center md:gap-x-1 mb-2 ${
                sticky
                    ? "sticky z-10 bg-background/95 backdrop-blur-sm -mx-3 px-3 py-3 md:-mx-5 md:px-5"
                    : ""
            }`}
            style={sticky ? { top: "var(--header-height)" } : {}}
        >
            <div className="flex items-center justify-center">
                {link && (
                    <button
                        type="button"
                        className="min-w-3 p-2 hover:bg-[#E4ECFB] dark:hover:bg-[#2E2E2E] rounded-br8 transition-colors group"
                        onClick={handleNavigate}
                    >
                        <ChevronLeft
                            size={20}
                            className="text-cGray600 dark:text-gray-300 group-hover:text-cPrimary600"
                        />
                    </button>
                )}

                {icon && !link && (
                    <div className="p-2">
                        <ChevronLeft size={20} className="text-cGray600 dark:text-gray-300" />
                    </div>
                )}
            </div>

            <h1 className="flex items-center text-cGray600 dark:text-white page-title">{title}</h1>
        </div>
    );
};

export default CommonTitle;
