// Create Bond, Withdraw Bond and Claim Compensation transactions.
//
// Every payout output follows sla_revenue_vault.ak exactly:
//   - address  = address.from_verification_key(hash)  -> enterprise address
//   - datum    = InlineDatum(OutputReference of the bond being spent)
//   - value    = the exact lovelace amount (validator uses ==, not >=)
//
// The build* functions only BUILD an unsigned transaction (no wallet needed),
// so they can be tested offline. The createBond/withdrawBond/claimCompensation
// functions add the wallet steps: sign in Eternl, then submit.
import { MeshTxBuilder } from "@meshsdk/core";
import { NETWORK, CLAIM_VALIDITY_MS } from "./config.js";
import { enterpriseAddressFromKeyHash } from "./address.js";
import {
  buildBondDatum,
  outputReferenceDatum,
  REDEEMER_WITHDRAW_BOND,
  REDEEMER_CLAIM_COMPENSATION,
  lovelaceToAda,
} from "./datum.js";
import { provider, slotAt, slotStartMs, lovelaceOf, fetchBonds, errorMessage } from "./chain.js";
import { getCollateral, walletErrorMessage } from "./wallet.js";

const lovelace = (n) => [{ unit: "lovelace", quantity: String(n) }];

function newBuilder(fetcher) {
  // With a fetcher, Mesh 1.9.2 evaluates scripts locally (Scalus) during complete().
  // A transaction that would fail the validator is rejected here, BEFORE you
  // sign, so collateral is never put at risk by a bad transaction.
  return new MeshTxBuilder({ fetcher, network: NETWORK });
}

// ================================================================ pure builders

/** Locks the bond at the script address with the BondDatum as inline datum. */
export function buildCreateBondTx({ params, scriptAddress, walletUtxos, changeAddress, fetcher = provider }) {
  const datum = buildBondDatum(params); // throws on any invalid field
  return newBuilder(fetcher)
    .txOut(scriptAddress, lovelace(params.bondLovelace))
    .txOutInlineDatumValue(datum)
    .changeAddress(changeAddress)
    .selectUtxosFrom(walletUtxos)
    .complete();
}

/** Validity window for WithdrawBond, or throws if the deadline hasn't passed yet. */
export function withdrawWindow(deadlineMs, nowMs = Date.now()) {
  // Validator: interval.is_entirely_after(validity_range, dispute_deadline)
  // → the lower bound must be strictly AFTER the deadline.
  const lowerSlot = slotAt(deadlineMs) + 1;
  if (slotStartMs(lowerSlot) > nowMs - 30_000) {
    throw new Error(
      `Withdrawal opens after the dispute deadline (${new Date(deadlineMs).toLocaleString()}). Try again in a minute.`
    );
  }
  return { lowerSlot, upperSlot: slotAt(nowMs + CLAIM_VALIDITY_MS) };
}

/** Validity window for ClaimCompensation, or throws if the deadline is (nearly) reached. */
export function claimWindow(deadlineMs, nowMs = Date.now()) {
  // Validator: interval.is_entirely_before(validity_range, dispute_deadline)
  // → the upper bound must be at or before the deadline.
  const upperSlot = slotAt(Math.min(nowMs + CLAIM_VALIDITY_MS, deadlineMs));
  if (slotStartMs(upperSlot) < nowMs + 60_000) {
    throw new Error("The dispute deadline has passed (or is less than a minute away). Compensation can no longer be claimed.");
  }
  return { lowerSlot: slotAt(nowMs - 60_000), upperSlot };
}

/**
 * Spends a bond UTxO. `payouts` are [{ keyHash, lovelace }], each sent to the
 * enterprise address of keyHash with the OutputReference inline datum.
 */
function buildSpendTx({ bondUtxo, redeemer, payouts, signerHash, window, scriptCbor, collateral, walletUtxos, changeAddress, fetcher }) {
  const refDatum = outputReferenceDatum(bondUtxo.input.txHash, bondUtxo.input.outputIndex);
  const tx = newBuilder(fetcher)
    .spendingPlutusScriptV3()
    .txIn(bondUtxo.input.txHash, bondUtxo.input.outputIndex, bondUtxo.output.amount, bondUtxo.output.address)
    .txInInlineDatumPresent()
    .txInRedeemerValue(redeemer)
    .txInScript(scriptCbor);
  for (const p of payouts) {
    tx.txOut(enterpriseAddressFromKeyHash(p.keyHash), lovelace(p.lovelace)).txOutInlineDatumValue(refDatum);
  }
  return tx
    .requiredSignerHash(signerHash) // appears in the validator's extra_signatories
    .invalidBefore(window.lowerSlot)
    .invalidHereafter(window.upperSlot)
    .txInCollateral(collateral.input.txHash, collateral.input.outputIndex, collateral.output.amount, collateral.output.address)
    .changeAddress(changeAddress)
    .selectUtxosFrom(walletUtxos)
    .complete();
}

/** WithdrawBond: provider signs after the deadline, full bond back to the provider. */
export function buildWithdrawTx({ bondUtxo, datum, nowMs = Date.now(), fetcher = provider, ...rest }) {
  return buildSpendTx({
    ...rest,
    bondUtxo,
    fetcher,
    redeemer: REDEEMER_WITHDRAW_BOND,
    signerHash: datum.providerHash,
    window: withdrawWindow(datum.deadlineMs, nowMs),
    payouts: [{ keyHash: datum.providerHash, lovelace: datum.bondLovelace }],
  });
}

