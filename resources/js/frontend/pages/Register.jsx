import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import api, { getCsrfToken } from "@frontend/api/axios";

export default function Register() {
    const navigate = useNavigate();
    const [formData, setFormData] = useState({ name: "", email: "", password: "" });
    const [errors, setErrors] = useState({});

    const handleFormData = (e) => {
        const { name, value } = e.target;
        setFormData({ ...formData, [name]: value });
    };
    const handleRegister = (e) => {
        e.preventDefault();

        getCsrfToken()
            .then(() => api.post("/register", formData))
            .then(() => {
                navigate("/login");
            })
            .catch((err) => {
                setErrors(err.response?.data?.errors || { general: "Registration failed" });
            });
    };

    return (
        <div>
            Register
            <form onSubmit={handleRegister} className="max-w-md mx-auto mt-10">
                <input
                    type="text"
                    name="name"
                    value={formData.name}
                    required
                    onChange={handleFormData}
                    placeholder="name"
                    className="border p-2 w-full mb-2"
                />
                <input
                    type="email"
                    name="email"
                    value={formData.email}
                    required
                    onChange={handleFormData}
                    placeholder="Email"
                    className="border p-2 w-full mb-2"
                />
                {errors.email && <p>{errors.email}</p>}
                <input
                    type="password"
                    name="password"
                    value={formData.password}
                    required
                    onChange={handleFormData}
                    placeholder="Password"
                    className="border p-2 w-full mb-2"
                />
                {errors.password && <p>{errors.password}</p>}
                {errors.general && <p>{errors.general}</p>}
                <input
                    placeholder="Confirm Password"
                    type="password"
                    onChange={(e) =>
                        setFormData({ ...formData, password_confirmation: e.target.value })
                    }
                />

                <button type="submit" className="bg-blue-500 text-white p-2 w-full">
                    Register
                </button>

                <p>
                    I have account. <Link to="/admin/login">Login</Link>
                </p>
            </form>
            <p>
                I have account. <Link to="/login">Login</Link>
            </p>
        </div>
    );
}
