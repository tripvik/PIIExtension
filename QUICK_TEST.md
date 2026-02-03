# Quick Test Guide - Custom Token Patterns

## ✅ What's Been Done

1. **Created `.vscode/settings.json`** with 7 custom token patterns
2. **Docker container running** on port 5000
3. **Patterns configured** as `customPatterns` (not `enableTokenPatterns`)

## 🧪 Test the Extension

### Step 1: Reload VS Code
```
Ctrl+Shift+P → "Developer: Reload Window"
```

### Step 2: Verify Patterns Loaded
```
Ctrl+Shift+P → "PII Masking: Manage Custom Patterns" → "View All Patterns"
```
You should see 7 patterns listed in the Output panel.

### Step 3: Test on File
1. Open `test-samples/api-tokens-test.txt`
2. Run: `Ctrl+Shift+P` → `PII Masking: Mask PII in Document`
3. Check if tokens are masked

## 📋 Expected Results

**Before**:
```
AWS Access Key: AKIAIOSFODNN7EXAMPLE
GitHub Token: ghp_1234567890abcdefghijklmnopqrstuvwx
Stripe Secret: sk_live_4eC39HqLyjWDarjtT1zdp7dc
Email: john@example.com
```

**After Masking**:
```
AWS Access Key: <AWS_ACCESS_KEY>
GitHub Token: <GITHUB_TOKEN>
Stripe Secret: <STRIPE_SECRET_KEY>
Email: <EMAIL_ADDRESS>
```

## 🔍 Troubleshooting

**If patterns still not detecting**:
1. Check Output panel for errors
2. Verify Docker container is running: `docker ps`
3. Check settings are loaded: Open `.vscode/settings.json`
4. Try Python runtime instead: Set `"piiMasking.runtime": "python"`

**Docker API Test** (bypasses extension):
```bash
curl -X POST http://localhost:5000/anonymize -H "Content-Type: application/json" -d "@test_all_tokens.json"
```

This should show all tokens masked, confirming Docker is working.

## 📝 Your Current Settings

Location: `.vscode/settings.json`

```json
{
  "piiMasking.runtime": "docker",
  "piiMasking.customPatterns": [
    {"name": "AWS_ACCESS_KEY", "pattern": "AKIA[0-9A-Z]{16}", "score": 0.95},
    {"name": "GITHUB_TOKEN", "pattern": "ghp_[a-zA-Z0-9]{36}", "score": 0.95},
    {"name": "STRIPE_SECRET_KEY", "pattern": "sk_live_[a-zA-Z0-9]{24,}", "score": 0.95},
    {"name": "OPENAI_API_KEY", "pattern": "sk-[a-zA-Z0-9]{48}", "score": 0.90},
    {"name": "JWT_TOKEN", "pattern": "eyJ...", "score": 0.85},
    {"name": "GOOGLE_API_KEY", "pattern": "AIza...", "score": 0.90},
    {"name": "BEARER_TOKEN", "pattern": "Bearer ...", "score": 0.85}
  ]
}
```

**Note**: `enableTokenPatterns` is set to `false` - we're using custom patterns directly!
