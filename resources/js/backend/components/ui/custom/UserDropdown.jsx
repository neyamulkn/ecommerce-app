import { ChevronDown, LogOut } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { getUserMenuItems } from "@backend/components/userMenuItems";
import { useAuth } from "@backend/contexts/AuthContext";
import useCan from "@backend/hooks/useCan";
import { toastNotify } from "@backend/utils/toast";

export default function UserDropdown() {
    const [open, setOpen] = useState(false);
    const dropdownRef = useRef(null);
    const navigate = useNavigate();
    const can = useCan();
    const { user, logout } = useAuth();
    const menuItems = getUserMenuItems(user, can);
    const avatar = user?.avatar || user?.photo_url;
    const initials =
        String(user?.name || "")
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part[0])
            .join("")
            .toUpperCase() || "U";

    useEffect(() => {
        const handleOutsideClick = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setOpen(false);
            }
        };

        document.addEventListener("mousedown", handleOutsideClick);

        return () => document.removeEventListener("mousedown", handleOutsideClick);
    }, []);

    const openPage = (to) => {
        setOpen(false);
        navigate(to);
    };

    const handleLogout = async () => {
        setOpen(false);
        try {
            await logout();
        } catch {
            toastNotify.error("Could not sign out. Please try again.");
        }
    };

    return (
        <div className="relative" ref={dropdownRef}>
            <button
                type="button"
                title="Open user menu"
                aria-expanded={open}
                aria-haspopup="menu"
                onClick={() => setOpen((current) => !current)}
                className="flex h-10 cursor-pointer items-center gap-2.5 rounded-full border bg-card p-1 text-sm transition hover:bg-background sm:pr-3"
            >
                {avatar ? (
                    <img
                        src={avatar}
                        alt={user?.name || "User"}
                        className="size-8 shrink-0 rounded-full object-cover"
                    />
                ) : (
                    <span className="font-admin-heading flex size-8 shrink-0 items-center justify-center rounded-full bg-[#949cf6] text-[13px] leading-none font-semibold text-[#101010]">
                        {initials}
                    </span>
                )}

                <div className="hidden max-w-36 flex-col text-left leading-tight sm:flex">
                    <span className="truncate font-semibold text-foreground">{user?.name}</span>
                    {user?.role ? (
                        <span className="truncate text-xs text-muted-foreground">{user.role}</span>
                    ) : null}
                </div>
                <ChevronDown
                    size={15}
                    className={`hidden text-muted-foreground transition-transform duration-200 sm:block ${open ? "rotate-180" : "rotate-0"}`}
                />
            </button>

            {open ? (
                <div
                    role="menu"
                    className="absolute right-0 z-50 mt-2 w-64 rounded-xl border bg-white shadow-lg"
                >
                    <div className="border-b px-4 py-3">
                        <p className="truncate text-sm font-semibold text-gray-900">{user?.name}</p>
                        <p className="truncate text-xs text-gray-500">{user?.email}</p>
                    </div>

                    <div className="py-2">
                        {menuItems.map(({ icon: Icon, label, to }) => (
                            <MenuItem
                                key={label}
                                icon={<Icon size={16} />}
                                label={label}
                                onClick={() => openPage(to)}
                            />
                        ))}

                        {menuItems.length ? <div className="my-2 border-t" /> : null}

                        <MenuItem
                            icon={<LogOut size={16} />}
                            label="Log out"
                            onClick={handleLogout}
                            danger
                        />
                    </div>
                </div>
            ) : null}
        </div>
    );
}

function MenuItem({ icon, label, onClick, danger = false }) {
    return (
        <button
            type="button"
            role="menuitem"
            title={label}
            onClick={onClick}
            className={`flex w-full items-center gap-3 px-4 py-2 text-sm transition ${
                danger ? "text-red-600 hover:bg-red-50" : "text-gray-700 hover:bg-gray-100"
            }`}
        >
            {icon}
            {label}
        </button>
    );
}
