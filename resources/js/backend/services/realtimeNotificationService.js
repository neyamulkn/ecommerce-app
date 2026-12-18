import { apiUrl } from "@/shared/utils/apiUrl";

import api from "@backend/api/axios";
import { getAdminToken } from "@backend/lib/adminSession";

let echo = null;
let currentConfigKey = null;
let currentAuthToken = null;
let EchoClass = null;
let PusherClass = null;

async function loadEchoDependencies() {
    if (EchoClass && PusherClass) {
        return;
    }

    const [echoModule, pusherModule] = await Promise.all([
        import("laravel-echo"),
        import("pusher-js"),
    ]);

    EchoClass = echoModule.default;
    PusherClass = pusherModule.default;
    window.Pusher = PusherClass;
}

function authHeaders() {
    const token = authToken();

    return {
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
}

function authToken() {
    return getAdminToken() || "";
}

function configKey(config) {
    return JSON.stringify({
        provider: config.provider,
        key: config.key,
        wsHost: config.wsHost,
        wsPort: config.wsPort,
        forceTLS: config.forceTLS,
        cluster: config.cluster,
    });
}

function echoOptions(config) {
    const shared = {
        broadcaster: config.provider,
        key: config.key,
        wsHost: config.wsHost || undefined,
        wsPort: config.wsPort || undefined,
        wssPort: config.wssPort || config.wsPort || undefined,
        forceTLS: Boolean(config.forceTLS),
        enabledTransports: ["ws", "wss"],
        authEndpoint: apiUrl("/broadcasting/auth"),
        auth: {
            headers: authHeaders(),
        },
    };

    if (config.provider === "pusher") {
        return {
            ...shared,
            cluster: config.cluster || "mt1",
        };
    }

    return shared;
}

export async function getEcho() {
    const response = await api.get("/settings/realtime/client-config");
    const config = response.data?.data || {};

    if (!config.enabled || !config.key || !config.provider) {
        return null;
    }

    const nextConfigKey = configKey(config);
    const nextAuthToken = authToken();

    if (echo && currentConfigKey === nextConfigKey && currentAuthToken === nextAuthToken) {
        return echo;
    }

    if (echo) {
        echo.disconnect();
    }

    await loadEchoDependencies();

    echo = new EchoClass(echoOptions(config));
    currentConfigKey = nextConfigKey;
    currentAuthToken = nextAuthToken;

    return echo;
}

export async function subscribeToDatabaseNotifications(userId, onNotification) {
    const client = await getEcho();

    if (!client || !userId) {
        return () => {};
    }

    const channelName = `notifications.${userId}`;
    const channel = client.private(channelName);

    channel.listen(".database.notification.created", onNotification);

    return () => {
        channel.stopListening(".database.notification.created");
        client.leave(channelName);
    };
}
