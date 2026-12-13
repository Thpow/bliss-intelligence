$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$file = Join-Path $PSScriptRoot '..\runtime\slack-profile.xml'
if (!(Test-Path $file)) {
    $profileData = [pscustomobject]@{
        Channel = (Read-Host 'Private channel ID (C...)').Trim()
        Operator = (Read-Host 'Your Slack member ID (U...)').Trim()
        Bot = Read-Host 'Bot token (xoxb-...)' -AsSecureString
        App = Read-Host 'Socket token (xapp-...)' -AsSecureString
    }
    if ($profileData.Channel -notmatch '^[CG][A-Z0-9]{7,}$' -or $profileData.Operator -notmatch '^U[A-Z0-9]{7,}$') { throw 'Invalid Slack IDs' }
    $profileData | Export-Clixml -Path $file -NoClobber
}
$config = Import-Clixml $file
Write-Host "Meridian will accept mentions from $($config.Operator) in $($config.Channel)."
Write-Host 'Only Slack-started missions post reports, which can contain private research and memory excerpts.'
if ((Read-Host 'Type CONNECT to start Slack and enable those replies') -cne 'CONNECT') { exit }
try {
    $env:SLACK_CHANNEL = $config.Channel
    $env:SLACK_OPERATOR = $config.Operator
    $env:SLACK_BOT_TOKEN = [Net.NetworkCredential]::new('', $config.Bot).Password
    $env:SLACK_APP_TOKEN = [Net.NetworkCredential]::new('', $config.App).Password
    node bridge.mjs
} finally {
    Remove-Item Env:SLACK_BOT_TOKEN,Env:SLACK_APP_TOKEN -ErrorAction SilentlyContinue
}
