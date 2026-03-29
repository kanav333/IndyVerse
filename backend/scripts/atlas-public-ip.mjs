#!/usr/bin/env node
/**
 * Shows the PUBLIC IP address Atlas sees when your laptop talks to the internet.
 * This is often DIFFERENT from "IP Address" in macOS Wi‑Fi settings (192.168.x, 10.x, 100.x on LAN).
 *
 * Add the printed IP in Atlas → Network Access → Add IP Address → /32
 * Or temporarily use 0.0.0.0/0 for hackathon demos (less secure).
 */
async function main() {
  const endpoints = [
    "https://api.ipify.org?format=json",
    "https://ifconfig.me/ip",
  ];
  let ip = null;
  try {
    const r = await fetch(endpoints[0]);
    const j = await r.json();
    ip = j.ip;
  } catch {
    const r = await fetch(endpoints[1]);
    ip = (await r.text()).trim();
  }
  if (!ip) {
    console.error("Could not detect public IP. Open https://whatismyip.com in a browser.");
    process.exit(1);
  }
  console.log("");
  console.log("  Public IP (use this in Atlas Network Access):", ip);
  console.log("  Add as:", `${ip}/32`);
  console.log("");
  console.log("  Atlas → Network Access → Add IP Address → paste the IP above");
  console.log("  Wait 1–2 minutes after saving, then: npm run dev");
  console.log("");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
