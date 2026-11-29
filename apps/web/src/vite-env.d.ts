/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GATEWAY_MODE?: string;
  readonly VITE_GATEWAY_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface Cip30Api {
  getNetworkId(): Promise<number>;
  getUsedAddresses(): Promise<string[]>;
  getUnusedAddresses(): Promise<string[]>;
  getChangeAddress(): Promise<string>;
  getBalance(): Promise<string>;
  signTx(txCborHex: string, partialSign?: boolean): Promise<string>;
}

interface Cip30Provider {
  name: string;
  icon: string;
  apiVersion: string;
  enable(): Promise<Cip30Api>;
  isEnabled(): Promise<boolean>;
}

interface Window {
  cardano?: Record<string, Cip30Provider | undefined>;
}
