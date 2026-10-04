const eur0 = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const eur2 = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" });

export const euro = (value: number, cents = false) => (cents ? eur2 : eur0).format(value);

export const percent = (value: number) =>
  `${value >= 0 ? "+" : ""}${(value * 100).toFixed(1)}%`;

export const initials = (name: string) =>
  name.split(" ").map((part) => part[0]).join("");
