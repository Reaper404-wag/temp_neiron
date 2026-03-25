export type DeviceAuthPayload = {
  deviceId: string;
  signature: string;
  timestamp: number;
};

export function buildDeviceAuthPayload(
  privateKey: string,
  payload: string
): Promise<string> {
  return Promise.resolve(payload);
}

export type DeviceAuthStore = {
  deviceId: string;
  privateKey: string;
  publicKey: string;
};
