export type { DeviceAuthEntry, DeviceAuthStore } from "./device-auth.js"
export type DeviceAuthStoreAdapter = {
    readStore: () => DeviceAuthStore | null;
    writeStore: (store: DeviceAuthStore) => void;
};
export function loadDeviceAuthTokenFromStore(params: {
    adapter: DeviceAuthStoreAdapter;
    deviceId: string;
    role: string;
}): DeviceAuthEntry | null { return {} as any; }
export function storeDeviceAuthTokenInStore(params: {
    adapter: DeviceAuthStoreAdapter;
    deviceId: string;
    role: string;
    token: string;
    scopes?: string[];
}): DeviceAuthEntry { return {} as any; }
export function clearDeviceAuthTokenFromStore(params: {
    adapter: DeviceAuthStoreAdapter;
    deviceId: string;
    role: string;
}): void { return {} as any; }