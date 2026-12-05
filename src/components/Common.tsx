import type { ReactNode } from "react";
import { AlertTriangle, Inbox, Loader2 } from "lucide-react";
import { useNetwork } from "@/network/NetworkProvider";
import { useOnline } from "@/online/OnlineProvider";
import { useI18n } from "@/i18n";

export function Loading() {
  const { t } = useI18n();
  return (
    <div className="skeleton h-24" role="status" aria-busy="true" aria-label={t("common.loading")}>
      <span className="sr-only">{t("common.loading")}</span>
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="notice-bad flex items-start gap-2" role="alert">
      <AlertTriangle size={16} className="mt-0.5 shrink-0" />
      <div className="space-y-2">
        <p>{message}</p>
        {onRetry && <button className="btn-soft !min-h-[36px]" onClick={onRetry}>{t("common.retry")}</button>}
      </div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="card-pad flex items-center gap-3 text-sm muted">
      <Inbox size={18} className="shrink-0" />
      <div>{children}</div>
    </div>
  );
}

/** Explains honestly when a network-scoped online feature cannot run. */
export function OnlineGate({ children }: { children: ReactNode }) {
  const { network } = useNetwork();
  const online = useOnline();
  const { t } = useI18n();
  if (!network) return <ErrorBox message={t("net.unavailableBody")} />;
  if (online.status === undefined) return <Loading />;
  if (online.status === "unreachable") return <Empty>{t("online.unreachable")}</Empty>;
  if (online.status.db !== "connected") return <Empty>{t("online.noDb")}</Empty>;
  return <>{children}</>;
}

export function SignInPrompt() {
  const online = useOnline();
  const { t } = useI18n();
  return (
    <div className="notice space-y-2 text-sm">
      <p>{t("online.rankedNeedsSignIn")}</p>
      <button className="btn-primary" disabled={online.busy} onClick={() => void online.signIn()}>
        {online.busy ? <Loader2 size={16} className="animate-spin" /> : null}
        {t("online.signIn")}
      </button>
      {online.error && <p style={{ color: "var(--danger)" }}>{online.error}</p>}
    </div>
  );
}

export const shortAddr = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
