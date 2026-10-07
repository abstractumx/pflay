// Art bought on a trip (Services → Art): what getting it home involves.
// Rules are SAMPLE DATA for the New York → Milan trip, to verify with the airline, the gallery and
// customs before relying on them. Aether shows the estimate; the gallery and customs decide.
import type { Booking, Offer } from "@/lib/api";

type Art = NonNullable<Offer["art"]>;

export const rules = {
  verify: "Sample rules for this trip · verify with the airline, the gallery and customs",
  // Return flight AZ 611 JFK → MXP (ITA Airways economy).
  cabin: { flight: "AZ 611", dims: [55, 35, 25], kg: 8, label: "Cabin bag 55×35×25 cm, 8 kg" },
  checked: { linearCm: 158, kg: 23, label: "Checked bag up to 158 cm (L+W+H), 23 kg" },
  // New York City sales tax is charged when you take the work with you, not when the gallery ships it out of state.
  salesTax: { where: "New York City", rate: 0.08875 },
  vatRefund: { available: false, note: "The US has no tourist VAT refund" },
  home: {
    country: "Italy",
    allowanceEur: 430, // EU duty-free allowance for goods carried by air travellers
    dutyRate: 0, // original works of art enter the EU duty-free
    importVatRate: 0.1, // sample rate for works of art; verify the current Italian rate
  },
  usdToEur: 0.92, // sample exchange rate
  exportLicence: "No licence needed to bring contemporary art from the US to Italy. Leaving the EU with older or high-value cultural goods can need one.",
  aml: "Galleries check ID for sales of €10,000 or more (EU anti-money-laundering rules); bring your passport.",
};

export type Route = "cabin" | "checked" | "ship";

// Can the packed work travel with you on the return flight, or must the gallery ship it?
export function carryOrShip(a: Art): { route: Route; label: string; why: string } {
  if (!a.carry_ok) return { route: "ship", label: "Ship", why: `${a.gallery} doesn't pack it for hand carry` };
  const dims = [a.width_cm, a.height_cm, a.depth_cm].sort((x, y) => y - x);
  const fitsCabin = dims.every((d, i) => d <= [...rules.cabin.dims].sort((x, y) => y - x)[i]) && a.weight_kg <= rules.cabin.kg;
  if (fitsCabin) return { route: "cabin", label: "Fits in the cabin", why: rules.cabin.label };
  const linear = a.width_cm + a.height_cm + a.depth_cm;
  if (linear <= rules.checked.linearCm && a.weight_kg <= rules.checked.kg) return { route: "checked", label: "Checked, fragile", why: rules.checked.label };
  return { route: "ship", label: "Ship", why: "Too large for the flight's bag limits" };
}

// Rough cost of bringing it home, in the offer's currency, plus the home customs line in euros.
export function landedEstimate(price: number, currency: string, a: Art, route: Route) {
  const carried = route !== "ship";
  const salesTax = carried ? price * rules.salesTax.rate : 0;
  const shipping = carried ? 0 : a.ship_price ?? 0;
  const valueEur = (price + shipping) * (currency === "USD" ? rules.usdToEur : 1);
  // Carried: the allowance applies; shipped: import VAT on the whole value (collected by the courier).
  const taxable = carried ? (valueEur > rules.home.allowanceEur ? valueEur : 0) : valueEur;
  const importVatEur = taxable * (rules.home.importVatRate + rules.home.dutyRate);
  return { salesTax, shipping, importVatEur, total: price + salesTax + shipping, carried };
}

export const shippingStatus = (b: Booking) => b.art?.shipping?.status ?? (b.art?.shipping?.method === "carry" ? "carried" : null);
