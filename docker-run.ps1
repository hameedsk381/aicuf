$ErrorActionPreference = "Stop"
Push-Location $PSScriptRoot
try {
    docker compose up --build -d @args
    exit $LASTEXITCODE
} finally {
    Pop-Location
}
