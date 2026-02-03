# Changelog

All notable changes to the PII Masking Extension will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.0.2] - 2026-02-02

### Added
- **Docker runtime support** - Run Presidio in a container without Python installation
- **16+ built-in token patterns** - AWS keys, GitHub tokens, Stripe secrets, OpenAI keys, JWT, and more
- **Custom pattern support** - Define your own regex patterns for sensitive data detection
- **Pattern management UI** - Visual interface for managing custom patterns
- **Runtime switching** - Seamlessly switch between Docker/Python/Auto modes
- **Bearer tokens and auth headers** - Detect authorization headers and API keys

### Changed
- Improved documentation with comprehensive examples
- Enhanced error handling for runtime detection

## [0.0.1] - 2026-01-15

### Added
- Initial release
- Basic PII detection using Microsoft Presidio
- Support for email, phone, SSN, credit card, person, and location entities
- Three masking modes: replace, redact, and hash
- Document and selection masking
- Python runtime with Presidio integration
- Sidebar settings panel
