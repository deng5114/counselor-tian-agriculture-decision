param(
  [string]$DbName = 'agriculture_experiment_56',
  [int]$DbPort = 3307
)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
if ($DbName -notin @('agriculture_experiment_56', 'agriculture_experiment_56_fresh')) {
  throw '请使用实验专用数据库，避免在业务库执行实验。'
}
$env:DB_HOST = '127.0.0.1'
$env:DB_PORT = "$DbPort"
$env:DB_USER = 'root'
$env:DB_PASSWORD = ''
$env:DB_NAME = $DbName
Push-Location $projectRoot
try {
  $testFiles = Get-ChildItem -LiteralPath 'server/test' -Filter '*.test.js' | ForEach-Object FullName
  & node --test --test-reporter=tap @testFiles
  $testExit = $LASTEXITCODE
  if ($testExit -ne 0) { throw "测试失败，退出码 $testExit" }
} finally { Pop-Location }
