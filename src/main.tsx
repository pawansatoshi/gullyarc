import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { App } from "./App";
import { NetworkProvider } from "@/network/NetworkProvider";
import { WalletProvider } from "@/wallet/WalletProvider";
import { I18nProvider } from "@/i18n";
import { PrefsProvider } from "@/prefs/PrefsProvider";
import { Router } from "@/router";
import { registerServiceWorker } from "@/pwa";

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <PrefsProvider>
      <I18nProvider>
        <NetworkProvider>
          <WalletProvider>
            <Router>
              <App />
            </Router>
          </WalletProvider>
        </NetworkProvider>
      </I18nProvider>
    </PrefsProvider>
  </StrictMode>,
);

registerServiceWorker();
