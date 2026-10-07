import {
  Palette,
  AlarmClock, AlertTriangle, BedDouble, Car, Cloud, Coffee, Euro, Footprints, House, KeyRound, Luggage, Moon,
  Plane, PlaneLanding, PlaneTakeoff, ShieldCheck, Sunrise, Ticket, TrainFront, UtensilsCrossed, WashingMachine, Wifi, type LucideIcon,
} from "lucide-react";
import type { IconName } from "@/lib/data";

export const icons: Record<IconName, LucideIcon> = {
  plane: Plane, cloud: Cloud, luggage: Luggage, bed: BedDouble, car: Car, euro: Euro, home: House,
  shield: ShieldCheck, coffee: Coffee, walk: Footprints, takeoff: PlaneTakeoff, landing: PlaneLanding,
  utensils: UtensilsCrossed, alert: AlertTriangle, moon: Moon, sunrise: Sunrise, wifi: Wifi, key: KeyRound,
  clock: AlarmClock, ticket: Ticket, train: TrainFront, laundry: WashingMachine,
  palette: Palette,
};
