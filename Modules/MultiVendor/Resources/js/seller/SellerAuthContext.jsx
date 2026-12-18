import { createContext, useContext } from "react";

const SellerAuthContext = createContext({ seller: null });

export function SellerAuthProvider({ seller, children }) {
    return <SellerAuthContext.Provider value={{ seller }}>{children}</SellerAuthContext.Provider>;
}

export function useSellerAuth() {
    return useContext(SellerAuthContext);
}
