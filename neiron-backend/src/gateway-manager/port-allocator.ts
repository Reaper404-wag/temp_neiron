import { prisma } from "../lib/prisma.js";

const PORT_BASE = 19000;
const MAX_SLOTS = 100;

export function slotToGatewayPort(slot: number): number {
  return PORT_BASE + slot * 2;
}

export function slotToBridgePort(slot: number): number {
  return PORT_BASE + slot * 2 + 1;
}

export async function allocateSlot(): Promise<number> {
  const used = await prisma.$queryRaw<{ port_slot: number }[]>`
    SELECT port_slot FROM user_gateways ORDER BY port_slot
  `;
  const usedSet = new Set(used.map((r) => r.port_slot));
  for (let i = 0; i < MAX_SLOTS; i++) {
    if (!usedSet.has(i)) return i;
  }
  throw new Error("No available gateway slots (max 100)");
}
