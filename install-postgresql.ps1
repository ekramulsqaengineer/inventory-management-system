# PostgreSQL Express installation script
Write-Host "Starting PostgreSQL Express installation..."

# Download PostgreSQL Express
$url = "https://get.enterprisedb.com/postgresql/postgresql-15-1-windows-x64.exe"
$output = "C:\postgresql-installer.exe"

Write-Host "Downloading PostgreSQL Express..."
try {
    Invoke-WebRequest -Uri $url -OutFile $output -UseBasicParsing
    Write-Host "Download complete."
}
catch {
    Write-Host "Failed to download from primary URL, trying alternative..."
    # Try alternative URL
    $url2 = "https://ftp.postgresql.org/pub/repos/windows/pgadmin/pgadmin4/v7.8/windows/pgadmin4-7.8-Setup.exe"
    Invoke-WebRequest -Uri $url2 -OutFile $output -UseBasicParsing
    Write-Host "Alternative download complete."
}

Write-Host "Installer saved to $output"
Write-Host "Please run the installer manually and follow the prompts."
Write-Host "Default port: 5432, Default password: postgres"