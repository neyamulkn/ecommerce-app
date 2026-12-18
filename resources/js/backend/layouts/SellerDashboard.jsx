import { Outlet } from "react-router-dom";

import Footer from "@backend/layouts/partials/Footer";
import { SiteHeader as Header } from "@backend/layouts/partials/SiteHeader";

export default function FrontendLayout() {
    return (
        <div className="root">
            <Header />
            <main>
                <Outlet />
            </main>
            <Footer />
        </div>
    );
}
