"use client";

import { useSyncExternalStore } from "react";
import AgentSphere from "@/components/dev/AgentSphere";
import DevOpsBoard from "@/components/dev/DevOpsBoard";
import { Section, WithBoard } from "@/components/dev/parts";

// SEC-07.2 DevOps players. The picked agent lives in the hash (`#agent=pflay-web`), so the funnel's agent chips
// open it here and a reload keeps it.

const onHash = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};
const useHash = () => useSyncExternalStore(onHash, () => window.location.hash, () => "");

function pick(name: string | null) {
  const url = `${window.location.pathname}${window.location.search}${name ? `#agent=${encodeURIComponent(name)}` : ""}`;
  window.history.replaceState(null, "", url);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

export default function DevOps() {
  const hash = useHash();
  const selected = hash.match(/agent=([^&]+)/)?.[1];
  const name = selected ? decodeURIComponent(selected) : null;
  return (
    <WithBoard>
      {(d, status) => (
        <Section code="07.2" title="DevOps players" eyebrow={status}
          subtitle="Each agent in its stage of the loop: what it is doing now and how it performed over the window. Click one to open its detail and status update; the Agent Sphere beside them shows who works with whom.">
          <div className="grid gap-4 2xl:grid-cols-[1fr_420px]">
            <DevOpsBoard devops={d.devops} agents={d.agents} work={d.work} selected={name && d.work[name] ? name : null} onSelect={pick} />
            <div className="2xl:sticky 2xl:top-28 2xl:self-start"><AgentSphere sphere={d.sphere} selected={name} onSelect={pick} /></div>
          </div>
        </Section>
      )}
    </WithBoard>
  );
}
