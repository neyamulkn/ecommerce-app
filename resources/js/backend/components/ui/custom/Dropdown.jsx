import { useEffect, useRef } from "react";

export default function Dropdown({ open, onClose, children, width = "w-90" }) {
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  if (!open) return null;

  return (
    <div
      ref={dropdownRef}
      className={`absolute right-0 mt-3 ${width} bg-white rounded-xl shadow-2xl border animate-in fade-in zoom-in-95 duration-200 z-50`}
    >
      {children}
    </div>
  );
}
