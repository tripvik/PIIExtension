# PII Masking Extension for VS Code

**Detect and mask Personally Identifiable Information (PII) in your code, logs, and documents using Microsoft Presidio.**

Protect sensitive data with support for **Docker** (no Python required!) or **Python** runtime, plus **custom pattern detection** for API keys, tokens, and secrets.

---

## ✨ Features

### 🔒 Comprehensive PII Detection
- **Email addresses**, phone numbers, credit cards, SSNs
- **Names**, locations, dates, IP addresses
- **16+ built-in token patterns**: AWS keys, GitHub tokens, Stripe secrets, OpenAI keys, JWT, and more
- **Custom regex patterns**: Define your own patterns for internal IDs, API keys, or any sensitive data

### 🐳 Flexible Runtime Options
- **Docker**: Run Presidio in a container (no Python installation needed!)
- **Python**: Use local Python with Presidio installed
- **Auto Mode**: Tries Docker first, falls back to Python automatically

### 🎛️ Powerful Masking
- **Replace**: Mask with descriptive tags like `<EMAIL_ADDRESS>` or `<AWS_ACCESS_KEY>`
- **Redact**: Replace with asterisks `***`
- **Hash**: Replace with cryptographic hashes

### 🎨 Easy to Use
- Command Palette integration for all operations
- Works on entire documents or selections
- Pattern management UI for adding custom patterns
- Real-time detection with detailed results

---

## 📥 Installation

### From VSIX (Recommended for Testing)
1. Download `pii-masking-extension-0.0.2.vsix`
2. In VS Code: `Ctrl+Shift+P` → `Extensions: Install from VSIX...`
3. Select the downloaded file
4. Reload VS Code

### From Marketplace
Search for "PII Masking" in the VS Code Extensions view.

---

## 🚀 Quick Start

### Option 1: Docker (Easiest - No Python Required)

