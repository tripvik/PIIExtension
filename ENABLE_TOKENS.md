# Enable Token Detection - Quick Setup Guide

## The Issue

Token patterns (AWS, GitHub, Stripe, etc.) are **disabled by default**. You need to enable them in settings.

## ✅ Solution: Enable Token Patterns

### Option 1: Via Settings UI (Easiest)

1. **Open Settings**: `Ctrl+,` or `File > Preferences > Settings`
2. **Search**: Type `pii masking token`
3. **Enable**: Check `Pii Masking: Enable Token Patterns`
4. **Done!** Now run `PII Masking: Mask PII in Document`

### Option 2: Via settings.json

1. **Open Settings JSON**: `Ctrl+Shift+P` → `Preferences: Open User Settings (JSON)`
2. **Add**:
   ```json
   {
     "piiMasking.enableTokenPatterns": true
   }
   ```
3. **Save** and **Done!**

### Option 3: Via Command (Coming in future update)

`Ctrl+Shift+P` → `PII Masking: Manage Custom Patterns` → `Enable Token Detection`

---

## What Gets Detected

Once enabled, these patterns are automatically detected:

### API Keys (9 patterns)
✅ AWS Access Key - `AKIAIOSFODNN7EXAMPLE`  
✅ GitHub Token - `ghp_...`  
✅ Stripe Secret - `sk_live_...`  
✅ OpenAI Key - `sk-...`  
✅ Google API - `AIza...`  
✅ Slack Token - `xox...`  
✅ Twilio Key - `SK...`  

### Headers (4 patterns)
✅ Bearer Token - `Bearer ...`  
✅ Basic Auth - `Basic ...`  
✅ API Key Headers - `x-api-key: ...`  

### Secrets (3 patterns)
✅ JWT - `eyJ...`  
✅ Private Keys - `-----BEGIN PRIVATE KEY-----`  

---

## Test It

**Before enabling**:
```
AWS Key: AKIAIOSFODNN7EXAMPLE
```
→ Not masked (only built-in PII like EMAIL detected)

**After enabling**:
```
AWS Key: <AWS_ACCESS_KEY>
```
→ Masked! ✅

---

## Full Configuration Example

```json
{
  "piiMasking.runtime": "docker",
  "piiMasking.enableTokenPatterns": true,
  "piiMasking.tokenTypes": [
    "AWS_ACCESS_KEY",
    "GITHUB_TOKEN",
    "STRIPE_SECRET_KEY",
    "OPENAI_API_KEY",
    "JWT_TOKEN",
    "BEARER_TOKEN"
  ],
  "piiMasking.maskingPattern": "replace"
}
```

**Note**: `tokenTypes` is optional. If not specified, ALL 16+ patterns are enabled.

---

## Why Disabled by Default?

Token detection can occasionally produce false positives on random strings. We default to **opt-in** so users can enable only when needed for their specific use case.

---

## Quick Test Steps

1. ✅ Enable token patterns (see above)
2. ✅ Open `test-samples/api-tokens-test.txt`
3. ✅ Run: `Ctrl+Shift+P` → `PII Masking: Mask PII in Document`
4. ✅ **AWS, GitHub, Stripe, JWT should all be masked!**

---

**Need help?** Check the main README.md for full documentation.
