import axios from "axios";
import adminApi from "@backend/api/axios";
import { apiUrl } from "@/shared/utils/apiUrl";

const sellerApi = axios.create({
    baseURL: apiUrl("/api/v1"),
    withCredentials: true,
    withXSRFToken: true,
    headers: { Accept: "application/json" },
});
export const bundleApi = (seller) => (seller ? sellerApi : adminApi);
export const prepareBundleSession = () =>
    axios.get(apiUrl("/sanctum/csrf-cookie"), { withCredentials: true });
