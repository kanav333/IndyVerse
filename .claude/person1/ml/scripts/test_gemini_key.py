#!/usr/bin/env python3
"""Quick Gemini API key + model validator for IndyVerse Response."""

import os
import sys
from pathlib import Path

# ── Load key from .env ────────────────────────────────────────────
env_path = Path(__file__).parent.parent / ".env"
if env_path.exists():
    for line in env_path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#"): continue
        k, _, v = line.partition("=")
        if k.strip() and v.strip() and k.strip() not in os.environ:
            os.environ[k.strip()] = v.strip()

KEY = os.environ.get("GEMINI_API_KEY", "").strip()

print(f"\n{'='*60}")
print("  IndyVerse — Gemini Key + Model Test")
print(f"{'='*60}")

if not KEY:
    print("  ❌  GEMINI_API_KEY is not set in .env")
    print(f"  File: {env_path}")
    sys.exit(1)

masked = KEY[:8] + "..." + KEY[-4:]
print(f"  Key     : {masked}  ({len(KEY)} chars)")
print(f"  File    : {env_path}")

# ── Suppress noisy warnings ───────────────────────────────────────
import warnings
warnings.filterwarnings("ignore")

try:
    import google.generativeai as genai
except ImportError:
    print("  ❌  google-generativeai not installed")
    print("  Run: pip3 install google-generativeai")
    sys.exit(1)

# ── Test each model name ──────────────────────────────────────────
MODELS_TO_TRY = [
    "gemini-1.5-flash",
    "gemini-1.5-flash-latest",
    "gemini-2.0-flash",
    "gemini-pro",
]

print(f"\n  Testing key against Gemini API...\n")

genai.configure(api_key=KEY)
success = False

for model_name in MODELS_TO_TRY:
    try:
        model = genai.GenerativeModel(model_name)
        response = model.generate_content("Reply with exactly one word: OK")
        text = response.text.strip()
        print(f"  ✅  {model_name:<30} → response: '{text[:40]}'")
        success = True
        break
    except Exception as e:
        err = str(e)
        if "API_KEY_INVALID" in err or "400" in err:
            print(f"  ❌  {model_name:<30} → KEY INVALID: {err[:80]}")
            break   # key is bad, no point trying other models
        elif "404" in err or "not found" in err.lower():
            print(f"  ⚠️   {model_name:<30} → model not found, trying next...")
        elif "429" in err or "quota" in err.lower():
            print(f"  ⚠️   {model_name:<30} → quota exceeded")
            break
        else:
            print(f"  ⚠️   {model_name:<30} → {err[:80]}")

print(f"\n{'='*60}")
if success:
    print("  ✅  KEY IS VALID — Gemini Vision is ready")
    print("  Restart the server and Gemini scene descriptions will appear.")
else:
    print("  ❌  KEY FAILED — get a new key:")
    print("  1. Go to https://aistudio.google.com/app/apikey")
    print("  2. Click 'Create API key' → copy it")
    print(f"  3. Paste into: {env_path}")
    print("  4. Restart the server")
print(f"{'='*60}\n")
