import { DEMO_ADDRESSES } from "@zk-turnover/contracts-spec";

export type WalletKind = "lace" | "eternl" | "demo";

export interface DetectedWallet {
  id: WalletKind;
  label: string;
  installed: boolean;
  version?: string;
}

export interface ConnectedWalletState {
  kind: WalletKind;
  label: string;
  address: string;
  networkId: number;
  isPreprod: boolean;
  isSimulated: boolean;
  signTx: (unsignedTxCbor: string) => Promise<string>;
}

export function detectInstalledWallets(): DetectedWallet[] {
  const cardano = typeof window !== "undefined" ? window.cardano : undefined;
  const lace = cardano?.["lace"];
  const eternl = cardano?.["eternl"];

  return [
    {
      id: "lace",
      label: "Lace",
      installed: Boolean(lace),
      version: lace?.apiVersion,
    },
    {
      id: "eternl",
      label: "Eternl",
      installed: Boolean(eternl),
      version: eternl?.apiVersion,
    },
    {
      id: "demo",
      label: "Preprod Demo Wallet",
      installed: true,
      version: "Mock",
    },
  ];
}

export function createDemoWalletState(): ConnectedWalletState {
  return {
    kind: "demo",
    label: "Lace · Preprod",
    address: DEMO_ADDRESSES.DEMO_BUYER_PREPROD,
    networkId: 0,
    isPreprod: true,
    isSimulated: true,
    signTx: async (unsignedTxCbor: string) => unsignedTxCbor,
  };
}

export async function connectCardanoWallet(kind: WalletKind): Promise<ConnectedWalletState> {
  if (kind === "demo") {
    return createDemoWalletState();
  }

  const provider = typeof window !== "undefined" ? window.cardano?.[kind] : undefined;
  if (!provider) {
    throw new Error(
      `${kind === "lace" ? "Lace" : "Eternl"} wallet extension was not detected in this browser. Install it or switch to Preprod Demo Wallet.`,
    );
  }

  const api = await provider.enable();
  const networkId = await api.getNetworkId();
  const used = await api.getUsedAddresses();
  const address = used[0] ?? (await api.getChangeAddress());

  return {
    kind,
    label: `${provider.name || (kind === "lace" ? "Lace" : "Eternl")} · ${networkId === 0 ? "Preprod" : "Mainnet"}`,
    address,
    networkId,
    isPreprod: networkId === 0,
    isSimulated: false,
    signTx: async (unsignedTxCbor: string) => api.signTx(unsignedTxCbor, true),
  };
}

export function formatShortAddress(addr: string): string {
  if (addr.length <= 18) return addr;
  return `${addr.slice(0, 10)}...${addr.slice(-6)}`;
}
