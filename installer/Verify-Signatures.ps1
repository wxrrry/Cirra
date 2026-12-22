[CmdletBinding()]
param([switch]$IncludeInstaller, [string]$ExpectedSubject = $env:CIRRA_PUBLISHER)
$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($ExpectedSubject)) {throw 'Set CIRRA_PUBLISHER to the exact certificate Subject.'}
$files = @('release/Cirra/Cirra.exe', 'release/Cirra/resources/cirra-core.exe')
if ($IncludeInstaller) { $files += 'artifacts/Cirra-Setup-x64.exe' }
foreach ($file in $files) {
    $signature = Get-AuthenticodeSignature -LiteralPath (Join-Path $PSScriptRoot "../$file")
    if ($signature.Status -ne 'Valid' -or
        $signature.SignerCertificate.Subject -cne $ExpectedSubject -or
        $null -eq $signature.TimeStamperCertificate) {
        throw "Untrusted, mismatched or untimestamped signature on $file ($($signature.Status))"
    }
    Write-Output "Verified $file"
}
