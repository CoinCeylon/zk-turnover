// Prints the Preprod script hash and address of each Veil402 validator.
// Run after `aiken build`:  node getScriptAddress.mjs
import { readFileSync } from "node:fs";
import { SpendingBlueprint } from "@meshsdk/core";

const blueprint = JSON.parse(readFileSync(new URL("./plutus.json", import.meta.url), "utf8"));

const VALIDATORS = {
  "SLA bond vault": "sla_revenue_vault.sla_revenue_vault.spend",
  "Revenue settlement": "revenue_settlement.revenue_settlement.spend",
};

for (const [label, title] of Object.entries(VALIDATORS)) {
  const validator = blueprint.validators.find((v) => v.title === title);
  if (!validator) throw new Error(`${title} not found in plutus.json. Run "aiken build".`);

  const script = new SpendingBlueprint("V3", 0); // 0 = testnet (Preprod)
  script.noParamScript(validator.compiledCode);

  console.log(`${label}`);
  console.log(`  Validator Hash: ${script.hash}`);
  console.log(`  Script Address: ${script.address}`);
}
