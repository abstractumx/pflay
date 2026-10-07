"use client";

import Link from "next/link";
import { useEffect } from "react";
import { BadgePercent, BookUser, CreditCard, Star, Ticket, type LucideIcon } from "lucide-react";
import { SectionLabel, SegmentMeter, StatusPill } from "@/components/ui";
import { useHashParam } from "@/app/business/parts";
import { branchOf, budgetStatus, company, currentQuarter } from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import { euro } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useTrip } from "@/lib/store";
import { lensName, useLens } from "@/lib/lens";
import {
  branchName, daysLeft, expiringSoon, kindLabel, local, portfolioMoney, portfolioOf, portfolios, sampleFx, walletItems,
  type ItemKind, type PortfolioId, type WalletItem,
} from "@/lib/wallet";

const kindIcon: Record<ItemKind, LucideIcon> = { pass: Ticket, document: BookUser, loyalty: Star, rate: BadgePercent, card: CreditCard };
const kinds: ItemKind[] = ["pass", "document", "loyalty", "rate", "card"];

// The multi-portfolio wallet: Personal and one portfolio per branch, each with its credentials and a read-only money
// view. Selection in the hash (#p=nyc), shared with the second nav column. Moving an item writes a Business Journey
// entry; moving a pass also moves its spend to that branch's budget (or out of company spend). Spec: §2, §5.17.
export default function Wallet() {
  const { nodes, business, archived, walletHome, moveWalletItem, updateNode } = useTrip();
  const { record } = useBusiness();
  const { lens } = useLens();
  const [sel] = useHashParam("p");
  // Personal view: the Personal portfolio; Business view: one per branch, opening on the trip's branch.
  const shown = portfolios.filter((p) => (p.id === "personal") === (lens === "personal"));
  const fallback: PortfolioId = lens === "personal" ? "personal" : business?.branchId ?? shown[0].id;
  const selected: PortfolioId = shown.some((p) => p.id === sel) ? sel! : fallback;
  const items = walletItems(nodes, business, walletHome);

  // Same-page selection: set the hash and tell every listener (this page, the nav column).
  const select = (id: PortfolioId) => {
    history.replaceState(null, "", `#p=${id}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  };
  const pick = (id: PortfolioId) => { haptic("selection"); select(id); };
  // Opening without a hash, or with a portfolio of the other view: show this view's default, and say so in the hash.
  useEffect(() => {
    const t = setTimeout(() => { if (selected !== sel) select(selected); }, 0);
    return () => clearTimeout(t);
  }, [selected, sel]);

  const move = (item: WalletItem, to: PortfolioId) => {
    if (to === item.home || archived || !item.movable) return;
    haptic("success");
    if (item.node) updateNode(item.node, to === "personal" ? { companyPaid: false } : { companyPaid: true, chargeTo: to === business?.branchId ? undefined : to });
    else moveWalletItem(item.id, to);
    const target = to === "personal" ? null : branchOf(to);
    const spend = item.amount ? ` · ${euro(item.amount)} ${target ? `now on ${target.costCenter}` : "left out of company spend"}` : "";
    record({
      kind: "Travel", lane: 1, branchId: target?.id ?? (item.home !== "personal" ? item.home : business?.branchId ?? company.hq),
      href: `/wallet#p=${to}`, amount: item.amount, status: "info",
      title: `Wallet · ${item.title} → ${branchName(to)}`, detail: `Moved from ${branchName(item.home)}${spend}`,
    });
  };

  return (
    <div className="space-y-6">
      <ul className="grid grid-cols-2 gap-2 md:grid-cols-4" aria-label={`Portfolios · ${lensName[lens]} view`}>
        {shown.map((p) => {
          const m = portfolioMoney(p.id, nodes, business, archived);
          const mine = items.filter((i) => i.home === p.id);
          const soon = mine.filter(expiringSoon).length;
          const on = p.id === selected;
          return (
            <li key={p.id}>
              <button onClick={() => pick(p.id)} aria-pressed={on}
                className={`glass block w-full space-y-1.5 p-3 text-left ${on ? "live" : "hover:bg-white/[0.02]"}`}>
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-sm font-semibold uppercase tracking-[0.14em]">{p.name}</span>
                  <span className="num text-[10px] text-label-3">{p.code} · {p.currency}</span>
                </span>
                {m.budget
                  ? <SegmentMeter value={Math.min(1, m.budget.used)} segments={14} label={`${p.name} budget used`}
                      color={m.budget.used > 0.9 ? "var(--watch)" : "var(--live)"} />
                  : <span className="block h-2.5" aria-hidden />}
                <span className="hud-label block text-label-3">
                  {mine.length} item{mine.length === 1 ? "" : "s"}{m.tripSpend ? ` · trip ${euro(m.tripSpend)}` : ""}{m.budget ? ` · ${Math.round(m.budget.used * 100)}% ${currentQuarter}` : ""}
                </span>
                {soon > 0 && <StatusPill status="watch" text={`${soon} expiring`} />}
              </button>
            </li>
          );
        })}
      </ul>

      <Portfolio id={selected} items={items.filter((i) => i.home === selected)} onMove={move} />
      <p className="hud-label text-label-3">
        Sample data · FX are sample rates · Aether holds no money and stores no card numbers · passes come from the Journey Timeline
      </p>
    </div>
  );
}

