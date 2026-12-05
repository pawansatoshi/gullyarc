import type { NetworkConfig } from "@/config/types";

export interface Eip1193Provider {
  request(args: { method: string; params?: unknown[] | object }): Promise<unknown>;
  on?(event: string, handler: (...args: never[]) => void): void;
  removeListener?(event: string, handler: (...args: never[]) => void): void;
}

export interface DiscoveredWallet {
  uuid: string;
  name: string;
  icon: string;
  rdns: string;
  provider: Eip1193Provider;
}

declare global {
  interface Window {
    ethereum?: Eip1193Provider & { isMetaMask?: boolean };
  }
}

/** EIP-6963 discovery. Resolves after a short window with every announced wallet. */
export function discoverWallets(windowMs = 400): Promise<DiscoveredWallet[]> {
  return new Promise((resolve) => {
    const found = new Map<string, DiscoveredWallet>();
    const onAnnounce = (e: Event) => {
      const d = (e as CustomEvent<{ info: Omit<DiscoveredWallet, "provider">; provider: Eip1193Provider }>).detail;
      if (d?.info?.uuid && d.provider) found.set(d.info.uuid, { ...d.info, provider: d.provider });
    };
    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    setTimeout(() => {
      window.removeEventListener("eip6963:announceProvider", onAnnounce);
      const list = [...found.values()];
      if (list.length === 0 && window.ethereum) {
        list.push({ uuid: "injected", name: "Browser wallet", icon: "", rdns: "injected", provider: window.ethereum });
      }
      resolve(list);
    }, windowMs);
  });
}

export type SwitchResult =
  | { ok: true; added: boolean }
  | { ok: false; reason: "rejected" | "unsupported" | "failed" | "mismatch"; message: string };

function code(e: unknown): number | undefined {
  return typeof e === "object" && e !== null && "code" in e ? Number((e as { code: unknown }).code) : undefined;
}
function msg(e: unknown): string {
  return e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : "Unknown wallet error";
}

export async function readWalletChainId(p: Eip1193Provider): Promise<number> {
  return parseInt((await p.request({ method: "eth_chainId" })) as string, 16);
}

/**
 * Switch the wallet to a verified network, adding it when the wallet does not know it,
 * then CONFIRM the wallet's actual eth_chainId. Never silent: the wallet itself prompts.
 */
export async function switchWalletChain(p: Eip1193Provider, n: NetworkConfig): Promise<SwitchResult> {
  let added = false;
  try {
    await p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: n.chainIdHex }] });
  } catch (e) {
    const c = code(e);
    if (c === 4001) return { ok: false, reason: "rejected", message: "You declined the network switch in your wallet." };
    const missing = c === 4902 || /unrecognized chain|not added|unknown chain/i.test(msg(e)) || c === -32603;
    if (!missing) {
      if (c === -32601) return { ok: false, reason: "unsupported", message: "This wallet cannot switch networks from a website." };
      return { ok: false, reason: "failed", message: msg(e) };
    }
    try {
      await p.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: n.chainIdHex,
            chainName: n.name,
            nativeCurrency: n.nativeCurrency,
            rpcUrls: [n.rpc[0].url],
            blockExplorerUrls: [n.explorer],
          },
        ],
      });
      added = true;
      // some wallets switch on add; others need an explicit retry
      if ((await readWalletChainId(p)) !== n.chainId) {
        await p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: n.chainIdHex }] });
      }
    } catch (e2) {
      if (code(e2) === 4001) return { ok: false, reason: "rejected", message: "You declined adding the network in your wallet." };
      if (code(e2) === -32601) return { ok: false, reason: "unsupported", message: "This wallet cannot add networks from a website." };
      return { ok: false, reason: "failed", message: msg(e2) };
    }
  }
  const actual = await readWalletChainId(p);
  if (actual !== n.chainId) {
    return { ok: false, reason: "mismatch", message: `Wallet reports chain ${actual}, expected ${n.chainId}.` };
  }
  return { ok: true, added };
}
