// The demo "database": the store's current state (saved in localStorage). Endpoints whose data changes while you use
// the demo (stock, serials, posts) read it from here, so a sale in the pharmacy shows up on the public page too.
// Fixed reference data lives in ./data/*.json instead. Real build: Laravel reads MySQL.

let read = () => ({});

/** Called once by StoreProvider. */
export const bindDb = (fn) => {
    read = fn;
};

export const db = () => read();
