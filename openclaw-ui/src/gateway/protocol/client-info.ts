export const GATEWAY_CLIENT_IDS = {
    WEBCHAT_UI: "webchat-ui",
    CONTROL_UI: "openclaw-control-ui",
    WEBCHAT: "webchat",
    CLI: "cli",
    GATEWAY_CLIENT: "gateway-client",
    MACOS_APP: "openclaw-macos",
    IOS_APP: "openclaw-ios",
    ANDROID_APP: "openclaw-android",
    NODE_HOST: "node-host",
    TEST: "test",
    FINGERPRINT: "fingerprint",
    PROBE: "openclaw-probe",
} as const;
export type GatewayClientId = (typeof GATEWAY_CLIENT_IDS)[keyof typeof GATEWAY_CLIENT_IDS]
export const GATEWAY_CLIENT_NAMES = {
    WEBCHAT_UI: "webchat-ui",
    CONTROL_UI: "openclaw-control-ui",
    WEBCHAT: "webchat",
    CLI: "cli",
    GATEWAY_CLIENT: "gateway-client",
    MACOS_APP: "openclaw-macos",
    IOS_APP: "openclaw-ios",
    ANDROID_APP: "openclaw-android",
    NODE_HOST: "node-host",
    TEST: "test",
    FINGERPRINT: "fingerprint",
    PROBE: "openclaw-probe",
} as const;
export type GatewayClientName = GatewayClientId
export const GATEWAY_CLIENT_MODES = {
    WEBCHAT: "webchat",
    CLI: "cli",
    UI: "ui",
    BACKEND: "backend",
    NODE: "node",
    PROBE: "probe",
    TEST: "test",
} as const;
export type GatewayClientMode = (typeof GATEWAY_CLIENT_MODES)[keyof typeof GATEWAY_CLIENT_MODES]
export type GatewayClientInfo = {
    id: GatewayClientId;
    displayName?: string;
    version: string;
    platform: string;
    deviceFamily?: string;
    modelIdentifier?: string;
    mode: GatewayClientMode;
    instanceId?: string;
};
export const GATEWAY_CLIENT_CAPS = {
    TOOL_EVENTS: "tool-events",
} as const;
export type GatewayClientCap = (typeof GATEWAY_CLIENT_CAPS)[keyof typeof GATEWAY_CLIENT_CAPS]
export function normalizeGatewayClientId(raw?: string | null): GatewayClientId | undefined { return {} as any; }
export function normalizeGatewayClientName(raw?: string | null): GatewayClientName | undefined { return {} as any; }
export function normalizeGatewayClientMode(raw?: string | null): GatewayClientMode | undefined { return {} as any; }
export function hasGatewayClientCap(caps: string[] | null | undefined, cap: GatewayClientCap): boolean { return {} as any; }