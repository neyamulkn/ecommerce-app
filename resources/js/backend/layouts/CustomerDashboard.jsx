import { Link, Outlet } from "react-router-dom";

function CustomerDashboard() {
    return (
        <div>
            <div className="row">
                <aside
                    className="col-3"
                    style={{
                        width: "200px",
                        background: "#f8f9fa",
                        padding: "20px",
                        borderRadius: "8px",
                    }}
                >
                    <h2>Categories</h2>
                    <ul
                        style={{
                            listStyle: "none",
                            margin: 0,
                            background: "#ccc",
                            padding: "10px",
                        }}
                    >
                        <li style={{ marginBottom: "10px" }}>
                            <Link to="/dashboard" style={{ color: "#333", textDecoration: "none" }}>
                                Dashboard
                            </Link>
                        </li>
                        <li style={{ marginBottom: "10px" }}>
                            <a href="#" style={{ color: "#333", textDecoration: "none" }}>
                                Profile
                            </a>
                        </li>
                        <li style={{ marginBottom: "10px" }}>
                            <a
                                href="/custom-form"
                                style={{ color: "#333", textDecoration: "none" }}
                            >
                                CustomForm
                            </a>
                        </li>
                        <li>
                            <Link to="/page/list" style={{ color: "#333", textDecoration: "none" }}>
                                Page List
                            </Link>
                        </li>
                    </ul>
                </aside>
                <div className="col-9">
                    <Outlet />
                </div>
            </div>
        </div>
    );
}

export default CustomerDashboard;
