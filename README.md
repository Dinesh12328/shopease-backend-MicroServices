# ShopEase Microservices Platform

ShopEase is an e-commerce backend built as a group of Spring Boot microservices. The system contains separate services for users, products, orders, payments, notifications, service discovery, centralized configuration, and API routing.

The application also includes a browser dashboard served by the API Gateway. From the dashboard, a user can browse products, add items to a cart, place orders, check payment status, view service health, and run endpoint verification.

## What the application does

ShopEase supports this flow:

1. A user opens the dashboard at `http://localhost:8080`.
2. The dashboard sends requests to the API Gateway.
3. The Gateway routes each request to the correct service.
4. The Order Service reserves stock from the Product Service.
5. The Order Service requests payment confirmation from the Payment Service.
6. A confirmed order publishes an event to Kafka.
7. The Notification Service consumes the event and logs or sends an email notification.

## Architecture

```mermaid
flowchart TD
    UI["Browser Dashboard<br/>localhost:8080"] --> Gateway["API Gateway<br/>8080"]

    Gateway --> User["User Service<br/>8081"]
    Gateway --> Product["Product Service<br/>8082"]
    Gateway --> Order["Order Service<br/>8083"]
    Gateway --> Payment["Payment Service<br/>8084"]
    Gateway --> Notification["Notification Service<br/>8085"]

    Order -->|"Reserve / release stock"| Product
    Order -->|"Confirm payment"| Payment
    Order -->|"Publish order event"| Kafka["Kafka"]
    Kafka -->|"Consume order event"| Notification

    Registry["Eureka Server<br/>8761"] -. "service discovery" .- Gateway
    Registry -. "service discovery" .- User
    Registry -. "service discovery" .- Product
    Registry -. "service discovery" .- Order
    Registry -. "service discovery" .- Payment
    Registry -. "service discovery" .- Notification

    Config["Config Server<br/>8888"] -. "central config" .- Gateway
    Config -. "central config" .- User
    Config -. "central config" .- Product
    Config -. "central config" .- Order
    Config -. "central config" .- Payment
    Config -. "central config" .- Notification
```

## Services

| Service | Port | Responsibility |
| --- | ---: | --- |
| `service-registry` | 8761 | Eureka server for service discovery |
| `config-server` | 8888 | Central configuration source |
| `api-gateway` | 8080 | Public entry point, route forwarding, and dashboard hosting |
| `user-service` | 8081 | User profile and user creation |
| `product-service` | 8082 | Product catalog and stock handling |
| `order-service` | 8083 | Order placement workflow |
| `payment-service` | 8084 | Payment confirmation and payment status |
| `notification-service` | 8085 | Kafka event consumer and email/log notification |

## Technologies used

- Java 21
- Spring Boot 3.5.15
- Spring Cloud 2025.0.3
- Spring Cloud Gateway
- Spring Cloud Config Server
- Eureka Server and Eureka Client
- OpenFeign
- Resilience4j
- Spring Data JPA
- MySQL
- Kafka
- Spring Mail
- Docker Compose
- HTML, CSS, and JavaScript

## Folder structure

