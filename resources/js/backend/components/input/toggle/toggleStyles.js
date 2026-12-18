export const toggleColorClasses = {
    green: "bg-emerald-600",
    blue: "bg-blue-600",
    violet: "bg-violet-600",
    red: "bg-red-500",
    amber: "bg-amber-500",
    slate: "bg-slate-600",
    gray: "bg-gray-200 dark:bg-gray-700",
};

const toggleIconColorClasses = {
    green: "text-emerald-600",
    blue: "text-blue-600",
    violet: "text-violet-600",
    red: "text-red-500",
    amber: "text-amber-500",
    slate: "text-slate-600",
    gray: "text-gray-500",
};

export function getToggleColorClass(color, fallback) {
    return toggleColorClasses[color] || toggleColorClasses[fallback];
}

export function getToggleIconColorClass(color, fallback) {
    return toggleIconColorClasses[color] || toggleIconColorClasses[fallback];
}