1. **Install Docker Desktop** from [docker.com](https://www.docker.com/products/docker-desktop)
2. **Setup**: `Ctrl+Shift+P` → `PII Masking: Setup Docker Environment`
3. Wait 2-3 minutes for image build (one-time)
4. **Done!** Start detecting PII

### Option 2: Python

1. **Install Python 3.7+** from [python.org](https://www.python.org)
2. **Setup**: `Ctrl+Shift+P` → `PII Masking: Setup Python Environment`
3. Follow terminal prompts to install Presidio
4. **Done!** Start detecting PII

---

## 📖 Usage

### Detect PII (No Changes)
1. Open a file with sensitive data
2. `Ctrl+Shift+P` → `PII Masking: Detect PII in Document`
3. View detected entities in Output panel

### Mask PII (Replace Sensitive Data)
1. Open a file with sensitive data
2. `Ctrl+Shift+P` → `PII Masking: Mask PII in Document`
3. All PII replaced with typed tags

### Mask Selection Only
1. Select text containing PII
2. `Ctrl+Shift+P` → `PII Masking: Mask PII in Selection`
3. Only selected text is masked

---

## 🔧 Configuration

### Basic Settings

```json
{
  // Runtime mode
  "piiMasking.runtime": "auto",  // "auto" | "docker" | "python"
  
  // Masking style
  "piiMasking.maskingPattern": "replace",  // "replace" | "redact" | "hash"
  
  // PII types to detect
  "piiMasking.entities": [
    "EMAIL_ADDRESS",
    "PHONE_NUMBER",
    "CREDIT_CARD",
    "US_SSN",
    "PERSON",
    "LOCATION"
  ]
}
```

### Enable Token Detection

Detect API keys, tokens, and secrets:

```json
{
  "piiMasking.enableTokenPatterns": true,
  "piiMasking.tokenTypes": [
    "AWS_ACCESS_KEY",      // AKIA[0-9A-Z]{16}
    "GITHUB_TOKEN",        // ghp_...
    "STRIPE_SECRET_KEY",   // sk_live_...
    "OPENAI_API_KEY",      // sk-...
    "JWT_TOKEN",           // eyJ...
    "BEARER_TOKEN",        // Bearer ...
    "PRIVATE_KEY"          // -----BEGIN PRIVATE KEY-----
  ]
}
```

### Custom Patterns

Add your own regex patterns:

```json
{
  "piiMasking.customPatterns": [
    {
      "name": "EMPLOYEE_ID",
      "pattern": "EMP-\\d{6}",
      "score": 0.9
    },
    {
      "name": "INTERNAL_TOKEN",
      "pattern": "tok_[a-zA-Z0-9]{32}",
      "score": 0.85
    }
  ]
}
```

**Or use the UI**: `Ctrl+Shift+P` → `PII Masking: Manage Custom Patterns`

---

## 🎯 Examples

### Example 1: Protect API Keys in Code

**Before**:
```python
api_key = "AKIAIOSFODNN7EXAMPLE"
github_token = "ghp_1234567890abcdefghijklmnopqrstuvwx"
stripe_key = "sk_live_4eC39HqLyjWDarjtT1zdp7dc"
```

**Enable token patterns**, run `Mask PII in Document`:

**After**:
```python
api_key = "<AWS_ACCESS_KEY>"
github_token = "<GITHUB_TOKEN>"
stripe_key = "<STRIPE_SECRET_KEY>"
```

### Example 2: Clean Log Files

**Before**:
```
User john.doe@example.com logged in from 192.168.1.100
Called support at 555-123-4567
Transaction: Card ending in 4532-1234-5678-9010
```

**After**:
```
User <EMAIL_ADDRESS> logged in from <IP_ADDRESS>
Called support at <PHONE_NUMBER>
Transaction: Card ending in <CREDIT_CARD>
```

### Example 3: Custom Internal IDs

**Add custom pattern**:
```json
{
  "name": "ORDER_ID",
  "pattern": "ORD-\\d{8}",
  "score": 0.9
}
```

**Before**: `Order ORD-12345678 shipped`  
**After**: `Order <ORDER_ID> shipped`

---

## 📋 Commands

| Command | Description |
|---------|-------------|
| `PII Masking: Setup Docker Environment` | Build and start Docker container |
| `PII Masking: Setup Python Environment` | Install Python dependencies |
| `PII Masking: Detect PII in Document` | Show detected PII (no changes) |
| `PII Masking: Mask PII in Document` | Anonymize entire document |
| `PII Masking: Mask PII in Selection` | Anonymize selected text |
| `PII Masking: Manage Custom Patterns` | Add/remove custom detection patterns |
| `PII Masking: Switch Runtime` | Change between Docker/Python |

---

## 🛠️ Built-in Token Patterns

When `enableTokenPatterns` is true, detects:

**API Keys**:
- AWS Access Key (`AKIA[0-9A-Z]{16}`)
- GitHub Token (`ghp_[a-zA-Z0-9]{36}`)
- Stripe Secret (`sk_live_[a-zA-Z0-9]{24,}`)
- OpenAI Key (`sk-[a-zA-Z0-9]{48}`)
- Google API Key (`AIza[0-9A-Za-z-_]{35}`)
- Slack Token, Twilio Key, and more

**Headers & Auth**:
- Bearer Token (`Bearer [token]`)
- Basic Auth (`Basic [credentials]`)
- API Key Headers (`x-api-key: ...`)

**Secrets**:
- JWT Tokens (`eyJ...`)
- Private Keys (`-----BEGIN PRIVATE KEY-----`)
- Generic API Key Patterns

---

## 🐳 Docker vs Python

| Feature | Docker | Python |
|---------|--------|--------|
| **Setup** | One-time build (~3 min) | Install packages (~10 min) |
| **Requirements** | Docker Desktop | Python 3.7+ |
| **Performance** | Fast (container reuse) | Fast (native) |
| **Pros** | No Python needed, consistent | Direct integration |
| **Cons** | Requires Docker Desktop | Requires Python installation |

**Recommendation**: Use Docker if you have Docker Desktop, otherwise use Python.

---

## 🔍 Troubleshooting

### Docker Issues

**"Docker is not installed"**
- Install Docker Desktop from [docker.com](https://www.docker.com/products/docker-desktop)
- Restart VS Code after installation

**"Container build failed"**
- Ensure Docker Desktop is running
- Check internet connection
- Try: `docker build --no-cache -t pii-extension-presidio ./docker`

### Python Issues

**"Presidio not installed"**
- Run `PII Masking: Setup Python Environment`
- Or manually: `pip install presidio-analyzer presidio-anonymizer`
- Download spaCy model: `python -m spacy download en_core_web_lg`

**"Python command not found"**
- Install Python from [python.org](https://www.python.org)
- Set `piiMasking.pythonPath` in settings to Python executable path

### Pattern Issues

**Pattern not detecting**
- Verify regex is valid using a regex tester
- Check pattern score (lower = more sensitive)
- Ensure pattern is enabled in settings

---

## 🔐 Privacy & Security

- **100% Local**: All processing happens on your machine (Docker or Python)
- **No External Calls**: No data sent to external servers
- **No Telemetry**: Extension does not collect or transmit data
- **Open Source**: Based on Microsoft Presidio (Apache 2.0 license)

Your sensitive data never leaves your machine! 🔒

---

## 📄 License

MIT License - See LICENSE file for details.

Built with [Microsoft Presidio](https://github.com/microsoft/presidio) - an open-source PII detection and anonymization framework.

---

## 🤝 Contributing

Found a bug or have a feature request? Please open an issue on our GitHub repository.

---

## 📊 Version History

### 0.0.2 (Latest)
- ✨ Added Docker runtime support (no Python required!)
- ✨ Added 16+ built-in token patterns (AWS, GitHub, Stripe, JWT, etc.)
- ✨ Added custom pattern support with regex
- ✨ Added pattern management UI
- ✨ Added runtime switching (Docker/Python/Auto)
- 📝 Comprehensive documentation and examples

### 0.0.1
- 🎉 Initial release
- ✅ Basic PII detection (email, phone, SSN, credit card, person, location)
- ✅ Python runtime with Presidio
- ✅ Three masking modes (replace, redact, hash)
- ✅ Document and selection masking

---

## 🌟 Support

If you find this extension helpful, please:
- ⭐ Star the repository
- 📝 Leave a review on the VS Code Marketplace
- 🐛 Report issues or suggest features

---

**Protect your sensitive data with confidence!** 🛡️