```text
.
|-- api-gateway/
|   |-- src/main/resources/static/        # Dashboard HTML, CSS, and JavaScript
|   `-- src/main/resources/application.yml
|-- config-server/
|   `-- src/main/resources/config/        # Shared service configuration
|-- service-registry/
|-- user-service/
|-- product-service/
|-- order-service/
|-- payment-service/
|-- notification-service/
|-- docker/mysql/init.sql                 # MySQL setup script
|-- scripts/smoke-test.ps1                # Endpoint verification script
|-- compose.yml
|-- Dockerfile
`-- pom.xml
```

## Run locally with Docker Compose

This is the recommended way to run the complete project because it starts MySQL, Kafka, MailHog, and all Spring Boot services together.

### 1. Start Docker

Open Docker Desktop and wait until Docker is running.

Check Docker from PowerShell:

```powershell
docker --version
docker compose version
```

### 2. Clone the repository

```powershell
git clone https://github.com/Dinesh12328/shopease-backend-MicroServices.git
cd shopease-backend-MicroServices
```

If you already have the project locally, open the existing project folder instead.

### 3. Create the environment file

```powershell
Copy-Item .env.example .env
```

Default local values are already enough for development:

```text
MYSQL_ROOT_PASSWORD=root
MYSQL_PASSWORD=shopease
MAIL_ENABLED=false
MAIL_HOST=mailhog
MAIL_PORT=1025
MAIL_FROM=no-reply@shopease.local
```

### 4. Start all containers

```powershell
docker compose up --build
```

Keep this terminal open. The first startup can take a few minutes because Docker builds the service images.

### 5. Wait for services to register

After the containers start, wait around 30-60 seconds for all services to register with Eureka.

Open Eureka:

```text
http://localhost:8761
```

You should see services such as:

- `API-GATEWAY`
- `USER-SERVICE`
- `PRODUCT-SERVICE`
- `ORDER-SERVICE`
- `PAYMENT-SERVICE`
- `NOTIFICATION-SERVICE`

### 6. Open the dashboard

```text
http://localhost:8080
```

Use the dashboard to:

- create or select a user
- add products
- add products to cart
- checkout
- view orders
- check payment status
- verify service endpoints

### 7. Run endpoint verification

From another PowerShell terminal:

```powershell
.\scripts\smoke-test.ps1
```

This checks the main Gateway endpoints and creates one verification product and one verification order.

### 8. Useful local URLs

| URL | Purpose |
| --- | --- |
| <http://localhost:8080> | ShopEase dashboard |
| <http://localhost:8080/actuator/health> | API Gateway health |
| <http://localhost:8761> | Eureka dashboard |
| <http://localhost:8888/api-gateway/default> | Config Server output |
| <http://localhost:8025> | MailHog inbox |

### 9. Stop the project

Stop containers:

```powershell
docker compose down
```

Stop containers and remove database data:

```powershell
docker compose down -v
```

Use `docker compose down -v` when you want a clean database on the next run.

## Dashboard features

The dashboard is served from:

```text
api-gateway/src/main/resources/static
```

It includes:

- product search and stock filtering
- cart quantity controls
- checkout through the Order Service
- user creation and user switching
- product creation
- order history
- payment status lookup
- service health view
- endpoint verification panel
- live API activity console

## Order flow

```mermaid
sequenceDiagram
    participant UI as Dashboard
    participant GW as API Gateway
    participant OS as Order Service
    participant PS as Product Service
    participant Pay as Payment Service
    participant K as Kafka
    participant NS as Notification Service

    UI->>GW: POST /orders/api/orders
    GW->>OS: Forward order request
    OS->>PS: Reserve stock
    PS-->>OS: Stock response
    OS->>Pay: Confirm payment
    Pay-->>OS: Payment status

    alt Payment confirmed
        OS->>K: Publish order event
        K->>NS: Deliver event
        NS-->>NS: Log or send notification
        OS-->>GW: Order confirmed
        GW-->>UI: Success response
    else Payment declined
        OS->>PS: Release stock
        OS-->>GW: Payment required
        GW-->>UI: Error response
    end
