import "./style.css";
import blueprint from "../../aiken/plutus.json";
import { EXPLORER_TX_URL } from "./config.js";
import { loadValidator } from "./validator.js";
import { connectWallet, readWalletInfo, isEternlInstalled } from "./wallet.js";
import { paymentKeyHashFromAddress, shorten } from "./address.js";
import { adaToLovelace, lovelaceToAda, textToHex, hexToText, validateBondParams } from "./datum.js";
import { fetchBonds, bondPhase, waitForConfirmation, errorMessage } from "./chain.js";
import { createBond, withdrawBond, claimCompensation } from "./transactions.js";

const $ = (id) => document.getElementById(id);

const state = {
  validator: null,
  wallet: null, // Mesh BrowserWallet (signing happens inside Eternl)
  walletInfo: null,
  bonds: [],
  busy: false, // one transaction at a time, so a bond can't be spent twice from this page
};

// ------------------------------------------------------------------ helpers

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function show(el, visible) {
  el.hidden = !visible;
}

function formatDate(ms) {
  return new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function txLink(txHash) {
  return `<a href="${EXPLORER_TX_URL}${txHash}" target="_blank" rel="noopener">${shorten(txHash, 16, 10)}</a>`;
}

// ------------------------------------------------------------------ validator

function initValidator() {
  try {
    state.validator = loadValidator(blueprint);
    $("validatorTitle").textContent = state.validator.title;
    $("scriptHash").textContent = state.validator.hash;
    $("scriptAddress").textContent = state.validator.address;
    $("validatorStatus").innerHTML = `<span class="ok">✔ Hash verified against plutus.json and expected value</span>`;
    console.log("Validator verified:", state.validator.hash, state.validator.address);
  } catch (e) {
    $("validatorStatus").innerHTML = `<span class="bad">✖ ${escapeHtml(errorMessage(e))}</span>`;
    console.error(e);
  }
}

// ------------------------------------------------------------------ wallet

function renderWallet() {
  const info = state.walletInfo;
  show($("walletEmpty"), !info);
  show($("walletDetails"), Boolean(info));
  show($("connectWallet"), !info);
  show($("disconnectWallet"), Boolean(info));
  show($("networkBadge"), Boolean(info));

  if (info) {
    const net = {
      preprod: ["Preprod ✔", "ok"],
      "not-preprod": ["Testnet, but not Preprod?", "warn"],
      unknown: ["Testnet (empty wallet, can't confirm Preprod)", "warn"],
    }[info.networkCheck];
    $("networkBadge").textContent = net[0];
    $("networkBadge").className = `badge ${net[1]}`;
    $("walletNetwork").textContent =
      info.networkCheck === "not-preprod"
        ? "Testnet. Your UTxOs were not found on Preprod; Eternl may be on Preview. Switch Eternl to Preprod."
        : net[0];
    $("walletAddress").textContent = info.changeAddress;
    $("walletKeyHash").textContent = info.paymentKeyHash;
    $("walletBalance").textContent = `${lovelaceToAda(info.lovelace)} tADA in ${info.utxoCount} UTxO(s)`;
    $("providerDisplay").value = info.paymentKeyHash;
  } else {
    $("providerDisplay").value = "";
  }
  updateForm();
  renderBonds();
}

async function onConnect() {
  show($("walletError"), false);
  $("connectWallet").disabled = true;
  $("connectWallet").textContent = "Connecting…";
  try {
    const { wallet, ...info } = await connectWallet();
    state.wallet = wallet;
    state.walletInfo = info;
  } catch (e) {
    $("walletError").textContent = errorMessage(e);
    show($("walletError"), true);
  } finally {
    $("connectWallet").disabled = false;
    $("connectWallet").textContent = "Connect Eternl";
  }
  renderWallet();
}

function onDisconnect() {
  // CIP-30 has no "disconnect" call; we just forget the wallet in this page.
  state.wallet = null;
  state.walletInfo = null;
  renderWallet();
}

/** Re-reads the wallet before each transaction (the user may have switched accounts). */
async function refreshWallet() {
  if (!state.wallet) throw new Error("Connect your Eternl wallet first.");
  state.walletInfo = await readWalletInfo(state.wallet);
  renderWallet();
  if (state.walletInfo.networkCheck === "not-preprod") {
    throw new Error("Eternl does not appear to be on Preprod. Switch networks in Eternl and reconnect.");
  }
}

// ------------------------------------------------------------------ form

/** Reads the form. Returns { params, errors } where params are ready for the datum. */
function readForm() {
  const errors = [];
  const params = { providerHash: state.walletInfo?.paymentKeyHash };

  for (const role of ["attestor", "customer"]) {
    const input = $(`${role}Address`).value;
    const hint = $(`${role}Hash`);
    hint.classList.remove("bad");
    hint.textContent = "";
    if (!input.trim()) {
      errors.push(`${role[0].toUpperCase() + role.slice(1)} address is required.`);
      continue;
    }
    try {
      params[`${role}Hash`] = paymentKeyHashFromAddress(input, role[0].toUpperCase() + role.slice(1));
      hint.textContent = `Key hash: ${params[`${role}Hash`]}`;
    } catch (e) {
      hint.textContent = e.message;
      hint.classList.add("bad");
      errors.push(e.message);
    }
  }

  const serviceText = $("serviceId").value.trim();
  params.serviceIdHex = textToHex(serviceText);
  $("serviceIdHex").textContent = serviceText ? `Hex: ${params.serviceIdHex}` : "";

  try {
    params.bondLovelace = adaToLovelace($("bondAda").value, "Bond amount");
  } catch (e) {
    errors.push(e.message);
  }
  try {
    params.compensationLovelace = adaToLovelace($("compensationAda").value, "Compensation");
  } catch (e) {
    errors.push(e.message);
  }

  const deadlineValue = $("deadline").value;
  params.deadlineMs = deadlineValue ? new Date(deadlineValue).getTime() : NaN;

  if (!state.walletInfo) errors.unshift("Connect your Eternl wallet first.");
  // Run the full datum validation only once the basic parsing succeeded.
  if (!errors.length) errors.push(...validateBondParams(params));
  return { params, errors };
}

let touched = false;
function updateForm() {
  const { errors } = readForm();
  $("createBond").disabled = state.busy || !state.validator || errors.length > 0;
  const list = $("formErrors");
  if (touched && errors.length) {
    list.innerHTML = errors.map((e) => `<li>${escapeHtml(e)}</li>`).join("");
    show(list, true);
  } else {
    show(list, false);
  }
}

function setDefaultDeadline() {
  // Default: 30 minutes from now, formatted for <input type="datetime-local">.
  const d = new Date(Date.now() + 30 * 60 * 1000);
  d.setSeconds(0, 0);
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  $("deadline").value = local.toISOString().slice(0, 16);
}

// ------------------------------------------------------------------ status

const STEP_ORDER = ["built", "signed", "submitted", "confirmed", "verified"];

function resetStatus(title) {
  show($("statusCard"), true);
  $("statusCard").querySelector("h2").textContent = title;
  $("txSteps").querySelectorAll("li").forEach((li) => (li.className = ""));
  $("txMessage").className = "";
  $("txMessage").textContent = "";
  show($("txLink"), false);
  $("statusCard").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function setStatus(stage, message, txHash) {
  const reached = STEP_ORDER.indexOf(stage);
  $("txSteps").querySelectorAll("li").forEach((li) => {
    const i = STEP_ORDER.indexOf(li.dataset.step);
    li.className = i <= reached && reached >= 0 ? "done" : i === reached + 1 ? "active" : "";
  });
  $("txMessage").className = "";
  $("txMessage").textContent = message;
  if (txHash) {
    $("txLink").innerHTML = `Transaction ID: ${txLink(txHash)}`;
    show($("txLink"), true);
  }
}

function setStatusError(message) {
  $("txSteps").querySelectorAll("li.active").forEach((li) => (li.className = "failed"));
  $("txMessage").className = "alert error";
  $("txMessage").textContent = message;
}

async function runTx(title, work) {
  if (state.busy) return;
  state.busy = true;
  updateForm();
  renderBonds();
  resetStatus(title);
  try {
    await refreshWallet();
    await work();
  } catch (e) {
    console.error(e);
    setStatusError(errorMessage(e));
  } finally {
    state.busy = false;
    updateForm();
    renderBonds();
  }
}

async function confirmAndVerify(txHash, verify) {
  await waitForConfirmation(txHash, {
    onTick: (s) => setStatus("submitted", `Submitted. Waiting for a block… (${s}s)`, txHash),
  });
  setStatus("confirmed", "Confirmed on-chain. Verifying the contract state…", txHash);

  // Koios can lag a few seconds behind the block; retry the check briefly.
  let lastError;
  for (let i = 0; i < 6; i++) {
    try {
      await loadBonds();
      const message = verify();
      setStatus("verified", message, txHash);
      return;
    } catch (e) {
      lastError = e;
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
  throw new Error(`Confirmed, but verification failed: ${errorMessage(lastError)}`);
}

// ------------------------------------------------------------------ create bond

async function onCreateBond(event) {
  event.preventDefault();
  touched = true;
  const { params, errors } = readForm();
  if (errors.length) return updateForm();

  await runTx("Create bond: transaction status", async () => {
    if (params.providerHash !== state.walletInfo.paymentKeyHash) {
      throw new Error("The connected wallet changed. Check the form and try again.");
    }
    const { txHash } = await createBond({
      wallet: state.wallet,
      walletInfo: state.walletInfo,
      validator: state.validator,
      params,
      onStatus: setStatus,
    });

    await confirmAndVerify(txHash, () => {
      const bond = state.bonds.find((b) => b.txHash === txHash);
      if (!bond) throw new Error("Bond UTxO not indexed yet.");
      if (bond.error) throw new Error(bond.error);
      const d = bond.datum;
      const same =
        d.providerHash === params.providerHash &&
        d.attestorHash === params.attestorHash &&
        d.customerHash === params.customerHash &&
        d.serviceIdHex === params.serviceIdHex &&
        d.bondLovelace === params.bondLovelace &&
        d.compensationLovelace === params.compensationLovelace &&
        d.deadlineMs === params.deadlineMs &&
        bond.lovelace === params.bondLovelace;
      if (!same) throw new Error("On-chain datum does not match the submitted bond.");
      highlight = `${bond.txHash}#${bond.outputIndex}`;
      renderBonds();
      return `Bond created and verified: UTxO ${shorten(bond.txHash, 10, 6)}#${bond.outputIndex} holds ${lovelaceToAda(bond.lovelace)} ADA with the correct datum.`;
    });
  });
}

// ------------------------------------------------------------------ bonds list

let highlight = null;

async function loadBonds() {
  if (!state.validator) return;
  state.bonds = await fetchBonds(state.validator.address);
  renderBonds();
}

async function onRefreshBonds() {
  $("refreshBonds").disabled = true;
  try {
    await loadBonds();
  } catch (e) {
    $("bondsList").innerHTML = `<p class="alert error">Could not load bonds: ${escapeHtml(errorMessage(e))}</p>`;
  } finally {
    $("refreshBonds").disabled = false;
  }
}

function roleTag(hash) {
  const me = state.walletInfo?.paymentKeyHash;
  return hash === me ? ` <span class="tag">you</span>` : "";
}

function renderBonds() {
  const list = $("bondsList");
  if (!state.validator) {
    list.innerHTML = `<p class="muted">Validator not loaded.</p>`;
    return;
  }
  const me = state.walletInfo?.paymentKeyHash;
  const onlyMine = $("onlyMine").checked && me;
  const bonds = state.bonds.filter(
    (b) => !onlyMine || (b.datum && [b.datum.providerHash, b.datum.attestorHash, b.datum.customerHash].includes(me))
  );

  if (!bonds.length) {
    list.innerHTML = `<p class="muted">${
      state.bonds.length ? "No bonds involve the connected wallet." : "No bonds at the contract address yet."
    }</p>`;
    return;
  }

  const now = Date.now();
  list.innerHTML = bonds
    .map((b) => {
      const id = `${b.txHash}#${b.outputIndex}`;
      if (!b.datum || b.error) {
        return `<article class="bond invalid"><header><strong>Invalid UTxO</strong> ${txLink(b.txHash)}#${b.outputIndex}</header>
          <p class="muted">${escapeHtml(b.error || "No datum")}. ${lovelaceToAda(b.lovelace)} ADA locked.</p></article>`;
      }
      const d = b.datum;
      const phase = bondPhase(d, now);
      const svc = hexToText(d.serviceIdHex);
      const isProvider = me === d.providerHash;
      const isAttestor = me === d.attestorHash;
      const canWithdraw = isProvider && phase === "withdrawable" && !state.busy;
      const canClaim = isAttestor && phase === "claim-window" && !state.busy;
      const withdrawWhy = !isProvider ? "Only the provider" : phase !== "withdrawable" ? "Opens after the deadline" : "";
      const claimWhy = !isAttestor ? "Only the attestor" : phase !== "claim-window" ? "Deadline passed" : "";
      return `<article class="bond ${id === highlight ? "highlight" : ""}">
        <header>
          <span class="status ${phase}">${phase === "claim-window" ? "Active: claim window open" : "Deadline passed: withdrawable"}</span>
          <span class="mono small">${txLink(b.txHash)}#${b.outputIndex}</span>
        </header>
        <dl class="kv compact">
          <dt>Service</dt><dd>${svc !== null ? escapeHtml(svc) : `<span class="mono">${d.serviceIdHex}</span>`}</dd>
          <dt>Bond</dt><dd>${lovelaceToAda(d.bondLovelace)} ADA</dd>
          <dt>Compensation</dt><dd>${lovelaceToAda(d.compensationLovelace)} ADA</dd>
          <dt>Deadline</dt><dd>${formatDate(d.deadlineMs)}</dd>
          <dt>Provider</dt><dd class="mono">${shorten(d.providerHash)}${roleTag(d.providerHash)}</dd>
          <dt>Attestor</dt><dd class="mono">${shorten(d.attestorHash)}${roleTag(d.attestorHash)}</dd>
          <dt>Customer</dt><dd class="mono">${shorten(d.customerHash)}${roleTag(d.customerHash)}</dd>
        </dl>
        <div class="bond-actions">
          <button class="btn small" data-action="withdraw" data-id="${id}" ${canWithdraw ? "" : "disabled"} title="${withdrawWhy}">Withdraw bond</button>
          <button class="btn small accent" data-action="claim" data-id="${id}" ${canClaim ? "" : "disabled"} title="${claimWhy}">Claim compensation</button>
        </div>
      </article>`;
    })
    .join("");
}

async function onBondAction(event) {
  const button = event.target.closest("button[data-action]");
  if (!button || button.disabled) return;
  const bond = state.bonds.find((b) => `${b.txHash}#${b.outputIndex}` === button.dataset.id);
  if (!bond) return;
  const isWithdraw = button.dataset.action === "withdraw";

  await runTx(isWithdraw ? "Withdraw bond: transaction status" : "Claim compensation: transaction status", async () => {
    const action = isWithdraw ? withdrawBond : claimCompensation;
    const { txHash } = await action({
      wallet: state.wallet,
      walletInfo: state.walletInfo,
      validator: state.validator,
      bond,
      onStatus: setStatus,
    });
    await confirmAndVerify(txHash, () => {
      const stillThere = state.bonds.some((b) => b.txHash === bond.txHash && b.outputIndex === bond.outputIndex);
      if (stillThere) throw new Error("Bond UTxO still listed (indexer delay).");
      const d = bond.datum;
      return isWithdraw
        ? `Bond withdrawn: ${lovelaceToAda(d.bondLovelace)} ADA returned to the provider's enterprise address.`
        : `Compensation paid: ${lovelaceToAda(d.compensationLovelace)} ADA to the customer, ` +
            `${lovelaceToAda(d.bondLovelace - d.compensationLovelace)} ADA back to the provider.`;
    });
  });
}

// ------------------------------------------------------------------ start

initValidator();
setDefaultDeadline();
if (!isEternlInstalled()) {
  // Extensions inject window.cardano shortly after load; check again before showing a warning.
  setTimeout(() => {
    if (!isEternlInstalled()) {
      $("walletError").textContent = "Eternl wallet not detected. Install the Eternl extension to use this app.";
      show($("walletError"), true);
    }
  }, 1500);
}

$("connectWallet").addEventListener("click", onConnect);
$("disconnectWallet").addEventListener("click", onDisconnect);
$("bondForm").addEventListener("input", () => {
  touched = true;
  updateForm();
});
$("bondForm").addEventListener("submit", onCreateBond);
$("refreshBonds").addEventListener("click", onRefreshBonds);
$("onlyMine").addEventListener("change", renderBonds);
$("bondsList").addEventListener("click", onBondAction);

updateForm();
onRefreshBonds();
// Bond phases depend on the clock; re-render every 30 s so buttons enable on time.
setInterval(() => !state.busy && renderBonds(), 30_000);
