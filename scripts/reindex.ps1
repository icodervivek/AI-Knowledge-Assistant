# Triggers a full re-index of all documents via the API.
# Uses the admin API_KEY from server/.env, so every user's documents are rebuilt.

$envFile = Join-Path $PSScriptRoot "..\server\.env"
$apiKey = $null
if (Test-Path $envFile) {
    $line = Get-Content $envFile | Where-Object { $_ -match '^\s*API_KEY\s*=' } | Select-Object -First 1
    if ($line) { $apiKey = ($line -split '=', 2)[1].Trim().Trim('"') }
}

if (-not $apiKey) {
    Write-Host "API_KEY not found in server/.env" -ForegroundColor Red
    exit 1
}

$url = "http://localhost:8000/reindex"

Write-Host "Triggering re-index..." -ForegroundColor Cyan

try {
    $response = Invoke-RestMethod -Uri $url -Method POST -Headers @{ "X-API-Key" = $apiKey } -ContentType "application/json"
    Write-Host ""
    Write-Host "Re-index complete!" -ForegroundColor Green
    Write-Host "  Files indexed  : $($response.files_indexed)" -ForegroundColor White
    Write-Host "  Chunks indexed : $($response.chunks_indexed)" -ForegroundColor White
} catch {
    Write-Host ""
    Write-Host "Re-index failed. Is the backend running?" -ForegroundColor Red
    Write-Host "Start it with: make run" -ForegroundColor Yellow
}
