export const getSafeCustomerReturnPath = (value) => {
    if (!value?.startsWith("/") || value.startsWith("//")) return null;
    if (value.startsWith("/login") || value.startsWith("/register")) return null;

    return value;
};

export const continueAfterCustomerAuth = (navigate, returnPath) => {
    const destination = getSafeCustomerReturnPath(returnPath) || "/account";

    if (!destination.startsWith("/account")) {
        window.location.replace(destination);
        return;
    }

    navigate(destination, { replace: true });
};
