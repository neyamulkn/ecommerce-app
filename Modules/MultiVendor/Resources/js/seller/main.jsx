import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import { loadSellerPortalPackages } from "@/package-loader/loadSellerPortalPackages";

import SellerPortal from "./SellerPortal";

loadSellerPortalPackages().finally(() => {
    ReactDOM.createRoot(document.getElementById("seller-root")).render(
        <BrowserRouter>
            <SellerPortal />
        </BrowserRouter>
    );
});
