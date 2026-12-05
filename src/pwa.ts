/**
 * Registers the service worker in production builds only (never in dev, so HMR and preview stay clean).
 * The worker caches the static shell and game bundles. It never caches API, RPC, wallet or admin traffic.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .then((reg) => {
        reg.addEventListener("updatefound", () => {
          const w = reg.installing;
          w?.addEventListener("statechange", () => {
            if (w.state === "installed" && navigator.serviceWorker.controller) {
              window.dispatchEvent(new CustomEvent("gullyarc:update-ready"));
            }
          });
        });
      })
      .catch(() => {
        /* offline practice simply stays unavailable */
      });
  });
}
