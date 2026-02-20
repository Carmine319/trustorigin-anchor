/*
==================================================
TrustOrigin Server
Version 12 – Signed Anchor Infrastructure
==================================================
*/

const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const {
  appendRecord,
  initialiseLedger,
  verifyChain
} = require("./ledger");

const app = express();
app.use(express.json());

const DATA_DIR = path.join(__dirname, "data");
const LEDGER_FILE = path.join(DATA_DIR, "ledger.json");
const ANCHOR_DIR = path.join(DATA_DIR, "anchors");
const PRIVATE_KEY = fs.readFileSync(path.join(__dirname, "keys/private.pem"));
const PUBLIC_KEY = fs.readFileSync(path.join(__dirname, "keys/public.pem"));

function sha256(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function sign(data) {
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(data);
  signer.end();
  return signer.sign(PRIVATE_KEY, "base64");
}

function verifySignature(data, signature) {
  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(data);
  verifier.end();
  return verifier.verify(PUBLIC_KEY, signature, "base64");
}

console.log("SERVER FILE VERSION 12 LOADED");

/* -------------------------------------------------
   STARTUP INTEGRITY
------------------------------------------------- */

try {
  initialiseLedger();
  console.log("Ledger Integrity Status: VERIFIED");
} catch (err) {
  console.error("CRITICAL INTEGRITY FAILURE");
  console.error(err.message);
  process.exit(1);
}

/* -------------------------------------------------
   ROOT STATUS
------------------------------------------------- */

app.get("/", (req, res) => {
  res.json({
    system: "TrustOrigin Ledger",
    status: "Online",
    integrity: "Verified",
    version: "12"
  });
});

/* -------------------------------------------------
   VERIFY FULL CHAIN
------------------------------------------------- */

app.get("/verify", (req, res) => {
  try {
    verifyChain();
    res.json({ status: "Valid" });
  } catch (err) {
    res.status(500).json({ status: "Invalid", error: err.message });
  }
});

/* -------------------------------------------------
   ANCHOR DIGEST
------------------------------------------------- */

app.get("/anchor", (req, res) => {
  const ledger = JSON.parse(fs.readFileSync(LEDGER_FILE, "utf8"));
  const hashes = ledger.map(r => r.hash).join("");
  const anchorDigest = sha256(hashes);

  res.json({
    block_height: ledger.length,
    latest_hash: ledger.length ? ledger[ledger.length - 1].hash : null,
    anchor_digest: anchorDigest
  });
});

/* -------------------------------------------------
   SIGNED ANCHOR SNAPSHOT
------------------------------------------------- */

app.post("/anchor/sign", (req, res) => {
  if (!fs.existsSync(ANCHOR_DIR)) {
    fs.mkdirSync(ANCHOR_DIR);
  }

  const ledger = JSON.parse(fs.readFileSync(LEDGER_FILE, "utf8"));
  const hashes = ledger.map(r => r.hash).join("");
  const anchorDigest = sha256(hashes);

  const timestamp = new Date().toISOString();

  const anchorObject = {
    timestamp_utc: timestamp,
    block_height: ledger.length,
    latest_hash: ledger.length ? ledger[ledger.length - 1].hash : null,
    anchor_digest: anchorDigest
  };

  const canonical = JSON.stringify(anchorObject);
  const signature = sign(canonical);

  const signedAnchor = {
    ...anchorObject,
    signature
  };

  const filename = `anchor-${Date.now()}.json`;
  fs.writeFileSync(
    path.join(ANCHOR_DIR, filename),
    JSON.stringify(signedAnchor, null, 2)
  );

  res.json(signedAnchor);
});

/* -------------------------------------------------
   VERIFY SIGNED ANCHOR
------------------------------------------------- */

app.post("/anchor/verify", (req, res) => {
  const { anchor_digest, signature, ...rest } = req.body;
  const canonical = JSON.stringify({ ...rest, anchor_digest });

  const valid = verifySignature(canonical, signature);

  res.json({ signature_valid: valid });
});

/* -------------------------------------------------
   REGISTER RECORD
------------------------------------------------- */

app.post("/register", (req, res) => {
  try {
    const record = appendRecord(req.body);
    res.json({ status: "Registered", record });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* -------------------------------------------------
   START SERVER
------------------------------------------------- */

const PORT = 3000;

app.listen(PORT, () => {
  console.log(`TrustOrigin Ledger running at http://localhost:${PORT}`);
});