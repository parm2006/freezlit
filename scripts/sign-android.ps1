param(
    [Parameter(Mandatory=$true)][string]$Apk,
    [Parameter(Mandatory=$true)][string]$ApkSigner,
    [Parameter(Mandatory=$true)][string]$Keytool,
    [string]$Output = 'dist/mobile/Freezlit-Android.apk'
)
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path $PSScriptRoot -Parent
$privateFolder = Join-Path $repoRoot '.private'
$keyPath = Join-Path $privateFolder 'freezlit-android-release.p12'
$passwordPath = Join-Path $privateFolder 'android-signing-password.dpapi'
[IO.Directory]::CreateDirectory($privateFolder) | Out-Null
if (Test-Path -LiteralPath $keyPath) {
    if (-not (Test-Path -LiteralPath $passwordPath)) { throw 'The signing key already exists without its protected password. Refusing to replace it.' }
    $securePassword = Get-Content -LiteralPath $passwordPath -Raw | ConvertTo-SecureString
    $signingPassword = [Net.NetworkCredential]::new('', $securePassword).Password
} else {
    if (Test-Path -LiteralPath $passwordPath) { throw 'A protected password exists without its key. Restore the matching key before signing.' }
    $signingPassword = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
    $securePassword = ConvertTo-SecureString $signingPassword -AsPlainText -Force
    $securePassword | ConvertFrom-SecureString | Set-Content -LiteralPath $passwordPath -NoNewline
    $env:FREEZLIT_SIGNING_PASSWORD = $signingPassword
    & $Keytool -genkeypair -keystore $keyPath -storetype PKCS12 -alias freezlit -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Freezlit' -storepass:env FREEZLIT_SIGNING_PASSWORD -keypass:env FREEZLIT_SIGNING_PASSWORD
    if ($LASTEXITCODE -ne 0) { throw 'Android signing key creation failed.' }
}
try {
    $env:FREEZLIT_SIGNING_PASSWORD = $signingPassword
    $outputPath = [IO.Path]::GetFullPath((Join-Path $repoRoot $Output))
    [IO.Directory]::CreateDirectory((Split-Path $outputPath -Parent)) | Out-Null
    & java -jar $ApkSigner sign --ks $keyPath --ks-key-alias freezlit --ks-pass env:FREEZLIT_SIGNING_PASSWORD --key-pass env:FREEZLIT_SIGNING_PASSWORD --out $outputPath $Apk
    if ($LASTEXITCODE -ne 0) { throw 'APK signing failed.' }
    & java -jar $ApkSigner verify --verbose --print-certs $outputPath
    if ($LASTEXITCODE -ne 0) { throw 'The signed APK did not verify.' }
    $hash = (Get-FileHash -LiteralPath $outputPath -Algorithm SHA256).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText((Join-Path (Split-Path $outputPath -Parent) 'SHA256SUMS-Android.txt'), "$hash  $([IO.Path]::GetFileName($outputPath))`n")
    Write-Output "Verified signed APK: $outputPath"
} finally {
    [Environment]::SetEnvironmentVariable('FREEZLIT_SIGNING_PASSWORD',$null)
    $signingPassword = $null
}
