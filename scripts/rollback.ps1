Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "Reverting project to stable single-room version..." -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan
git checkout backup-stable-single-room
Write-Host "`nReverted successfully! You are now back on the stable single-room version." -ForegroundColor Green
