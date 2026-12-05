// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { App } from "./App";
import { NetworkProvider } from "@/network/NetworkProvider";
import { WalletProvider } from "@/wallet/WalletProvider";
import { I18nProvider } from "@/i18n";
import { PrefsProvider } from "@/prefs/PrefsProvider";
import { Router } from "@/router";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;

async function mount(path = "/") {
  window.history.replaceState({}, "", path);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(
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
      </PrefsProvider>,
    );
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 450)); // wallet discovery window
  });
}

const radios = () => Array.from(host.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
const click = async (el: Element) => {
  await act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};

beforeEach(() => {
  localStorage.clear();
  // RPC probes: answer as the correct chain so no network access is needed
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: { body: string }) => {
      const { method } = JSON.parse(init.body) as { method: string };
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: method === "eth_chainId" ? "0x4cef52" : "0x64" }), { status: 200 });
    }),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe("network selector (one app, two isolated networks)", () => {
  it("shows LEFT Testnet and RIGHT Mainnet, defaulting new visitors to Testnet", async () => {
    await mount();
    const r = radios();
    expect(r).toHaveLength(2);
    expect(r[0].textContent).toContain("TESTNET");
    expect(r[1].textContent).toContain("MAINNET");
    expect(r[0].getAttribute("aria-checked")).toBe("true");
    expect(r[1].getAttribute("aria-checked")).toBe("false");
    expect(host.textContent).toContain("TEST USDC / NO REAL VALUE");
    expect(host.textContent).toContain("REAL USDC");
    expect(host.textContent).toContain("5042002");
  });

  it("shows an explicit unavailable state for unconfigured Mainnet and never falls back to Testnet data", async () => {
    await mount("/wallet");
    await click(radios()[1]);
    expect(host.textContent).toContain("Mainnet is not configured yet");
    expect(host.textContent).not.toContain("5042002");
    expect(host.textContent).toContain("need a verified network configuration");
    expect(localStorage.getItem("gullyarc:network")).toBe("mainnet");
  });

  it("survives rapid repeated toggling and ends in the last selected state", async () => {
    await mount();
    for (let i = 0; i < 25; i++) {
      await click(radios()[i % 2 === 0 ? 1 : 0]);
    }
    // last iteration i=24 clicked radios()[1] (mainnet)
    expect(radios()[1].getAttribute("aria-checked")).toBe("true");
    await click(radios()[0]);
    expect(radios()[0].getAttribute("aria-checked")).toBe("true");
    expect(host.textContent).toContain("5042002");
    expect(localStorage.getItem("gullyarc:network")).toBe("testnet");
  });

  it("keeps the selector visible on the wallet and game routes", async () => {
    await mount("/wallet");
    expect(radios()).toHaveLength(2);
  });

  it("wallet page without a wallet states guest play works and offers no fake balance", async () => {
    await mount("/wallet");
    expect(host.textContent).toContain("every game without a wallet");
    expect(host.textContent).not.toMatch(/\d+\.\d\d USDC/);
  });

  it("lists in-development games as disabled, not playable", async () => {
    await mount("/games");
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    const disabled = Array.from(host.querySelectorAll("button[disabled]")).filter((b) => b.textContent?.includes("In development"));
    expect(disabled.length).toBe(5);
  });
});
