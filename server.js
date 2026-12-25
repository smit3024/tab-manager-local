const express = require("express");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { chromium } = require("playwright-core");

const app = express();
const HOST = "127.0.0.1";
const PORT = 3210;
const BASE = `http://${HOST}:${PORT}`;
const DATA = path.join(__dirname, "data");
const PROFILES = path.join(DATA, "browser-profiles");
const DB = path.join(DATA, "profiles.json");
const running = new Map();

fs.mkdirSync(PROFILES, { recursive: true });
if (!fs.existsSync(DB)) fs.writeFileSync(DB, "[]");

app.disable("x-powered-by");
app.use(express.json({ limit: "20kb" }));
app.use((req, res, next) => {
  if (req.headers.host !== `${HOST}:${PORT}`) return res.status(403).json({ error: "Use the local dashboard address." });
  const origin = req.get("origin");
  if (origin && origin !== BASE) return res.status(403).json({ error: "Request origin not allowed." });
  next();
});

const read = () => JSON.parse(fs.readFileSync(DB, "utf8"));
function save(items) {
  const tmp = DB + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(items, null, 2));
  fs.renameSync(tmp, DB);
}
const validId = id => /^[a-f0-9-]{36}$/i.test(id);
function findBrowser(which) {
  const pf = process.env.ProgramFiles || "C:\\Program Files";
  const pf86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
  const local = process.env.LOCALAPPDATA || "";
  const paths = which === "brave" ? [
    path.join(pf, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
    path.join(pf86, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
    path.join(local, "BraveSoftware", "Brave-Browser", "Application", "brave.exe")
  ] : [
    path.join(pf86, "Microsoft", "Edge", "Application", "msedge.exe"),
    path.join(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
    path.join(local, "Microsoft", "Edge", "Application", "msedge.exe")
  ];
  return paths.find(p => fs.existsSync(p));
}
const expose = p => ({ ...p, running: running.has(p.id) });

app.get("/api/profiles", (req, res) => res.json(read().map(expose)));

app.post("/api/profiles", (req, res) => {
  const name = String(req.body.name || "").trim().slice(0, 40);
  const browser = req.body.browser;
  if (!name) return res.status(400).json({ error: "Enter an account name." });
  if (!["brave", "edge"].includes(browser)) return res.status(400).json({ error: "Choose Brave or Edge." });
  const items = read();
  if (items.length >= 20) return res.status(400).json({ error: "Maximum 20 accounts." });
  const profile = { id: crypto.randomUUID(), name, browser, createdAt: new Date().toISOString() };
  items.push(profile); save(items);
  res.status(201).json(expose(profile));
});

app.patch("/api/profiles/:id", (req, res) => {
  const { id } = req.params;
  if (!validId(id)) return res.status(400).json({ error: "Invalid account." });
  const name = String(req.body.name || "").trim().slice(0, 40);
  if (!name) return res.status(400).json({ error: "Enter an account name." });
  const items = read(), p = items.find(x => x.id === id);
  if (!p) return res.status(404).json({ error: "Account not found." });
  p.name = name; save(items); res.json(expose(p));
});

app.post("/api/profiles/:id/launch", async (req, res) => {
  const { id } = req.params;
  if (!validId(id)) return res.status(400).json({ error: "Invalid account." });
  const p = read().find(x => x.id === id);
  if (!p) return res.status(404).json({ error: "Account not found." });
  if (running.has(id)) return res.json({ ok: true, running: true });
  const executablePath = findBrowser(p.browser);
  if (!executablePath) return res.status(400).json({ error: `${p.browser === "brave" ? "Brave" : "Edge"} was not found in its usual Windows install folder.` });
  try {
    const dir = path.join(PROFILES, id);
    fs.mkdirSync(dir, { recursive: true });
    const context = await chromium.launchPersistentContext(dir, {
      executablePath, headless: false,
      args: ["--no-first-run", "--no-default-browser-check"]
    });
    running.set(id, context);
    context.on("close", () => running.delete(id));
    res.json({ ok: true, running: true });
  } catch (e) {
    running.delete(id);
    res.status(500).json({ error: `Could not launch browser: ${e.message}` });
  }
});

app.post("/api/profiles/:id/close", async (req, res) => {
  const { id } = req.params;
  if (!validId(id)) return res.status(400).json({ error: "Invalid account." });
  const context = running.get(id);
  if (context) { try { await context.close(); } catch (_) {} running.delete(id); }
  res.json({ ok: true, running: false });
});

app.delete("/api/profiles/:id", async (req, res) => {
  const { id } = req.params;
  if (!validId(id)) return res.status(400).json({ error: "Invalid account." });
  const context = running.get(id);
  if (context) { try { await context.close(); } catch (_) {} running.delete(id); }
  const items = read(), next = items.filter(x => x.id !== id);
  if (next.length === items.length) return res.status(404).json({ error: "Account not found." });
  save(next);
  fs.rmSync(path.join(PROFILES, id), { recursive: true, force: true });
  res.json({ ok: true });
});

app.use(express.static(path.join(__dirname, "public")));
app.listen(PORT, HOST, () => console.log(`Tab Manager running at ${BASE}\nKeep this terminal open while using the dashboard.`));
