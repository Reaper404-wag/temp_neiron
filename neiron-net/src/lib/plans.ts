export interface Plan {
  id: string;
  name: string;
  price: number; // рубли
  trial: boolean;
}

export const PLANS: Record<string, Plan> = {
  standard: {
    id: 'standard',
    name: 'Стандарт',
    price: 2900,
    trial: true,
  },
  business: {
    id: 'business',
    name: 'Бизнес',
    price: 30000,
    trial: true,
  },
  vip: {
    id: 'vip',
    name: 'VIP',
    price: 0,
    trial: false,
  },
};

export function getPlan(planId: string): Plan | undefined {
  return PLANS[planId];
}
