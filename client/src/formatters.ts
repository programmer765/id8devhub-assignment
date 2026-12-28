export const money = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD" });
export const compact = (n: number) =>
  n.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 2 });
