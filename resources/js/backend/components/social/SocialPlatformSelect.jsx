import { ChevronDown } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import DynamicIcon from "@backend/helpers/DynamicIcon";
import { SOCIAL_PLATFORM_OPTIONS, getSocialPlatform } from "@backend/lib/socialPlatforms";

export default function SocialPlatformSelect({
    value,
    options = SOCIAL_PLATFORM_OPTIONS,
    onChange,
    fallbackValue = "website",
    variant = "default",
    title = "Select social platform",
    selectedImage = "",
}) {
    const [isOpen, setIsOpen] = useState(false);
    const [menuPosition, setMenuPosition] = useState(null);
    const rootRef = useRef(null);
    const buttonRef = useRef(null);
    const menuRef = useRef(null);
    const selected = getSocialPlatform(value, fallbackValue);

    const updateMenuPosition = useCallback(() => {
        if (!buttonRef.current) return;

        const rect = buttonRef.current.getBoundingClientRect();
        const menuHeight = Math.min(256, options.length * 40 + 8);
        const spaceBelow = window.innerHeight - rect.bottom;
        const openAbove = spaceBelow < menuHeight && rect.top > spaceBelow;

        setMenuPosition({
            top: openAbove ? Math.max(8, rect.top - menuHeight - 4) : rect.bottom + 4,
            left: rect.left,
            width: rect.width,
        });
    }, [options.length]);

    useEffect(() => {
        const closeOnOutsideClick = (event) => {
            if (
                rootRef.current &&
                !rootRef.current.contains(event.target) &&
                !menuRef.current?.contains(event.target)
            ) {
                setIsOpen(false);
            }
        };

        document.addEventListener("mousedown", closeOnOutsideClick);
        return () => document.removeEventListener("mousedown", closeOnOutsideClick);
    }, []);

    useEffect(() => {
        if (!isOpen) return undefined;

        const reposition = () => updateMenuPosition();

        window.addEventListener("resize", reposition);
        window.addEventListener("scroll", reposition, true);

        return () => {
            window.removeEventListener("resize", reposition);
            window.removeEventListener("scroll", reposition, true);
        };
    }, [isOpen, updateMenuPosition]);

    const isSettingsVariant = variant === "settings";

    return (
        <div ref={rootRef} className="relative">
            <button
                ref={buttonRef}
                type="button"
                title={title}
                onClick={() => {
                    if (!isOpen) updateMenuPosition();
                    setIsOpen((open) => !open);
                }}
                className={
                    isSettingsVariant
                        ? "common-input-height flex w-full items-center justify-between gap-3 rounded-br8 border border-cGray200 bg-white px-3 text-sm text-cGray700 transition hover:border-cPrimary300 focus:border-cPrimary600 focus:outline-none"
                        : "flex w-full items-center justify-between rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700"
                }
            >
                <span className="flex min-w-0 items-center gap-2.5">
                    <span
                        className={
                            isSettingsVariant
                                ? "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cGray50"
                                : "flex shrink-0 items-center justify-center"
                        }
                    >
                        {selectedImage ? (
                            <img
                                src={selectedImage}
                                alt=""
                                className="h-5 w-5 rounded object-cover"
                            />
                        ) : (
                            <DynamicIcon
                                name={selected.iconName}
                                size={17}
                                color={selected.color}
                            />
                        )}
                    </span>
                    <span className="truncate font-medium">{selected.label}</span>
                </span>
                <ChevronDown
                    size={16}
                    className={`shrink-0 text-gray-400 transition ${isOpen ? "rotate-180" : ""}`}
                />
            </button>

            {isOpen && menuPosition
                ? createPortal(
                      <div
                          ref={menuRef}
                          style={{
                              position: "fixed",
                              top: menuPosition.top,
                              left: menuPosition.left,
                              width: menuPosition.width,
                              zIndex: 99999,
                          }}
                          className="max-h-64 overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-xl"
                      >
                          {options.map((option) => (
                              <button
                                  key={option.value}
                                  type="button"
                                  onClick={() => {
                                      onChange?.(option.value, option);
                                      setIsOpen(false);
                                  }}
                                  className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition hover:bg-blue-50 ${
                                      option.value === selected.value
                                          ? "bg-blue-50 font-semibold text-blue-700"
                                          : "text-gray-700"
                                  }`}
                              >
                                  <DynamicIcon
                                      name={option.iconName}
                                      size={16}
                                      color={option.color}
                                  />
                                  {option.label}
                              </button>
                          ))}
                      </div>,
                      document.body
                  )
                : null}
        </div>
    );
}
