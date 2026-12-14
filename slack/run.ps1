$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$config = Import-Clixml (Join-Path $PSScriptRoot '..\runtime\slack-profile.xml')
$env:SLACK_CHANNEL = $config.Channel
$env:SLACK_OPERATOR = $config.Operator
$env:SLACK_BOT_TOKEN = [Net.NetworkCredential]::new('', $config.Bot).Password
$env:SLACK_APP_TOKEN = [Net.NetworkCredential]::new('', $config.App).Password
try { node bridge.mjs } finally {
    Remove-Item Env:SLACK_BOT_TOKEN,Env:SLACK_APP_TOKEN -ErrorAction SilentlyContinue
}
