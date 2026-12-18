/** The signed-in customer's area (/account and its sections), which the site layouts show without the footer. */
export const isAccountPage = (pathname) => /^\/account(\/|$)/.test(String(pathname || ''));

// A theme's Account tab opens the account menu sheet the host app renders (see CustomerAccountMenuHost).
export const ACCOUNT_MENU_EVENT = 'customer-account-menu:open';

export const openCustomerAccountMenu = () => window.dispatchEvent(new CustomEvent(ACCOUNT_MENU_EVENT));
