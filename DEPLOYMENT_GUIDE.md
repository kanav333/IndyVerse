# IndyVerse Response - Deployment Guide (Option A: Fastest & Safest)

## Overview
This guide covers deploying IndyVerse Response using:
- **Frontend**: Vercel (serverless)
- **Backend**: Render (Node.js web service)
- **Inference**: Local machine (Person1 Python service)

## Prerequisites

Before starting, ensure you have:
- GitHub account
- Vercel account (free tier)
- Render account (free tier)
- MongoDB Atlas account (free tier) - or use local MongoDB
- Your project pushed to GitHub

---

## Part 1: Backend Deployment (Render)

### Step 1: Set up MongoDB Atlas (or use local MongoDB)

**Option A: MongoDB Atlas (Cloud)**
1. Go to https://www.mongodb.com/cloud/atlas
2. Create a free account
3. Create a new cluster
4. In **Security > Network Access**, add your Render IP:
   - Add `0.0.0.0/0` (allows all IPs - insecure for production)
   - Or create a Render account first, then add Render's static IP
5. Create a database user with username/password
6. Copy the connection string (you'll need this for Render env vars)

**Option B: Local MongoDB**
- Install Docker: https://www.docker.com/
- From `/backend/`: `docker compose up -d`
- Use `MONGODB_URI=mongodb://127.0.0.1:27017/indyverse`
- (Only works for local demos, not for remote Render)

### Step 2: Push to GitHub

From the project root:
```bash
git add -A
git commit -m "Add deployment configs for Vercel and Render"
git push origin main
```

### Step 3: Deploy to Render

1. Go to https://render.com
2. Click **New +** → **Web Service**
3. Select **Build and deploy from a Git repository**
4. Connect your GitHub account and select the `IndyVerse` repository
5. Fill in the form:
   - **Name**: `indyverse-response-backend`
   - **Environment**: `Node`
   - **Build Command**: `cd backend && npm install && npm run build`
   - **Start Command**: `cd backend && npm start`
   - **Plan**: Free
6. Click **Create Web Service**

### Step 4: Set Environment Variables in Render

In the Render dashboard for your service:
1. Go to **Environment** tab
2. Add the following variables:

```
PORT = 3001
MONGODB_URI = mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/indyverse?retryWrites=true&w=majority
CORS_ORIGIN = *
PUBLIC_BASE_URL = https://indyverse-response-backend.onrender.com
ELEVENLABS_API_KEY = (optional - your ElevenLabs API key)
ELEVENLABS_VOICE_ID = (optional - your ElevenLabs voice ID)
```

3. Click **Save Changes**

### Step 5: Verify Backend Deployment

Wait ~2-3 minutes for the deployment to complete. Visit:
```
https://indyverse-response-backend.onrender.com/health
```

You should see a response confirming the backend is running.

---

## Part 2: Frontend Deployment (Vercel)

### Step 1: Deploy to Vercel

1. Go to https://vercel.com
2. Click **Add New +** → **Project**
3. Import your GitHub repository
4. Fill in the form:
   - **Framework Preset**: Vite
   - **Root Directory**: `frontend`
5. Click **Deploy**

Vercel will auto-detect the Vite setup and build configuration.

### Step 2: Set Environment Variables in Vercel

In the Vercel dashboard for your project:
1. Go to **Settings** → **Environment Variables**
2. Add the following:

```
VITE_API_BASE_URL = https://indyverse-response-backend.onrender.com
VITE_PERSON1_URL = http://<your-local-ip>:3002
```

For `VITE_PERSON1_URL`:
- If on same LAN: `http://192.168.1.X:3002` (use your machine's LAN IP)
- If using ngrok tunnel: `https://your-ngrok-url.ngrok-free.app`
- If using port forwarding: `https://your-public-ip:3002`

3. Click **Save**

### Step 3: Trigger Redeploy

1. In Vercel dashboard, go to **Deployments**
2. Click **Redeploy** on the latest deployment
3. Wait for the build to complete

Your frontend will be live at: `https://your-project-name.vercel.app`

---

## Part 3: Local Person1 Inference Service

Person1 (Python computer vision) must run on your local machine (or a dedicated GPU machine).

### Step 1: Set up Python Environment

From `IndyVerse/person1/`:

```bash
# Create virtual environment
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt
```

### Step 2: Start the Person1 Service

```bash
python app.py
```

You should see output like:
```
Person1 Service running on http://0.0.0.0:3002
```

### Step 3: Verify Person1 is Reachable

From your machine (same LAN):
```bash
curl http://localhost:3002/health
```

Or from another machine on the LAN:
```bash
curl http://<your-machine-ip>:3002/health
```

### Step 4: (Optional) Expose Person1 Over the Internet

If you need Person1 accessible from the deployed frontend over the internet:

**Option A: ngrok tunnel**
```bash
ngrok http 3002
```
Copy the ngrok URL and update `VITE_PERSON1_URL` in Vercel to the ngrok URL.

**Option B: Port forward**
- Set up port forwarding on your router (3002 → your machine)
- Update `VITE_PERSON1_URL` in Vercel to `https://your-public-ip:3002`
- (Requires HTTPS, self-signed certificates may not work)

**Option C: SSH tunnel from Render**
If you want Render to communicate with local Person1:
```bash
ssh -R 3002:localhost:3002 user@your-machine.com
```

---

## Part 4: Testing the End-to-End Deployment

### Local Testing (Recommended)

1. Start Person1 locally:
   ```bash
   cd person1
   python app.py
   ```

2. Start backend locally:
   ```bash
   cd backend
   npm run dev
   ```

3. Start frontend locally:
   ```bash
   cd frontend
   npm run dev
   ```

4. Open http://localhost:5173
5. Test the camera feed and incident detection

### Remote Testing

1. Open your Vercel frontend URL: `https://your-project-name.vercel.app`
2. Ensure Person1 service is running and reachable at the configured URL
3. Backend should be running on Render
4. Open the mobile camera page on iPhone on the same LAN as Person1
5. Test incident detection and dashboard

---

## Part 5: Monitoring & Troubleshooting

### View Backend Logs (Render)

1. Go to Render dashboard
2. Click on your service
3. Go to **Logs** tab
4. Check for errors or startup messages

### View Frontend Build (Vercel)

1. Go to Vercel dashboard
2. Click on your project
3. Go to **Deployments** tab
4. Click on a deployment to see build logs

### Check MongoDB Connection

From backend logs, look for:
```
MongoDB connected to indyverse database
```

If MongoDB connection fails:
- Verify `MONGODB_URI` is correct
- Check MongoDB Atlas Network Access allows Render IPs
- Verify username/password are URL-encoded (@ → %40)

### Test API Endpoints

```bash
# Backend health
curl https://indyverse-response-backend.onrender.com/health

# Person1 health (from Person1 machine)
curl http://localhost:3002/health

# Test socket connection
curl https://your-project-name.vercel.app
```

---

## Part 6: Environment Variables Cheat Sheet

### Frontend (Vercel)
```
VITE_API_BASE_URL=https://indyverse-response-backend.onrender.com
VITE_PERSON1_URL=http://192.168.1.X:3002
```

### Backend (Render)
```
PORT=3001
MONGODB_URI=mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/indyverse?retryWrites=true&w=majority
CORS_ORIGIN=*
PUBLIC_BASE_URL=https://indyverse-response-backend.onrender.com
ELEVENLABS_API_KEY=(optional)
ELEVENLABS_VOICE_ID=(optional)
```

### Local (Person1 & Backend Dev)
```
# Person1 (auto-runs on :3002)
# Backend runs on :3001 by default
# Frontend dev runs on :5173 by default
```

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                     INTERNET / VERCEL                       │
│  ┌───────────────────────────────────────────────────────┐ │
│  │  Frontend (React)                                     │ │
│  │  https://your-project-name.vercel.app                │ │
│  │  - Dashboard UI                                       │ │
│  │  - Incident management                               │ │
│  └──────────┬──────────────────────────┬─────────────────┘ │
└─────────────┼──────────────────────────┼──────────────────┘
              │                          │
              │ HTTPS                    │ WebSocket
              │                          │ (for live video)
              ▼                          ▼
      ┌────────────────────┐   ┌────────────────────┐
      │ Render Backend     │   │   Local Machine    │
      │ Node.js + Express  │   │   (Same LAN)       │
      │ :3001              │   │                    │
      │                    │   │  ┌────────────────┐│
      │ - Incident Engine  │   │  │ Person1 (Py)   ││
      │ - Socket.IO        │   │  │ OpenCV, YOLO   ││
      │ - API endpoints    │   │  │ :3002          ││
      │                    │   │  └────────────────┘│
      └──────────┬─────────┘   └────────────────────┘
                 │
                 │ (optional) MongoDB Atlas
                 │ Cloud database
                 ▼
      ┌────────────────────┐
      │ MongoDB Atlas      │
      │ Cloud persistence  │
      │ (free tier)        │
      └────────────────────┘
```

---

## Costs (Free Tier)

- **Vercel**: Free (5 deployments/month, generous bandwidth)
- **Render**: Free (but spins down after 15 min inactivity)
- **MongoDB Atlas**: Free (512 MB storage)
- **Total**: $0/month

*Note: Render's free tier spins down after 15 minutes. Upgrade to $5/month for always-on.*

---

## Next Steps

1. Deploy backend to Render ✓
2. Deploy frontend to Vercel ✓
3. Keep Person1 running locally ✓
4. Test end-to-end from your iPhone
5. Collect demo data
6. (Optional) Upgrade Render to paid tier for reliable demo

---

## Support

For issues:
- Check Render logs: https://dashboard.render.com
- Check Vercel logs: https://vercel.com/dashboard
- Check local Person1 logs: terminal where you ran `python app.py`
- Verify network connectivity: Both machines on same LAN
- Test MongoDB: `npm run mongo:ping` from backend/
