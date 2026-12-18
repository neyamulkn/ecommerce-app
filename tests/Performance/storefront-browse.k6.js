import http from "k6/http";
import { check, sleep } from "k6";

const baseUrl = (__ENV.BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
const virtualUsers = Number(__ENV.VUS || 100);
const productSlug = __ENV.PRODUCT_SLUG || "";
const offerSlug = __ENV.OFFER_SLUG || "";
const includeOfferPages = __ENV.INCLUDE_OFFERS === "1";
const durationThresholds = [
    `p(95)<${__ENV.P95_MS || 750}`,
    `p(99)<${__ENV.P99_MS || 1500}`,
];
const thresholds = {
    http_req_failed: [`rate<${__ENV.MAX_FAILURE_RATE || 0.01}`],
    http_req_duration: durationThresholds,
    "http_req_duration{page:products}": durationThresholds,
};

if (productSlug) {
    thresholds["http_req_duration{page:product-details}"] = durationThresholds;
}

if (includeOfferPages) {
    thresholds["http_req_duration{page:offers}"] = durationThresholds;
}

if (includeOfferPages && offerSlug) {
    thresholds["http_req_duration{page:offer-details}"] = durationThresholds;
    thresholds["http_req_duration{page:offer-items}"] = durationThresholds;
}

export const options = {
    discardResponseBodies: true,
    stages: [
        { duration: __ENV.RAMP_UP || "30s", target: virtualUsers },
        { duration: __ENV.HOLD || "1m", target: virtualUsers },
        { duration: __ENV.RAMP_DOWN || "15s", target: 0 },
    ],
    thresholds,
    summaryTrendStats: ["avg", "med", "p(90)", "p(95)", "p(99)", "max"],
};

export default function () {
    const requests = [
        [
            "GET",
            `${baseUrl}/api/v1/ecommerce/products?page=1`,
            null,
            { tags: { page: "products" } },
        ],
    ];

    if (productSlug) {
        requests.push([
            "GET",
            `${baseUrl}/api/v1/ecommerce/products/${encodeURIComponent(productSlug)}`,
            null,
            { tags: { page: "product-details" } },
        ]);
    }

    if (includeOfferPages) {
        requests.push(["GET", `${baseUrl}/api/v1/offers`, null, { tags: { page: "offers" } }]);
    }

    if (includeOfferPages && offerSlug) {
        requests.push([
            "GET",
            `${baseUrl}/api/v1/offers/${encodeURIComponent(offerSlug)}`,
            null,
            { tags: { page: "offer-details" } },
        ]);
        requests.push([
            "GET",
            `${baseUrl}/api/v1/offers/${encodeURIComponent(offerSlug)}/items?page=1`,
            null,
            { tags: { page: "offer-items" } },
        ]);
    }

    const responses = http.batch(requests);
    responses.forEach((response) => {
        check(response, {
            "response is successful": (result) => result.status >= 200 && result.status < 300,
        });
    });

    sleep(Number(__ENV.THINK_TIME || 1));
}
