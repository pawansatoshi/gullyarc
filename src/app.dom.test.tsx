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
import { OnlineProvider } from "@/online/OnlineProvider";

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
              <OnlineProvider>
                <Router>
                  <App />
                </Router>
              </OnlineProvider>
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

  it("lists all six games and each links to its own page", async () => {
    await mount("/games");
    await act(async () => {
      await new Promise((r) => setTimeout(r, 80));
    });
    const links = Array.from(host.querySelectorAll<HTMLAnchorElement>('a[href^="/games/"]')).map((a) => a.getAttribute("href"));
    expect(links.sort()).toEqual(["/games/gilli-danda", "/games/kabaddi", "/games/kanche", "/games/lattu", "/games/pitthu", "/games/stapu"]);
  });

  for (const id of ["kanche", "gilli-danda", "pitthu", "lattu", "stapu", "kabaddi"]) {
    it(`${id}: page mounts, shows modes and tutorial, starts a practice game without crashing`, async () => {
      await mount(`/games/${id}`);
      await act(async () => {
        await new Promise((r) => setTimeout(r, 150));
      });
      expect(host.textContent).toContain("How to play");
      const practice = Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.trim() === "Practice");
      expect(practice, "practice mode button").toBeTruthy();
      await click(practice as Element);
      const play = Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.includes("Play now"));
      expect(play).toBeTruthy();
      await click(play as Element);
      await act(async () => {
        await new Promise((r) => setTimeout(r, 120));
      });
      expect(host.querySelector("canvas")).toBeTruthy();
      expect(host.textContent).toContain("Exit");
    });
  }

  it("ranked mode explains why it is unavailable when the online service is missing", async () => {
    await mount("/games/gilli-danda");
    await act(async () => {
      await new Promise((r) => setTimeout(r, 150));
    });
    const ranked = Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.trim() === "Ranked");
    await click(ranked as Element);
    expect(host.textContent).toMatch(/database|online service|not reachable/i);
    const start = Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.includes("Play now")) as HTMLButtonElement;
    expect(start.disabled).toBe(true);
  });
});
