export default function Logo({ className = "h-9", white = false }) {
    const inkColor = white ? "#FFFFFF" : "#0B1220";
    const dotColor = white ? "#5EEAD4" : "#14B8A6";

    return (
        <span className={`${className} inline-flex items-center gap-2 font-extrabold leading-none`} style={{ fontFamily: "'Manrope', system-ui, sans-serif" }}>
            <span
                className="grid aspect-square h-full place-items-center rounded-xl bg-gradient-to-br from-[#4F46E5] to-[#14B8A6] text-white"
                aria-hidden="true"
            >
                <svg viewBox="0 0 24 24" width="58%" height="58%" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 13.5 21 4l-4.8 18-4.6-6.6L3 13.5Z" />
                </svg>
            </span>
            <span className="text-[1.35em] tracking-tight" style={{ color: inkColor }}>
                Go<span style={{ color: dotColor }}>Fly</span>
            </span>
        </span>
    );
}
