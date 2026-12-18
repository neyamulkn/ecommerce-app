import DynamicIcon from "@backend/helpers/DynamicIcon";

export default function Icon({ name, size = 20, strokeWidth = 1.8, className = "", color = "currentColor" }) {
    return <DynamicIcon name={name} size={size} strokeWidth={strokeWidth} className={className} color={color} />;
}

export function Stars({ count = 5, size = 14 }) {
    return (
        <span className="inline-flex items-center gap-0.5">
            {Array.from({ length: Math.max(0, Math.min(5, Number(count) || 0)) }).map((_, index) => (
                <svg key={index} width={size} height={size} viewBox="0 0 24 24" fill="#F59E0B" aria-hidden="true">
                    <path d="M12 .587l3.668 7.431 8.2 1.192-5.934 5.784 1.401 8.168L12 18.896l-7.335 3.866 1.401-8.168L.132 9.21l8.2-1.192z" />
                </svg>
            ))}
        </span>
    );
}
