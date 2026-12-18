import http from "k6/http";
import { check, sleep } from "k6";

const baseUrl = (__ENV.BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
const paths = (__ENV.PATHS || "/")
    .split(",")
    .map((path) => path.trim())
    .filter(Boolean)
    .map((path) => (path.startsWith("/") ? path : `/${path}`));
const virtualUsers = Number(__ENV.VUS || 10);

export const options = {
    discardResponseBodies: true,
    stages: [
        { duration: __ENV.RAMP_UP || "20s", target: virtualUsers },
        { duration: __ENV.HOLD || "30s", target: virtualUsers },
        { duration: __ENV.RAMP_DOWN || "10s", target: 0 },
    ],
    thresholds: {
        http_req_failed: [`rate<${__ENV.MAX_FAILURE_RATE || 0.01}`],
        http_req_duration: [`p(95)<${__ENV.P95_MS || 750}`, `p(99)<${__ENV.P99_MS || 1500}`],
    },
    summaryTrendStats: ["avg", "med", "p(90)", "p(95)", "p(99)", "max"],
};

export default function () {
    const responses = http.batch(
        paths.map((path, index) => [
            "GET",
            `${baseUrl}${path}`,
            null,
            { tags: { page: `page-${index + 1}` } },
        ])
    );

    responses.forEach((response) => {
        check(response, {
            "response is successful": (result) => result.status >= 200 && result.status < 400,
        });
    });

    sleep(Number(__ENV.THINK_TIME || 1));
}