```

Payment behavior:

- `card` and `upi` confirm payment.
- `decline-card` returns a declined payment.

## API routes

All public requests go through:

```text
http://localhost:8080
```

Gateway routing example:

```text
/products/api/products -> product-service /api/products
```

### User APIs

| Method | Gateway URL | Description |
| --- | --- | --- |
| `GET` | `/users/api/profile` | Get selected user profile |
| `GET` | `/users/api/users` | List users |
| `POST` | `/users/api/users` | Create user |

Create user:

```json
{
  "name": "Dinesh",
  "email": "dinesh@example.com"
}
```

### Product APIs

| Method | Gateway URL | Description |
| --- | --- | --- |
| `GET` | `/products/api/products` | List products |
| `GET` | `/products/api/products/{id}` | Get product by ID |
| `POST` | `/products/api/products` | Create product |
| `POST` | `/products/api/products/{id}/reserve` | Reserve product stock |
| `POST` | `/products/api/products/{id}/release` | Release product stock |

Create product:

```json
{
  "name": "Wireless Mouse",
  "price": 29.99,
  "stock": 10
}
```

### Order APIs

| Method | Gateway URL | Description |
| --- | --- | --- |
| `POST` | `/orders/api/orders` | Place order |
| `GET` | `/orders/api/orders/{id}` | Get order by ID |
| `GET` | `/orders/api/orders?userId=1` | List orders for a user |

Place order:

```json
{
  "userId": 1,
  "userEmail": "customer@shopease.local",
  "productId": 1,
  "quantity": 1,
  "paymentMethod": "card"
}
```

### Payment APIs

| Method | Gateway URL | Description |
| --- | --- | --- |
| `POST` | `/payments/api/pay` | Create or return payment result |
| `GET` | `/payments/api/payments/{orderId}` | Get payment status by order ID |

Payment request:

```json
{
  "orderId": 1,
  "amount": 99.99,
  "method": "card"
}
```

### Notification APIs

| Method | Gateway URL | Description |
| --- | --- | --- |
| `GET` | `/notifications/api/notifications/status` | Check notification service status |

## Curl examples

List products:

```powershell
curl.exe http://localhost:8080/products/api/products
```

Create product:

```powershell
curl.exe -X POST http://localhost:8080/products/api/products -H "Content-Type: application/json" -d "{\"name\":\"Keyboard\",\"price\":49.99,\"stock\":15}"
```

Get user profile:

```powershell
curl.exe http://localhost:8080/users/api/profile
```

Create order:

```powershell
curl.exe -X POST http://localhost:8080/orders/api/orders -H "Content-Type: application/json" -d "{\"userId\":1,\"userEmail\":\"customer@shopease.local\",\"productId\":1,\"quantity\":1,\"paymentMethod\":\"card\"}"
```

Create declined payment order:

```powershell
curl.exe -X POST http://localhost:8080/orders/api/orders -H "Content-Type: application/json" -d "{\"userId\":1,\"userEmail\":\"customer@shopease.local\",\"productId\":1,\"quantity\":1,\"paymentMethod\":\"decline-card\"}"
```

List orders:

```powershell
curl.exe "http://localhost:8080/orders/api/orders?userId=1"
```

## Endpoint verification

After the Docker Compose stack is running, verify the endpoints from the dashboard or PowerShell.

Dashboard:

1. Open <http://localhost:8080>
2. Click `Verify endpoints`
3. Check the verification panel and API console

PowerShell:

```powershell
.\scripts\smoke-test.ps1
```

The script checks:

- API Gateway health
- user profile lookup
- user listing
- product listing
- product creation
- confirmed order placement
- payment status lookup
- order history lookup
- notification service status

The script creates one verification product and one verification order.

## Configuration

Central configuration is stored in:

```text
config-server/src/main/resources/config
```

| File | Purpose |
| --- | --- |
| `application.yml` | Shared Eureka, Kafka, OpenFeign, Actuator, and Resilience4j settings |
| `api-gateway.yml` | Gateway routes |
| `user-service.yml` | User service settings |
| `product-service.yml` | Product service settings |
| `order-service.yml` | Order service settings |
| `payment-service.yml` | Payment service settings |
| `notification-service.yml` | Notification service settings |

Environment values are listed in `.env.example`.

| Variable | Default | Description |
| --- | --- | --- |
| `MYSQL_ROOT_PASSWORD` | `root` | Local MySQL root password |
| `MYSQL_PASSWORD` | `shopease` | Password for the `shopease` database user |
| `MAIL_ENABLED` | `false` | Enables SMTP email sending |
| `MAIL_HOST` | `mailhog` | SMTP host |
| `MAIL_PORT` | `1025` | SMTP port |
| `MAIL_FROM` | `no-reply@shopease.local` | Sender email address |

## Notifications

When an order is confirmed:

1. Order Service publishes an `order-events` message to Kafka.
2. Notification Service consumes the message.
3. Notification Service logs the message or sends it through SMTP.

Default behavior:

```text
MAIL_ENABLED=false
```

To send messages to MailHog:

```text
MAIL_ENABLED=true
MAIL_HOST=mailhog
MAIL_PORT=1025
```

Then open:

```text
http://localhost:8025
```

## Deploy with Docker Compose

The simplest deployment option is a Linux server or cloud VM running Docker Compose. This can be an AWS EC2 instance, Azure VM, DigitalOcean droplet, or any VPS.

Recommended minimum server size:

- 2 vCPU
- 4 GB RAM minimum
- 8 GB RAM recommended for smoother Kafka and MySQL startup
- 20 GB disk or more

### 1. Prepare the server

Install these on the server:

- Git
- Docker Engine
- Docker Compose plugin

After installation, verify:

```bash
git --version
docker --version
docker compose version
```

### 2. Clone the project on the server

```bash
git clone https://github.com/Dinesh12328/shopease-backend-MicroServices.git
cd shopease-backend-MicroServices
```

### 3. Create the environment file

```bash
cp .env.example .env
```

Edit `.env` before starting the application:

```text
MYSQL_ROOT_PASSWORD=change-this-root-password
MYSQL_PASSWORD=change-this-app-password
MAIL_ENABLED=false
MAIL_HOST=mailhog
MAIL_PORT=1025
MAIL_FROM=no-reply@shopease.local
```

For a public server, do not keep the default passwords.

### 4. Review exposed ports

The current Compose file exposes several ports for development:

| Port | Service |
| ---: | --- |
| 8080 | API Gateway and dashboard |
| 8761 | Eureka dashboard |
| 8888 | Config Server |
| 3306 | MySQL |
| 29092 | Kafka host listener |
| 8025 | MailHog |

For a public deployment, expose only what is required.

Recommended public access:

- expose `8080` for the dashboard/API, or
- put Nginx/Caddy in front and expose only `80` and `443`

Keep these private when possible:

- MySQL `3306`
- Kafka `29092`
- Eureka `8761`
- Config Server `8888`

### 5. Start the stack in detached mode

```bash
docker compose up -d --build
```

Check running containers:

```bash
docker compose ps
```

View logs:

```bash
docker compose logs -f
```

View one service log:

```bash
docker compose logs -f api-gateway
```

### 6. Check the deployment

Open the Gateway health endpoint:

```text
http://SERVER_IP:8080/actuator/health
```

Open the dashboard:

```text
http://SERVER_IP:8080
```

Open Eureka if the port is available:

```text
http://SERVER_IP:8761
```

All services should appear as registered applications.

### 7. Run endpoint verification against the server

From your local machine:

```powershell
.\scripts\smoke-test.ps1 -BaseUrl "http://SERVER_IP:8080"
```

From the server, if PowerShell 7 is installed:

```bash
pwsh ./scripts/smoke-test.ps1 -BaseUrl "http://localhost:8080"
```

If PowerShell is not installed on the Linux server, use the browser dashboard verification panel instead.

### 8. Deploy updates

When new code is pushed to GitHub, update the server:

```bash
git pull
docker compose up -d --build
```

Check logs again:

```bash
docker compose logs -f api-gateway
```

### 9. Stop the deployment

Stop containers:

```bash
docker compose down
```

Stop containers and remove stored database data:

```bash
docker compose down -v
```

Use `docker compose down -v` carefully because it removes MySQL data stored in the Docker volume.

### 10. Optional domain setup

If you have a domain, point it to the server IP and use a reverse proxy.

Example Nginx direction:

```text
domain.com -> Nginx -> http://localhost:8080
```

With a reverse proxy, only ports `80` and `443` need to be public. The Gateway can stay behind the proxy.

### Deployment notes

- This Compose setup is good for local development, demos, and small server deployments.
- For production, use managed MySQL and managed Kafka if possible.
- Add authentication before exposing internal dashboards publicly.
- Do not expose Eureka, Config Server, MySQL, or Kafka directly to the internet.
- Use strong passwords in `.env`.
- Use HTTPS when exposing the dashboard publicly.

## Build locally

Build all modules:

```powershell
mvn clean verify -DskipTests
```

Run one module:

```powershell
mvn spring-boot:run -pl service-registry
```

Manual startup order:

1. MySQL and Kafka
2. `service-registry`
3. `config-server`
4. `api-gateway`
5. `user-service`
6. `product-service`
7. `payment-service`
8. `order-service`
9. `notification-service`

Docker Compose is the recommended way to run the complete system locally.

## Troubleshooting

| Problem | Common reason | Fix |
| --- | --- | --- |
| `localhost:8080` does not open | API Gateway is not running | Start the stack with `docker compose up --build` |
| Dashboard opens but data does not load | Services are still starting | Wait 30-60 seconds and refresh |
| Products or orders fail | A backend service is down | Check Eureka at <http://localhost:8761> |
| Endpoint verification cannot connect | Nothing is running on port `8080` | Start Docker Compose first |
| Order fails with stock error | Product has no stock | Add a new product or choose another product |
| Payment is declined | Payment method is `decline-card` | Use `card` or `upi` |
| MailHog inbox is empty | Mail sending is disabled | Set `MAIL_ENABLED=true` and restart |
| Old data remains | Docker volume still exists | Run `docker compose down -v` |
| Docker command not found | Docker Desktop is missing or not running | Install/start Docker Desktop |

## Verification commands

These commands are useful before committing changes:

```powershell
node --check api-gateway/src/main/resources/static/app.js
mvn -B clean verify -DskipTests
```

Endpoint verification requires the Docker Compose stack to be running.
