import InfoIcon from "@/backend/assets/svgIcon/InfoIcon";
import { cn } from "@/backend/lib/utils";

const InfoAlert = ({ message, contentPadding = "p-3.5", marginTop = "mt-3" }) => {
    return (
        <p
            className={cn(
                "flex items-center gap-x-2 text-sm font-medium border border-cPrimary50 dark:border-cDarkCharcoal dark:bg-cDarkGray text-cPrimary700 bg-cPrimary25 rounded-lg dark:text-gray-300",
                contentPadding,
                marginTop
            )}
        >
            <span className="shrink-0">
                {/* Note: I've kept the hardcoded color as per your TS source */}
                <InfoIcon color="#2166F0" />
            </span>
            {message}
        </p>
    );
};

export default InfoAlert;
