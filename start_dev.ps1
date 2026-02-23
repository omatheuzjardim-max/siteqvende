$machinePath = [Environment]::GetEnvironmentVariable("Path", "Machine")
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ($machinePath -or $userPath) {
  $env:Path = "$machinePath;$userPath"
}

$env:NODE_ENV="development"
node "node_modules\tsx\dist\cli.mjs" "server/index.ts"