/** ClaimCompensation: attestor signs before the deadline; customer gets compensation, provider the rest. */
export function buildClaimTx({ bondUtxo, datum, nowMs = Date.now(), fetcher = provider, ...rest }) {
  const payouts = [{ keyHash: datum.customerHash, lovelace: datum.compensationLovelace }];
  const remaining = datum.bondLovelace - datum.compensationLovelace;
  if (remaining > 0) payouts.push({ keyHash: datum.providerHash, lovelace: remaining });
  return buildSpendTx({
    ...rest,
    bondUtxo,
    fetcher,
    redeemer: REDEEMER_CLAIM_COMPENSATION,
    signerHash: datum.attestorHash,
    window: claimWindow(datum.deadlineMs, nowMs),
    payouts,
  });
}

// ================================================================ wallet flows

function friendlyBuildError(err) {
  const msg = errorMessage(err);
  if (/insufficient|not enough|UTxO Balance/i.test(msg)) {
    return "Insufficient funds: the wallet cannot cover the amount plus fees. Get test ADA from the Preprod faucet.";
  }
  if (/evaluat|script|validator|budget|failed/i.test(msg)) {
    return `The validator would reject this transaction, so it was not sent to your wallet.\nDetails: ${msg}`;
  }
  return msg;
}

/** Builds → signs (Eternl) → submits. Reports each stage through onStatus. */
async function buildSignSubmit(wallet, build, onStatus) {
  onStatus("building", "Building transaction…");
  let unsignedTx;
  try {
    unsignedTx = await build();
  } catch (e) {
    throw new Error(friendlyBuildError(e));
  }
  onStatus("built", "Transaction built. Waiting for your signature in Eternl…");

  let signedTx;
  try {
    signedTx = await wallet.signTx(unsignedTx, true);
  } catch (e) {
    throw new Error(walletErrorMessage(e));
  }
  onStatus("signed", "Transaction signed. Submitting to Preprod…");

  let txHash;
  try {
    txHash = await wallet.submitTx(signedTx);
  } catch (e) {
    throw new Error(`Submission failed: ${walletErrorMessage(e)}`);
  }
  onStatus("submitted", "Submitted. Waiting for it to be included in a block…", txHash);
  return txHash;
}

/** Re-reads the bond from the chain, so we never build on a stale or already-spent UTxO. */
async function refetchBond(scriptAddress, bond) {
  const bonds = await fetchBonds(scriptAddress);
  const current = bonds.find((b) => b.txHash === bond.txHash && b.outputIndex === bond.outputIndex);
  if (!current) throw new Error("This bond UTxO no longer exists. It was already withdrawn or claimed.");
  if (current.error) throw new Error(`Bond cannot be spent: ${current.error}`);
  return current;
}

export async function createBond({ wallet, walletInfo, validator, params, onStatus }) {
  if (params.providerHash !== walletInfo.paymentKeyHash) {
    throw new Error("The provider must be the connected wallet.");
  }
  const walletUtxos = await wallet.getUtxos();
  const available = walletUtxos.reduce((s, u) => s + lovelaceOf(u.output.amount), 0);
  if (available < params.bondLovelace + 1_000_000) {
    throw new Error(
      `Insufficient funds: wallet has ${lovelaceToAda(available)} ADA, needs ${lovelaceToAda(params.bondLovelace)} ADA plus fees.`
    );
  }
  const txHash = await buildSignSubmit(
    wallet,
    () => buildCreateBondTx({ params, scriptAddress: validator.address, walletUtxos, changeAddress: walletInfo.changeAddress }),
    onStatus
  );
  return { txHash };
}

async function spendFlow({ wallet, walletInfo, validator, bond, onStatus, build }) {
  const current = await refetchBond(validator.address, bond);
  const collateral = await getCollateral(wallet);
  const walletUtxos = await wallet.getUtxos();
  const txHash = await buildSignSubmit(
    wallet,
    () =>
      build({
        bondUtxo: current.utxo,
        datum: current.datum,
        scriptCbor: validator.scriptCbor,
        collateral,
        walletUtxos,
        changeAddress: walletInfo.changeAddress,
      }),
    onStatus
  );
  return { txHash };
}

export async function withdrawBond({ wallet, walletInfo, validator, bond, onStatus }) {
  if (walletInfo.paymentKeyHash !== bond.datum.providerHash) {
    throw new Error("Only the provider can withdraw. Connect the provider's wallet.");
  }
  withdrawWindow(bond.datum.deadlineMs); // fail early with a clear message
  return spendFlow({ wallet, walletInfo, validator, bond, onStatus, build: buildWithdrawTx });
}

export async function claimCompensation({ wallet, walletInfo, validator, bond, onStatus }) {
  if (walletInfo.paymentKeyHash !== bond.datum.attestorHash) {
    throw new Error("Only the attestor can authorise a compensation claim. Connect the attestor's wallet.");
  }
  claimWindow(bond.datum.deadlineMs); // fail early with a clear message
  return spendFlow({ wallet, walletInfo, validator, bond, onStatus, build: buildClaimTx });
}
