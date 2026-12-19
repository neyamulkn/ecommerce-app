/** Opens the gateway's page. Coming back with the browser's Back button shows a fresh page, not a frozen button. */
export function leaveToGateway(url) {
    window.addEventListener("pageshow", (event) => event.persisted && window.location.reload());
    window.location.assign(url);
}
