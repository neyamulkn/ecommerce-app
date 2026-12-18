import { toast } from "react-toastify";

export const toastNotify = {
  success: (message) =>
    toast.success(message || "Success!", { icon: "✅" }),
  error: (message) =>
    toast.error(message || "Something went wrong!", { icon: "❌" }),
  warning: (message) =>
    toast.warning(message || "Please check your input!", { icon: "⚠️" }),
  info: (message) =>
    toast.info(message || "Info", { icon: "ℹ️" }),
};
