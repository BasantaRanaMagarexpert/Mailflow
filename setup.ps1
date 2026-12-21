<#
  MailFlow guided setup for Windows PowerShell.

  Run from the mailflow folder:
      powershell -ExecutionPolicy Bypass -File .\setup.ps1

  It creates the PostgreSQL user and database, writes backend\.env, installs the
  packages, creates the tables, creates your administrator account and checks the result.
  You can run it again safely.
#>
$ErrorActionPreference = 'Stop'

function Read-Plain([string]$prompt) {
  $secure = Read-Host $prompt -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
function Step([string]$text) { Write-Host "`n== $text" -ForegroundColor Cyan }
function Run([string]$what, [scriptblock]$block) {
  & $block
  if ($LASTEXITCODE -ne 0) { throw "$what failed (exit code $LASTEXITCODE). Read the message above." }
}

try {
  $root = $PSScriptRoot
  Step 'Checking Node.js'
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js is not installed. Get the LTS version from https://nodejs.org and run this again.' }
  $major = [int]((node -v).TrimStart('v').Split('.')[0])
  if ($major -lt 20) { throw "Node.js 20 or newer is required (you have $(node -v))." }
  Write-Host "Node $(node -v)"

  Step 'Finding PostgreSQL'
  $psql = (Get-Command psql -ErrorAction SilentlyContinue).Source
  if (-not $psql) {
    $psql = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\psql.exe' -ErrorAction SilentlyContinue |
      Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName
  }
  if (-not $psql) { throw 'PostgreSQL was not found. Install it from https://www.postgresql.org/download/windows/ and run this again.' }
  Write-Host $psql

  Step 'Your answers (passwords are not shown)'
  $superPassword = Read-Plain "Password of the PostgreSQL 'postgres' user (set when you installed PostgreSQL)"
  $dbPassword    = Read-Plain "Choose a password for the new 'mailflow' database user"
  $domain = Read-Host 'Mail domain [mailflow.com]'
  if ([string]::IsNullOrWhiteSpace($domain)) { $domain = 'mailflow.com' }
  $adminEmail = Read-Host "Administrator email [admin@$domain]"
  if ([string]::IsNullOrWhiteSpace($adminEmail)) { $adminEmail = "admin@$domain" }
  $adminPassword = Read-Plain 'Administrator password (10+ characters with upper, lower, a number and a symbol)'
  if (-not $adminEmail.ToLower().EndsWith("@$($domain.ToLower())")) { throw "The administrator email must end with @$domain." }

  Step 'Creating the database user and database'
  $env:PGPASSWORD = $superPassword
  $safe = $dbPassword.Replace("'", "''")
  $roleSql = @'
DO $body$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'mailflow') THEN
    CREATE ROLE mailflow LOGIN CREATEDB PASSWORD 'PLACEHOLDER';
  ELSE
    ALTER ROLE mailflow WITH LOGIN CREATEDB PASSWORD 'PLACEHOLDER';
  END IF;
END
$body$;
'@
  $roleSql = $roleSql.Replace('PLACEHOLDER', $safe)
  Run 'Creating the database user' { & $psql -h localhost -U postgres -v ON_ERROR_STOP=1 -q -c $roleSql }
  $exists = & $psql -h localhost -U postgres -tAc "SELECT 1 FROM pg_database WHERE datname='mailflow'"
  if ("$exists".Trim() -ne '1') { Run 'Creating the database' { & $psql -h localhost -U postgres -v ON_ERROR_STOP=1 -q -c 'CREATE DATABASE mailflow OWNER mailflow' } }
  Remove-Item Env:PGPASSWORD

  Step 'Writing backend\.env'
  $bytes = New-Object byte[] 48
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $secret = [Convert]::ToBase64String($bytes).Replace('+', '-').Replace('/', '_').TrimEnd('=')
  $encoded = [Uri]::EscapeDataString($dbPassword)
  $envPath = Join-Path $root 'backend\.env'
  if (Test-Path $envPath) { Copy-Item $envPath "$envPath.backup" -Force; Write-Host 'Existing .env saved as .env.backup' }
  $lines = @(
    'NODE_ENV=development',
    'PORT=4000',
    'FRONTEND_ORIGIN=http://localhost:5173',
    "DATABASE_URL=`"postgresql://mailflow:$encoded@localhost:5432/mailflow?schema=public`"",
    "SESSION_SECRET=$secret",
    'MAIL_MODE=local',
    "MAIL_DOMAIN=$domain",
    'STORAGE_DIR=./storage',
    "SEED_ADMIN_EMAIL=$adminEmail",
    "SEED_ADMIN_PASSWORD=$adminPassword"
  )
  [IO.File]::WriteAllLines($envPath, $lines, (New-Object Text.UTF8Encoding($false)))

  Step 'Installing backend packages'
  Push-Location (Join-Path $root 'backend')
  Run 'npm install' { npm.cmd install }
  Step 'Creating the tables'
  Run 'prisma generate' { npx.cmd prisma generate }
  Run 'prisma migrate' { npx.cmd prisma migrate dev --name setup }
  Step 'Creating roles and the administrator'
  Run 'seed' { npm.cmd run db:seed }
  Step 'Checking everything'
  Run 'doctor' { npm.cmd run doctor }
  Pop-Location

  Step 'Installing frontend packages'
  Push-Location (Join-Path $root 'frontend')
  Run 'npm install' { npm.cmd install }
  Pop-Location

  Write-Host "`nSetup finished." -ForegroundColor Green
  Write-Host 'Open two PowerShell windows:'
  Write-Host '  1)  cd backend;  npm run dev'
  Write-Host '  2)  cd frontend; npm run dev'
  Write-Host "Then open http://localhost:5173 and sign in as $adminEmail"
}
catch {
  Write-Host "`nSetup stopped: $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
