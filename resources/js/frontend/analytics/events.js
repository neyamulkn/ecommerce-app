const EVENT_NAME_PATTERN = /^[a-z][a-z0-9_]{0,39}$/;
const MAX_ITEMS_PER_EVENT = 20;

const compactObject = (value) => Object.fromEntries(
    Object.entries(value).filter(([, item]) => item !== undefined && item !== null && item !== ''),
);

const finiteNumber = (value) => {
    if (value === undefined || value === null || value === '') return undefined;

    const number = Number(value);
    return Number.isFinite(number) ? number : undefined;
};

const defaultCurrency = () => {
    const settings = globalThis.__FRONTEND_SETTINGS__ || {};
    const currency = settings?.default_currency?.code || settings?.site_settings?.currency;

    return currency ? String(currency).trim().toUpperCase() : undefined;
};

export function trackAnalyticsEvent(eventName, parameters = {}) {
    if (!EVENT_NAME_PATTERN.test(String(eventName)) || typeof globalThis.gtag !== 'function') {
        return false;
    }

    globalThis.gtag('event', eventName, compactObject(parameters));

    return true;
}

export function createAnalyticsItem(entity = {}, options = {}) {
    const id = entity?.id ?? entity?.slug;
    const name = entity?.title ?? entity?.name;
    const price = finiteNumber(
        options.price ?? entity?.sale_price ?? entity?.price ?? entity?.adult_price,
    );

    return compactObject({
        item_id: id === undefined || id === null ? undefined : String(id),
        item_name: name ? String(name) : undefined,
        item_category: options.category,
        item_list_id: options.listId,
        item_list_name: options.listName,
        index: finiteNumber(options.index),
        price,
    });
}

export function trackViewItem(entity, options = {}) {
    const item = createAnalyticsItem(entity, options);
    const value = finiteNumber(item.price);

    return trackAnalyticsEvent('view_item', compactObject({
        currency: options.currency || entity?.currency || (value !== undefined ? defaultCurrency() : undefined),
        value,
        items: [item],
    }));
}

export function trackViewItemList(entities = [], options = {}) {
    const items = entities.slice(0, MAX_ITEMS_PER_EVENT).map((entity, index) => createAnalyticsItem(entity, {
        ...options,
        index,
    }));

    if (!items.length) return false;

    return trackAnalyticsEvent('view_item_list', compactObject({
        item_list_id: options.listId,
        item_list_name: options.listName,
        items,
    }));
}

export function trackSelectItem(entity, options = {}) {
    return trackAnalyticsEvent('select_item', compactObject({
        item_list_id: options.listId,
        item_list_name: options.listName,
        items: [createAnalyticsItem(entity, options)],
    }));
}
