import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import api from "@backend/api/axios";
import {
    clearAdminSessionCache,
    getAdminInfo,
    saveAdminInfo,
} from "@backend/lib/adminSession";

export const AuthContext = createContext();
const SIDEBAR_REFRESH_EVENT = "backend:sidebar-refresh";

function readCachedAdminInfo() {
    try {
        return JSON.parse(getAdminInfo() || "null");
    } catch {
        localStorage.removeItem("adminInfo");
        sessionStorage.removeItem("adminInfo");
        return null;
    }
}

export function AuthProvider({ children }) {
    const [user, setUser] = useState(readCachedAdminInfo);

    const [loading, setLoading] = useState(true);

    const refreshUser = useCallback(async () => {
        const res = await api.get("/user");

        setUser(res.data);
        saveAdminInfo(res.data);

        return res.data;
    }, []);

    useEffect(() => {
        const initAuth = async () => {
            try {
                await refreshUser();
            } catch {
                clearAdminSessionCache();
                setUser(null);
            } finally {
                setLoading(false);
            }
        };

        initAuth();
    }, [refreshUser]);

    useEffect(() => {
        const handleAccessRefresh = () => {
            refreshUser().catch(() => {
                clearAdminSessionCache();
                setUser(null);
            });
        };

        window.addEventListener(SIDEBAR_REFRESH_EVENT, handleAccessRefresh);

        return () => {
            window.removeEventListener(SIDEBAR_REFRESH_EVENT, handleAccessRefresh);
        };
    }, [refreshUser]);

    const logout = async () => {
        try {
            await api.post("/logout");
        } catch (e) {
            if (e.response?.status !== 401) throw e;
        }

        clearAdminSessionCache();
        setUser(null);
    };

    const value = useMemo(
        () => ({
            user,
            setUser,
            loading,
            logout,
            refreshUser,
        }),
        [user, loading, refreshUser]
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