function Portfolio({ id, items, onMove }: { id: PortfolioId; items: WalletItem[]; onMove: (i: WalletItem, to: PortfolioId) => void }) {
  const { nodes, business, archived } = useTrip();
  const m = portfolioMoney(id, nodes, business, archived);
  const p = portfolioOf(id);

  return (
    <section className="space-y-4" aria-label={`${p.name} portfolio`}>
      <SectionLabel code={p.code}>{p.name} portfolio · {p.currency}{p.currency !== "EUR" ? ` · sample rate €1 = ${sampleFx[p.currency]} ${p.currency}` : ""}</SectionLabel>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {m.budget ? (
          <>
            <div className="glass space-y-1.5 p-3">
              <p className="hud-label text-label-3">Budget {p.costCenter} · {currentQuarter}</p>
              <p className="num text-lg">{euro(m.budget.actual)} <span className="text-sm text-label-3">/ {euro(m.budget.plan)}</span></p>
              <SegmentMeter value={Math.min(1, m.budget.used)} label={`${p.name} budget used`} color={m.budget.used > 0.9 ? "var(--watch)" : "var(--live)"} />
              <p className="flex items-center gap-2 text-xs text-label-2">
                <StatusPill status={budgetStatus(m.budget.used, false)} text={`${Math.round(m.budget.used * 100)}% used`} />
                <span className="num">{euro(m.budget.left)} left · {local(m.budget.left, p.currency)}</span>
              </p>
            </div>
            <div className="glass space-y-1.5 p-3">
              <p className="hud-label text-label-3">This trip, charged here</p>
              <p className="num text-lg">{euro(m.tripSpend)} <span className="text-sm text-label-3">{p.currency !== "EUR" ? local(m.tripSpend, p.currency) : ""}</span></p>
              <p className="text-xs text-label-2">{m.spendNodes.length} expense{m.spendNodes.length === 1 ? "" : "s"} · <Link href="/business/budget" className="text-live">Budget →</Link></p>
            </div>
            <div className="glass space-y-1.5 p-3">
              <p className="hud-label text-label-3">To settle</p>
              <p className="num text-lg">{euro(m.toSettle)}</p>
              <p className="text-xs text-label-2">
                {archived ? "Trip archived · settled through " : m.toSettle ? "Settles after the trip is archived · " : "Nothing charged here · "}
                <Link href="/business/processes/fin-travel-expenses" className="text-live">FIN-14 →</Link>
              </p>
            </div>
          </>
        ) : (
          <div className="glass space-y-1.5 p-3 md:col-span-3">
            <p className="hud-label text-label-3">Paid personally on this trip</p>
            <p className="num text-lg">{euro(m.tripSpend)}</p>
            <p className="text-xs text-label-2">Not company spend: {m.spendNodes.length} expense{m.spendNodes.length === 1 ? "" : "s"}{business ? "" : " · the trip is personal"}.</p>
          </div>
        )}
      </div>

      {items.length === 0 && <p className="glass p-4 text-sm text-label-2">Nothing in this portfolio yet. Move a pass or credential here from another portfolio.</p>}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {kinds.filter((k) => items.some((i) => i.kind === k)).map((k) => (
          <section key={k} className="space-y-2">
            <SectionLabel>{kindLabel[k]}</SectionLabel>
            <ul className="glass divide-y divide-separator">
              {items.filter((i) => i.kind === k).map((i) => <Row key={i.id} item={i} onMove={onMove} />)}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}

function Row({ item, onMove }: { item: WalletItem; onMove: (i: WalletItem, to: PortfolioId) => void }) {
  const { archived } = useTrip();
  const Icon = kindIcon[item.kind];
  const days = daysLeft(item);
  return (
    <li className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 px-4 py-3">
      <Icon size={18} className="mt-0.5 text-accent" aria-hidden />
      <div className="min-w-0">
        <p>{item.title}</p>
        <p className="text-sm text-label-2">{item.detail}</p>
      </div>
      <div className="col-start-2 flex flex-wrap items-center gap-3">
        {days !== null && days < 0 && <StatusPill status="delayed" text="Expired" />}
        {days !== null && days >= 0 && days <= 90 && <StatusPill status="watch" text={`${days} d left`} />}
        {item.amount ? <span className="num text-sm">{euro(item.amount)}</span> : null}
        {item.node && <Link href={`/trips/journey#node=${item.node}`} className="hud-label text-live">On timeline →</Link>}
        {item.movable ? (
          <select value={item.home} disabled={archived} onChange={(e) => onMove(item, e.target.value)} aria-label={`Move ${item.title} to`}
            className="hud-label border border-line bg-black px-1.5 py-1 text-label-2 outline-none focus:border-live disabled:opacity-40">
            {portfolios.map((p) => <option key={p.id} value={p.id}>{p.id === item.home ? `In ${p.name}` : `Move to ${p.name}`}</option>)}
          </select>
        ) : <span className="hud-label text-label-3">Stays personal</span>}
      </div>
    </li>
  );
}
