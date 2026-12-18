import { useState, useEffect, useRef } from "react";
import { RgbaColorPicker } from "react-colorful";

const ColorPickerPopup = ({ value, onChange, className="w-8 h-8" }) => {
  const [color, setColor] = useState({ r: 0, g: 0, b: 0, a: 1 });
  const [transparent, setTransparent] = useState(false);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState("bottom"); // top or bottom
  const boxRef = useRef(null);
  const popupRef = useRef(null);

  // Sync prop value to internal state
  useEffect(() => {
    if (!value) return;

    if (value === "transparent") {
      if (!transparent) setTransparent(true);
      return;
    }

    const match = value.match(/rgba?\(([^)]+)\)/);
    if (match) {
      const [r, g, b, a] = match[1].split(",").map(v => parseFloat(v));
      const newColor = { r, g, b, a: a ?? 1 };
      if (
        color.r !== newColor.r ||
        color.g !== newColor.g ||
        color.b !== newColor.b ||
        color.a !== newColor.a
      ) {
        setColor(newColor);
      }
      if (transparent) setTransparent(false);
    }
  }, [value, transparent, color.r, color.g, color.b, color.a]);

  const handleChange = (newColor) => {
    setColor(newColor);

    onChange(`rgba(${newColor.r}, ${newColor.g}, ${newColor.b}, ${newColor.a})`);

  };

  const handleTransparent = () => {
    setTransparent(!transparent);
    onChange(!transparent ? "transparent" : rgbaString(color));
  };

  // Toggle popup and calculate position
  const togglePopup = () => {
    if (!open && boxRef.current) {
      const rect = boxRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setPosition(spaceBelow < 220 ? "top" : "bottom"); // popup height ~200px
    }
    setOpen(!open);
  };

  // Close popup on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        popupRef.current &&
        !popupRef.current.contains(e.target) &&
        boxRef.current &&
        !boxRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="p-1 inline-block">
      {/* Color Box */}
      <div
        ref={boxRef}
        className={`rounded border  cursor-pointer ${className}`}
        style={{
          background: transparent ? "transparent" : `rgba(${color.r}, ${color.g}, ${color.b}, ${color.a})`,
        }}
        onClick={togglePopup}
      >
        {transparent && <span className="text-xs text-gray-500 text-center block">T</span>}
      </div>

      {/* Popup */}
      {open && (
        <div
          ref={popupRef}
          className={`absolute left-0 p-3 bg-white rounded shadow-lg border border-gray-200 z-50 transform transition-all duration-200 ${
            position === "top" ? "-translate-y-full mb-2" : ""
          }`}
        >
          <RgbaColorPicker color={color} onChange={handleChange} />

          {/* RGBA Inputs */}
          <div className="grid grid-cols-4 gap-2 text-xs mt-2 max-w-[200px]">
            {["r", "g", "b", "a"].map((key) => (
              <input
                key={key}
                type="number"
                value={color[key]}
                min={key === "a" ? 0 : 0}
                max={key === "a" ? 1 : 255}
                step={key === "a" ? 0.01 : 1}
                onChange={(e) => handleChange({ ...color, [key]: parseFloat(e.target.value) })}
                className="text-center border rounded px-1 py-1"
              />
            ))}
          </div>

          {/* Transparent Toggle */}
          <button
            onClick={handleTransparent}
            className={`w-full py-1 text-xs rounded border mt-2 ${transparent ? "bg-gray-200" : ""}`}
          >
            Transparent
          </button>
        </div>
      )}
    </div>
  );
};

export default ColorPickerPopup;

function rgbaString(c) {
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${c.a})`;
}
