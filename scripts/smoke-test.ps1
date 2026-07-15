[CmdletBinding()]
param(
    [string]$BaseUrl = "http://localhost:8080",
    [int]$UserId = 1,
    [string]$UserEmail = "demo@shopease.local"
)

$ErrorActionPreference = "Stop"
$results = New-Object System.Collections.Generic.List[object]
$createdProduct = $null
$createdOrder = $null

function Invoke-ShopEaseJson {
    param(
        [string]$Method = "GET",
        [Parameter(Mandatory = $true)]
        [string]$Path,
        [object]$Body = $null,
        [hashtable]$Headers = @{}
    )

    $request = @{
        Uri = "$BaseUrl$Path"
        Method = $Method
        Headers = $Headers
        TimeoutSec = 25
    }

    if ($null -ne $Body) {
        $request.ContentType = "application/json"
        $request.Body = $Body | ConvertTo-Json -Depth 10
    }

    Invoke-RestMethod @request
}

function Add-Check {
    param(
        [string]$Name,
        [scriptblock]$Check
    )

    try {
        $detail = & $Check
        $results.Add([pscustomobject]@{
            Name = $Name
            Status = "PASS"
            Detail = $detail
        })
        Write-Host "[PASS] $Name - $detail" -ForegroundColor Green
    }
    catch {
        $message = $_.Exception.Message
        $results.Add([pscustomobject]@{
            Name = $Name
            Status = "FAIL"
            Detail = $message
        })
        Write-Host "[FAIL] $Name - $message" -ForegroundColor Red
    }
}

Write-Host "Running ShopEase smoke tests against $BaseUrl" -ForegroundColor Cyan

Add-Check "Gateway health" {
    $health = Invoke-ShopEaseJson -Path "/actuator/health"
    "status=$($health.status)"
}

Add-Check "User profile" {
    $profile = Invoke-ShopEaseJson -Path "/users/api/profile" -Headers @{"X-User-Id" = "$UserId"}
    $script:UserEmail = $profile.email
    "user=$($profile.id), email=$($profile.email)"
}

Add-Check "User list" {
    $users = Invoke-ShopEaseJson -Path "/users/api/users"
    "$($users.Count) user(s)"
}

Add-Check "Product list" {
    $products = Invoke-ShopEaseJson -Path "/products/api/products"
    "$($products.Count) product(s)"
}

Add-Check "Create product" {
    $stamp = Get-Date -Format "yyyyMMddHHmmss"
    $script:createdProduct = Invoke-ShopEaseJson -Method "POST" -Path "/products/api/products" -Body @{
        name = "Smoke Test Item $stamp"
        price = 19.99
        stock = 5
    }
    "product=$($script:createdProduct.id)"
}

Add-Check "Place confirmed order" {
    if ($null -eq $script:createdProduct) {
        throw "No created product available for order test"
    }

    $script:createdOrder = Invoke-ShopEaseJson -Method "POST" -Path "/orders/api/orders" -Body @{
        userId = $UserId
        userEmail = if ($script:UserEmail) { $script:UserEmail } else { $UserEmail }
        productId = $script:createdProduct.id
        quantity = 1
        paymentMethod = "card"
    }
    "order=$($script:createdOrder.id), status=$($script:createdOrder.status)"
}

Add-Check "Payment status" {
    if ($null -eq $script:createdOrder) {
        throw "No created order available for payment status test"
    }

    $payment = Invoke-ShopEaseJson -Path "/payments/api/payments/$($script:createdOrder.id)"
    "payment=$($payment.paymentId), status=$($payment.status)"
}

Add-Check "Order history" {
    $orders = Invoke-ShopEaseJson -Path "/orders/api/orders?userId=$UserId"
    "$($orders.Count) order(s)"
}

Add-Check "Notification status" {
    $status = Invoke-ShopEaseJson -Path "/notifications/api/notifications/status"
    "service=$($status.service), mailEnabled=$($status.mailEnabled)"
}

$failed = @($results | Where-Object { $_.Status -eq "FAIL" })

Write-Host ""
Write-Host "Smoke test summary" -ForegroundColor Cyan
$results | Format-Table -AutoSize

if ($failed.Count -gt 0) {
    Write-Host "$($failed.Count) smoke test(s) failed." -ForegroundColor Red
    exit 1
}

Write-Host "All smoke tests passed." -ForegroundColor Green
exit 0
