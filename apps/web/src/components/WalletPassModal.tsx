import React, { useEffect, useState } from "react";
import { AlertTriangle, Check, Shield, Wallet, X } from "lucide-react";
import {
  connectCardanoWallet,
  detectInstalledWallets,
  formatShortAddress,
  type ConnectedWalletState,
  type DetectedWallet,
  type WalletKind,
} from "../lib/cardanoWallet.js";
import {
  BUSINESS_PASS_PRESETS,
  type BusinessPassPresetId,
} from "../lib/gatewayClient.js";

interface WalletPassModalProps {
  open: boolean;
  wallet: ConnectedWalletState;
  activePassId: BusinessPassPresetId;
  clientMode: "mock" | "live";
  onWalletConnected: (next: ConnectedWalletState) => void;
  onSelectPass: (presetId: BusinessPassPresetId) => Promise<void>;
  onClose: () => void;
}

export const WalletPassModal: React.FC<WalletPassModalProps> = ({
  open,
  wallet,
  activePassId,
  clientMode,
  onWalletConnected,
  onSelectPass,
  onClose,
}) => {
  const [detected, setDetected] = useState<DetectedWallet[]>([]);
  const [connecting, setConnecting] = useState<WalletKind | null>(null);
  const [switchingPass, setSwitchingPass] = useState<BusinessPassPresetId | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDetected(detectInstalledWallets());
      setError(null);
    }
  }, [open]);

  if (!open) return null;

  const handleConnect = async (kind: WalletKind) => {
    setError(null);
    setConnecting(kind);
    try {
      const next = await connectCardanoWallet(kind);
      onWalletConnected(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to connect wallet");
    } finally {
      setConnecting(null);
    }
  };

  const handleSwitchPass = async (presetId: BusinessPassPresetId) => {
    setError(null);
    setSwitchingPass(presetId);
    try {
      await onSelectPass(presetId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update Business Pass");
    } finally {
      setSwitchingPass(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Wallet and Business Pass Settings"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[520px] rounded-xl bg-[#0C0C0E] border border-[#27272A] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#232329] flex items-center justify-between">
          <div>
            <h2 className="text-[15px] font-semibold text-[#FAFAFA]">Wallet & Business Pass</h2>
            <p className="text-[12px] text-[#71717A] mt-0.5">
              Connect Lace or Eternl on Cardano Preprod and manage your private access credential.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-md border border-[#232329] text-[#A1A1AA] hover:text-[#FAFAFA] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-red-950/40 border border-red-900/60 text-[12px] text-red-300">
              {error}
            </div>
          )}

          {!wallet.isPreprod && (
            <div className="px-3.5 py-2.5 rounded-lg bg-amber-950/40 border border-amber-800/60 text-[12px] text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Your connected wallet is on Mainnet. Switch Lace or Eternl to{" "}
                <strong>Preprod Testnet</strong> for UniHack 2026 testing.
              </span>
            </div>
          )}

          {/* Cardano Wallet Section */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[12px] font-medium text-[#E4E4E7] flex items-center gap-2">
                <Wallet className="w-3.5 h-3.5 text-[#A1A1AA]" />
                Cardano Wallet (CIP-30)
              </span>
              <span className="text-[11px] font-mono text-[#71717A]">
                {formatShortAddress(wallet.address)}
              </span>
            </div>

            <div className="space-y-2">
              {detected.map((item) => {
                const isSelected = wallet.kind === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={connecting !== null}
                    onClick={() => handleConnect(item.id)}
                    className={`w-full px-3.5 py-2.5 rounded-lg border flex items-center justify-between text-left transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[#161619] border-[#52525B]"
                        : "bg-[#111113] border-[#232329] hover:border-[#3F3F46]"
                    }`}
                  >
                    <div>
                      <div className="text-[13px] font-medium text-[#FAFAFA]">{item.label}</div>
                      <div className="text-[11px] text-[#71717A]">
                        {item.id === "demo"
                          ? "Simulated Preprod signer for offline/mock testing"
                          : item.installed
                            ? `Extension detected (v${item.version ?? "1.0"})`
                            : "Not installed in this browser"}
                      </div>
                    </div>
                    <div className="text-[11px] font-mono">
                      {connecting === item.id ? (
                        <span className="text-[#A1A1AA]">Connecting...</span>
                      ) : isSelected ? (
                        <span className="inline-flex items-center gap-1 text-[#10B981]">
                          <Check className="w-3.5 h-3.5" /> Active
                        </span>
                      ) : (
                        <span className="text-[#71717A]">
                          {item.installed ? "Connect" : "Unavailable"}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Midnight Business Pass Selector */}
          <div className="pt-4 border-t border-[#1E1E22]">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[12px] font-medium text-[#E4E4E7] flex items-center gap-2">
                <Shield className="w-3.5 h-3.5 text-[#10B981]" />
                Private Business Pass (Midnight Credential)
              </span>
              <span className="text-[11px] text-[#71717A]">
                {clientMode === "mock" ? "Test policy enforcement" : "Live credential"}
              </span>
            </div>

            <div className="space-y-2">
              {BUSINESS_PASS_PRESETS.map((preset) => {
                const isSelected = activePassId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={switchingPass !== null || clientMode === "live"}
                    onClick={() => handleSwitchPass(preset.id)}
                    className={`w-full px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                      isSelected
                        ? "bg-[#161619] border-[#52525B]"
                        : "bg-[#111113] border-[#232329] hover:border-[#3F3F46]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-medium text-[#FAFAFA]">{preset.label}</span>
                      {isSelected && (
                        <span className="text-[11px] text-[#10B981] inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Selected
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#71717A]">{preset.description}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
