import { verifyLedgerIntegrity } from "./ledger.js";

try {
  verifyLedgerIntegrity();
  console.log("Ledger integrity: VERIFIED");
} catch (err) {
  console.error("Ledger integrity: FAILED");
  console.error(err.message);
}
