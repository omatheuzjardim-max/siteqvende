cd "E:\Site & Lead\site\site - site&lead"
git add server/routes.ts
git commit -m "Add admin blog seed endpoint"
git push origin main

imagens:
cd "E:\Site & Lead\site\site - site&lead"; git add -A; git commit -m "Atualizações"; git push origin main



COMANDO PARA FAZER ESPELHAMENTO DE CONFIGURAÇÃO DO BACKEND - BANCO OFF PRO BANCO ONLINE


 cd "E:\Site & Lead\site\site - site&lead"
>> $env:DATABASE_URL='postgresql://postgres:DbhaJpTYDBFwHryidUfarVqrQVhFhsne@postgres.railway.internal:5432/railway'                                                          
>> node ".\node_modules\tsx\dist\cli.mjs" ".\scripts\migrate-sqlite-to-postgres.ts"

REINICIAR O SERVIDOR:

$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
Get-NetTCPConnection -LocalPort 5001 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
cd "E:\Site & Lead\site\site - site&lead"
$env:PORT=5001
.\start_dev.ps1

ou

$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
Get-NetTCPConnection -LocalPort 5001 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
cd "E:\Site & Lead\site\site - site&lead"
npm rebuild better-sqlite3
$env:PORT=5001
.\start_dev.ps1
