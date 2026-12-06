import type { PaymentMethod } from '../../types/trip';

/** Payment method of the previous entry — one less tap when logging a string of cash spends. */
const METHOD_KEY = 'travel-planner:last-payment-method';

export const rememberedMethod = (): PaymentMethod => {
  try {
    const v = localStorage.getItem(METHOD_KEY);
    return v === 'transfer' || v === 'card' ? v : 'cash';
  } catch {
    return 'cash';
  }
};

export const rememberMethod = (method: PaymentMethod) => {
  localStorage.setItem(METHOD_KEY, method);
};
