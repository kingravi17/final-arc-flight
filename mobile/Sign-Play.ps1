# Windows PowerShell 5.1 or later. Signing is local and never uploads to Play.
[CmdletBinding()]
param(
  [ValidateSet('Initialize','Sign','Backup','Verify')][string]$Action='Sign',
  [string]$BackupPath,
  [string]$ToolsDir,
  [string]$OutputPath
)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
if (-not $OutputPath) { $OutputPath=Join-Path $PSScriptRoot 'dist\FinalArc-Play.aab' }
if (-not $env:LOCALAPPDATA -or $env:OS -ne 'Windows_NT') {throw 'Use Windows with the original Windows user profile.'}
if (-not $ToolsDir) {
  $ToolsDir=Join-Path $PSScriptRoot '..\..\..\work\native25'
  if (-not (Test-Path -LiteralPath (Join-Path $ToolsDir 'bundle.jar'))) {
    $ToolsDir=Join-Path $HOME '.finalarc-build'
  }
}
$ToolsDir=(Resolve-Path -LiteralPath $ToolsDir).Path
$jdk=Join-Path $ToolsDir 'jdk-21.0.13.1+2\bin'
$keytool=Join-Path $jdk 'keytool.exe'
$jarsigner=Join-Path $jdk 'jarsigner.exe'
$java=Join-Path $jdk 'java.exe'
$bundletool=Join-Path $ToolsDir 'bundle.jar'
foreach ($tool in @($keytool,$jarsigner,$java,$bundletool)) {
  if (-not (Test-Path -LiteralPath $tool -PathType Leaf)) {throw 'Run python mobile/build.py first, then use the same tools directory.'}
}
$root=Join-Path $env:LOCALAPPDATA 'FinalArc\Upload'
$key=Join-Path $root 'finalarc-upload.p12'
$protected=Join-Path $root 'unlock.dpapi'
$cert=Join-Path $root 'upload.cer'
$aliasName='finalarc-upload'
function Invoke-SigningTool([string]$Path,[string[]]$Options) {
  & $Path @Options
  if ($LASTEXITCODE -ne 0) { throw ('Tool failed with exit code '+$LASTEXITCODE+' '+[IO.Path]::GetFileName($Path)) }
}
function Get-SecretText([Security.SecureString]$Value) {
  $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($Value)
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
try {
  if ($Action -eq 'Initialize') {
    if (Test-Path -LiteralPath $root) { throw 'Signing folder exists. Reuse the original key with Sign. No files were replaced.' }
    $null=New-Item -ItemType Directory -Path $root -Force
    $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User
    $acl=New-Object Security.AccessControl.DirectorySecurity
    $acl.SetAccessRuleProtection($true,$false)
    $rights=New-Object Security.AccessControl.FileSystemAccessRule($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow')
    $acl.SetAccessRule($rights)
    Set-Acl -LiteralPath $root -AclObject $acl
    $random=New-Object byte[] 36
    $rng=[Security.Cryptography.RandomNumberGenerator]::Create()
    try {$rng.GetBytes($random)} finally {$rng.Dispose()}
    $secret=ConvertTo-SecureString ([Convert]::ToBase64String($random)) -AsPlainText -Force
    [Array]::Clear($random,0,$random.Length)
    $secret|ConvertFrom-SecureString|Set-Content -LiteralPath $protected -Encoding ASCII
    $secret.Dispose()
  }
  if (-not (Test-Path -LiteralPath $protected -PathType Leaf)) {throw 'Cannot find protected key information. Initialize only for a NEW unregistered app.'}
  $secret=ConvertTo-SecureString (Get-Content -LiteralPath $protected -Raw).Trim()
  $env:FA_LOCAL_UPLOAD_SECRET=Get-SecretText $secret
  $secret.Dispose()
  $store=@('-keystore',$key,'-storetype','PKCS12','-storepass:env','FA_LOCAL_UPLOAD_SECRET')
  if ($Action -eq 'Initialize') {
    Invoke-SigningTool $keytool (@('-genkeypair','-alias',$aliasName,'-keyalg','RSA','-keysize','3072','-sigalg','SHA256withRSA','-validity','10000','-dname','CN=Final Arc Upload')+$store)
    Invoke-SigningTool $keytool (@('-exportcert','-alias',$aliasName,'-file',$cert)+$store)
    Write-Output 'Created the new local upload key. Use the Backup action before relying on this Windows profile.'
    Get-FileHash -LiteralPath $cert -Algorithm SHA256
    return
  }
  foreach ($item in @($key,$cert)) { if (-not (Test-Path -LiteralPath $item)) { throw 'Original signing files missing. Restore the backed-up upload key.' } }
  if ($Action -eq 'Backup') {
    if (-not $BackupPath -or (Test-Path -LiteralPath $BackupPath) -or [IO.Path]::GetExtension($BackupPath) -ne '.p12') {throw 'Choose an unused .p12 file on your secure backup volume.'}
    $target=[IO.Path]::GetFullPath($BackupPath)
    $project=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))+'\'
    if ($target.StartsWith($project,[StringComparison]::OrdinalIgnoreCase)) {throw 'Choose a path outside the distribution folder.'}
    $pass=Read-Host 'New backup password, 16 characters minimum' -AsSecureString
    $confirm=Read-Host 'Re-enter backup password' -AsSecureString
    if ($pass.Length -lt 16 -or (Get-SecretText $pass) -cne (Get-SecretText $confirm)) {throw 'Backup passwords must match and be at least 16 characters.'}
    $env:FA_BACKUP_SECRET=Get-SecretText $pass
    $pass.Dispose()
    $confirm.Dispose()
    Invoke-SigningTool $keytool @('-importkeystore','-srckeystore',$key,'-srcstoretype','PKCS12','-srcstorepass:env','FA_LOCAL_UPLOAD_SECRET','-srcalias',$aliasName,'-destkeystore',$target,'-deststoretype','PKCS12','-deststorepass:env','FA_BACKUP_SECRET','-destkeypass:env','FA_BACKUP_SECRET','-noprompt')
    Invoke-SigningTool $keytool @('-list','-alias',$aliasName,'-storetype','PKCS12','-keystore',$target,'-storepass:env','FA_BACKUP_SECRET')
    return
  }
  $inputBundle=Join-Path $PSScriptRoot 'dist\FinalArc-unsigned.aab'
  if ([IO.Path]::GetFullPath($inputBundle) -eq [IO.Path]::GetFullPath($OutputPath)) {throw 'Output must be separate from the unsigned input.'}
  $manifest=Invoke-SigningTool $java @('-jar',$bundletool,'dump','manifest',('--bundle='+$inputBundle))
  $xmlText=$manifest -join ' '
  $expected=[xml](Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'android\AndroidManifest.xml'))
  if ($xmlText -notmatch 'package="games\.finalarc\.flight"' -or -not $xmlText.Contains('android:versionCode="'+$expected.manifest.versionCode+'"') -or $xmlText -notmatch 'android:debuggable="false"') {throw 'Release identity or build does not match.'}
  if ($Action -eq 'Sign') {
    $out=$OutputPath+'.'+[guid]::NewGuid().ToString('N')+'.aab'
    Invoke-SigningTool $jarsigner ($store+@('-digestalg','SHA-256','-sigalg','SHA256withRSA','-signedjar',$out,$inputBundle,$aliasName))
  } else { $out=$OutputPath }
  Invoke-SigningTool $jarsigner (@('-verify','-strict')+$store+@($out,$aliasName))
  Invoke-SigningTool $java @('-jar',$bundletool,'validate',('--bundle='+$out))|Out-Null
  if ($Action -eq 'Sign') {
    Move-Item -LiteralPath $out -Destination $OutputPath -Force
    Copy-Item -LiteralPath $cert -Destination (Join-Path $PSScriptRoot 'dist\Play-upload.cer') -Force
  }
  Write-Output 'Verified upload signature, expected certificate, app ID, version and Android bundle.'
  Get-FileHash -LiteralPath $OutputPath -Algorithm SHA256
} finally {
  Remove-Item Env:FA_LOCAL_UPLOAD_SECRET,Env:FA_BACKUP_SECRET -ErrorAction SilentlyContinue
}
