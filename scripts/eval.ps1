# Runs the evaluation report and opens the output chart

Write-Host "Running evaluation report..." -ForegroundColor Cyan

$serverPath = Resolve-Path (Join-Path $PSScriptRoot "..\server")
$python = Join-Path $serverPath "venv\Scripts\python.exe"
$output = Join-Path $serverPath "exports\eval_report.png"

try {
    # Run from server/ so relative paths (logs/, exports/) resolve
    Push-Location $serverPath
    & $python "tools\eval_report.py"

    if (Test-Path $output) {
        Write-Host ""
        Write-Host "Report saved to: $output" -ForegroundColor Green
        Write-Host "Opening chart..." -ForegroundColor Cyan
        Start-Process $output
    }
} catch {
    Write-Host "Eval failed: $_" -ForegroundColor Red
} finally {
    Pop-Location
}
