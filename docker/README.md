# Docker Build and Run Instructions

## Build the Docker Image

```bash
cd c:\Users\tripv\Desktop\PIIExtension\docker
docker build -t pii-extension-presidio .
```

This builds a Docker image with:
- Python 3.11
- Presidio analyzer and anonymizer
- spaCy with en_core_web_lg model
- Flask API server
- Custom patterns

## Run the Container

```bash
docker run -d --name pii-extension-presidio -p 5000:5000 --rm pii-extension-presidio
```

Options:
- `-d`: Run in detached mode
- `--name`: Container name
- `-p 5000:5000`: Map port 5000
- `--rm`: Remove container when stopped

## Test the API

### Health Check
```bash
curl http://localhost:5000/health
```

Expected: `{"status":"healthy","service":"presidio-api"}`

### Detect PII
```powershell
$body = @{
    text = "Contact john.doe@example.com or call 555-123-4567"
    entities = @("EMAIL_ADDRESS", "PHONE_NUMBER")
    language = "en"
} | ConvertTo-Json

Invoke-RestMethod -Method Post -Uri "http://localhost:5000/detect" -Body $body -ContentType "application/json"
```

### Anonymize PII
```powershell
$body = @{
    text = "Contact john.doe@example.com or call 555-123-4567"
    entities = @("EMAIL_ADDRESS", "PHONE_NUMBER")
    masking_pattern = "replace"
    language = "en"
} | ConvertTo-Json

Invoke-RestMethod -Method Post -Uri "http://localhost:5000/anonymize" -Body $body -ContentType "application/json"
```

### Test with Custom Patterns
```powershell
$body = @{
    text = "AWS Key: AKIAIOSFODNN7EXAMPLE and token ghp_1234567890abcdefghijklmnopqrstuvwx"
    entities = @()
    custom_patterns = @(
        @{
            name = "AWS_ACCESS_KEY"
            pattern = "AKIA[0-9A-Z]{16}"
            score = 0.95
        },
        @{
            name = "GITHUB_TOKEN"
            pattern = "ghp_[a-zA-Z0-9]{36}"
            score = 0.95
        }
    )
    masking_pattern = "replace"
} | ConvertTo-Json -Depth 3

Invoke-RestMethod -Method Post -Uri "http://localhost:5000/anonymize" -Body $body -ContentType "application/json"
```

## Stop the Container

```bash
docker stop pii-extension-presidio
```

## View Logs

```bash
docker logs pii-extension-presidio
```

## Rebuild After Changes

```bash
docker stop pii-extension-presidio
docker rmi pii-extension-presidio
docker build -t pii-extension-presidio .
docker run -d --name pii-extension-presidio -p 5000:5000 --rm pii-extension-presidio
```

## Troubleshooting

### Port Already in Use
```bash
# Find process using port 5000
netstat -ano | findstr :5000

# Stop the container if running
docker stop pii-extension-presidio
```

### Container Won't Start
```bash
# Check Docker logs
docker logs pii-extension-presidio

# Run in interactive mode to see errors
docker run --rm -it -p 5000:5000 pii-extension-presidio
```

### Build Fails
- Ensure Docker Desktop is running
- Check internet connection (needs to download packages)
- Try building with --no-cache: `docker build --no-cache -t pii-extension-presidio .`
