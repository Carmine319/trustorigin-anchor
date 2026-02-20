/*
==================================================
TrustOrigin Ledger Core
Version 10 – WORM Enforced
==================================================
*/

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { canonicalize } = require("./canonical");

const DATA_DIR = path.join(__dirname, "data");
const LOG_FILE = path.join(DATA_DIR, "ledger.log");
const LEDGER_FILE = path.join(DATA_DIR, "ledger.json");
const SNAPSHOT_FILE = path.join(DATA_DIR, "snapshot.json");

function sha256(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

/* -------------------------------------------------
   INITIALISE LEDGER
------------------------------------------------- */

function initialiseLedger() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR);
  }

  if (!fs.existsSync(LOG_FILE)) {
    fs.writeFileSync(LOG_FILE, "", "utf8");
  }

  if (!fs.existsSync(LEDGER_FILE)) {
    fs.writeFileSync(LEDGER_FILE, "[]", "utf8");
  }

  if (!fs.existsSync(SNAPSHOT_FILE)) {
    fs.writeFileSync(SNAPSHOT_FILE, "{}", "utf8");
  }

  rebuildLedgerFromLog();
  verifyChain();
}

/* -------------------------------------------------
   REBUILD LEDGER FROM LOG
------------------------------------------------- */

function rebuildLedgerFromLog() {
  const lines = fs.readFileSync(LOG_FILE, "utf8")
    .split("\n")
    .filter(line => line.trim() !== "");

  const records = lines.map(line => JSON.parse(line));

  fs.writeFileSync(LEDGER_FILE, JSON.stringify(records, null, 2), "utf8");
}

/* -------------------------------------------------
   VERIFY ENTIRE CHAIN
------------------------------------------------- */

function verifyChain() {
  const ledger = JSON.parse(fs.readFileSync(LEDGER_FILE, "utf8"));

  let previousHash = null;

  ledger.forEach((record, index) => {
    const { hash, ...rest } = record;
    const recalculated = sha256(canonicalize(rest));

    if (hash !== recalculated) {
      throw new Error(`Hash mismatch at record index ${index}`);
    }

    if (record.parent_hash !== previousHash) {
      throw new Error(`Parent hash mismatch at record index ${index}`);
    }

    previousHash = hash;
  });

  return true;
}

/* -------------------------------------------------
   APPEND RECORD (WORM ENFORCED)
------------------------------------------------- */

function appendRecord(payload) {
  const ledger = JSON.parse(fs.readFileSync(LEDGER_FILE, "utf8"));
  const previousHash = ledger.length ? ledger[ledger.length - 1].hash : null;

  const record = {
    id: crypto.randomUUID(),
    schema_version: "1.0",
    timestamp_utc: new Date().toISOString(),
    parent_hash: previousHash,
    ...payload
  };

  const canonical = canonicalize(record);
  const hash = sha256(canonical);

  const fullRecord = {
    ...record,
    hash
  };

  /* ---- UNLOCK LOG FILE (write phase) ---- */
  try {
    fs.chmodSync(LOG_FILE, 0o644);
  } catch {}

  fs.appendFileSync(LOG_FILE, JSON.stringify(fullRecord) + "\n", "utf8");

  /* ---- RELOCK LOG FILE (WORM mode) ---- */
  try {
    fs.chmodSync(LOG_FILE, 0o444);
  } catch {}

  rebuildLedgerFromLog();
  verifyChain();

  fs.writeFileSync(SNAPSHOT_FILE, JSON.stringify({ last_hash: hash }, null, 2));

  return fullRecord;
}

module.exports = {
  appendRecord,
  initialiseLedger,
  verifyChain
};
