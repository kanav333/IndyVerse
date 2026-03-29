# MongoDB Atlas: why “IP not whitelisted” happens

## Alternative: run MongoDB on your laptop (no Atlas, no IP list)

If Atlas **Network Access** keeps failing (VPN, campus Wi‑Fi, changing IPs), use **local MongoDB in Docker**:

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Mac).
2. From the **`backend/`** folder:
   ```bash
   docker compose up -d
   ```
3. In **`backend/.env`** set **only** this (comment out or remove the Atlas URI):
   ```env
   MONGODB_URI=mongodb://127.0.0.1:27017/indyverse
   ```
4. `npm run dev` — data lives in Docker; your app code is unchanged.

Stop the DB when done: `docker compose down` (add `-v` to wipe data).

---

# MongoDB Atlas: why “IP not whitelisted” happens

## Mac “IP address” ≠ Atlas “your IP”

In **System Settings → Wi‑Fi → Details**, the **IP address** (e.g. `100.70.x.x` or `192.168.x.x`) is usually your address **on your local network** (or CGNAT). **MongoDB Atlas** must allow the **public** IP that your traffic uses when it leaves your ISP and hits the internet.

So: **whitelist the public IP**, not only the number shown in Wi‑Fi details (they are often different).

## Fix (pick one)

1. **Recommended:** From the `backend` folder run:
   ```bash
   npm run atlas:public-ip
   ```
   Copy the IP it prints.

2. In **Atlas → Network Access → Add IP Address**, add **`YOUR_IP/32`** (or use **Add Current IP Address** in the Atlas UI while on the same machine/network).

3. Wait **1–2 minutes**, then `npm run dev` again.

## Hackathon shortcut

Add **`0.0.0.0/0`** (allow from anywhere) only for demos — **weaker security**, but removes IP drift while you move between Wi‑Fi networks.

## Still failing?

- Turn **VPN** off and retry (VPN changes the public IP).
- Confirm the cluster is **not paused** (Atlas → Database).
- Confirm **`MONGODB_URI`** user/password match **Database Access** (not your Atlas login email).
