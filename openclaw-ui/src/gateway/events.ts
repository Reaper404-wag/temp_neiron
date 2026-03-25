export const GATEWAY_EVENT_UPDATE_AVAILABLE = "update.available";
export type GatewayUpdateAvailableEventPayload = {
  current: string;
  latest: string;
  channel?: string;
};
