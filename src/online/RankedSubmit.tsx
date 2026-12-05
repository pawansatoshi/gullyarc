import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { apiCall, type Challenge, type SubmitResult } from "./api";
import { useNetwork } from "@/network/NetworkProvider";
import { useI18n } from "@/i18n";

/** Sends the recorded inputs (never a client-computed score) for server-side replay and verification. */
export function RankedSubmit({ challenge, inputs, score }: { challenge: Challenge; inputs: unknown[]; score: number }) {
  const { network } = useNetwork();
  const { t } = useI18n();
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [result, setResult] = useState<SubmitResult>();
  const [error, setError] = useState<string>();

  const submit = async () => {
    if (!network) return;
    setState("sending");
    const r = await apiCall<SubmitResult>("submit", { method: "POST", chainId: network.chainId, body: { challengeId: challenge.id, inputs } });
    if (r.ok) {
      setResult(r.data);
      setState("done");
    } else {
      setError(r.error);
      setState("error");
    }
  };

  return (
    <div className="notice space-y-2 text-sm" aria-live="polite">
      {state === "idle" && (
        <>
          <p>{t("online.localScore")} <span className="tnum font-bold">{score}</span>. {t("online.serverReplay")}</p>
          <button className="btn-primary w-full" onClick={() => void submit()}><ShieldCheck size={16} /> {t("online.submit")}</button>
        </>
      )}
      {state === "sending" && <p>{t("common.loading")}</p>}
      {state === "done" && result && (
        <p>
          {result.status === "verified"
            ? `${t("online.verified")}: ${result.score}${result.rank ? ` · #${result.rank}` : ""}`
            : `${t("online.rejected")}: ${result.reason ?? ""}`}
        </p>
      )}
      {state === "error" && (
        <>
          <p style={{ color: "var(--danger)" }}>{error}</p>
          <button className="btn-soft" onClick={() => void submit()}>{t("common.retry")}</button>
        </>
      )}
    </div>
  );
}
