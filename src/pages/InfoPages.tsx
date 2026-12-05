import { Link } from "@/router";
import { useNetwork } from "@/network/NetworkProvider";
import type { FeatureFlags } from "@/config/types";

const FEATURE_LABELS: Array<[keyof FeatureFlags, string]> = [
  ["publicReads", "Public reads"],
  ["walletConnect", "Wallet connection"],
  ["usdcTransfer", "USDC transfers"],
  ["faucet", "Test faucet"],
  ["contracts", "GullyArc contracts"],
  ["rankedPlay", "Ranked play"],
  ["tournaments", "Free tournaments"],
  ["rewards", "Reward claims"],
  ["checkout", "Checkout"],
];

export function Readiness() {
  const { network } = useNetwork();
  if (!network) return <p className="notice-warn text-sm">No verified configuration for this network, so nothing is marked ready.</p>;
  return (
    <ul className="divide-y text-sm" style={{ borderColor: "var(--line)" }}>
      {FEATURE_LABELS.map(([k, label]) => {
        const r = network.flags[k];
        return (
          <li key={k} className="flex items-start justify-between gap-3 py-2">
            <div>
              <p className="font-semibold">{label}</p>
              {r.reason && <p className="text-xs muted">{r.reason}</p>}
            </div>
            <span className="chip shrink-0" style={r.state === "live" ? { background: "var(--test)", color: "#fff" } : undefined}>
              {r.state === "live" ? "Live" : r.state === "gated" ? "Gated" : "Unavailable"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function NotFoundPage() {
  return (
    <section className="space-y-3 text-center">
      <h1 className="display text-2xl font-bold">Page not found</h1>
      <Link to="/" className="btn-primary">Home</Link>
    </section>
  );
}
