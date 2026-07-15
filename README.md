# ShopEase Microservices Platform

ShopEase is a Spring Boot microservices backend for a simple e-commerce flow. It splits the platform into small services, adds service discovery, centralized configuration, gateway routing, synchronous service-to-service calls, asynchronous notifications, database persistence, and Docker Compose orchestration.

## What is included

| Service | Port | Responsibility |
| --- | ---: | --- |
| Service Registry | 8761 | Eureka discovery server |
| Config Server | 8888 | Centralized service configuration |
| API Gateway | 8080 | Public routing layer |
| User Service | 8081 | Demo user profile and users |
| Product Service | 8082 | Products, stock reservation, stock release |
| Order Service | 8083 | Order workflow and Kafka order events |
| Payment Service | 8084 | Payment confirmation or decline |
| Notification Service | 8085 | Consumes order events and sends/simulates email |

## Architecture flow

```mermaid
flowchart TD
    Client[Client] --> Gateway[API Gateway]
    Gateway --> Order[Order Service]
    Order --> Product[Product Service]
    Order --> Payment[Payment Service]
    Order --> Kafka[(Kafka)]
    Kafka --> Notification[Notification Service]
    Notification --> Email[Email / MailHog]

    Registry[Eureka Registry] -. discovery .- Gateway
    Registry -. discovery .- Order
    Registry -. discovery .- Product
    Registry -. discovery .- Payment
    Registry -. discovery .- Notification

    Config[Config Server] -. config .- Gateway
    Config -. config .- Order
    Config -. config .- Product
    Config -. config .- Payment
    Config -. config .- Notification
```

## Tech stack

- Java 21
- Spring Boot 3.5.15
- Spring Cloud 2025.0.3
- Eureka Server and Eureka Client
- Spring Cloud Gateway
- Spring Cloud Config Server
- OpenFeign
- Resilience4j circuit breakers
- Spring Data JPA
- MySQL
- Kafka
- Spring Mail
- Docker Compose

## Run with Docker Compose

Requirements:

- Docker Desktop with Compose

Start everything:

```bash
copy .env.example .env
docker compose up --build
```

Useful URLs:

- Interactive frontend: <http://localhost:8080>
- Eureka dashboard: <http://localhost:8761>
- API Gateway health: <http://localhost:8080/actuator/health>
- Config sample: <http://localhost:8888/api-gateway/default>
- MailHog inbox: <http://localhost:8025>

Stop everything:

```bash
docker compose down
```

Remove database data too:

```bash
docker compose down -v
```

## Example API flow

All public calls go through the API Gateway.

The browser UI is available at <http://localhost:8080>. It lets you:

- browse/search/filter products
- add products to a cart
- checkout one or more cart lines
- load, create, and switch shoppers
- add products
- place confirmed or declined test orders
- view order history for a user
- check payment status for an order
- check gateway and service health
- run an endpoint smoke test from the Testing panel
- inspect live API calls in the API console

The UI is served by the API Gateway from `api-gateway/src/main/resources/static`, so it uses the same origin as the API routes and does not need separate CORS setup.

## Endpoint smoke testing

After the stack is running, you can test the main gateway endpoints from either the browser UI or PowerShell.

From the UI:

1. Open <http://localhost:8080>
2. Click **Run endpoint tests** or **Run smoke test**

From PowerShell:

```powershell
.\scripts\smoke-test.ps1
```

The smoke test checks:

- API Gateway health
- User profile lookup
- User listing
- Product listing
- Product creation
- Confirmed order placement
- Payment status lookup
- Order history lookup
- Notification service status

List products:

```bash
curl.exe http://localhost:8080/products/api/products
```

Create an order:

```bash
curl.exe -X POST http://localhost:8080/orders/api/orders -H "Content-Type: application/json" -d "{\"userId\":1,\"userEmail\":\"demo@shopease.local\",\"productId\":1,\"quantity\":1,\"paymentMethod\":\"card\"}"
```

Get orders for a user:

```bash
curl.exe "http://localhost:8080/orders/api/orders?userId=1"
```

Get the demo profile:

```bash
curl.exe http://localhost:8080/users/api/profile
```

Run a declined payment path by using a payment method containing `decline`:

```bash
curl.exe -X POST http://localhost:8080/orders/api/orders -H "Content-Type: application/json" -d "{\"userId\":1,\"userEmail\":\"demo@shopease.local\",\"productId\":1,\"quantity\":1,\"paymentMethod\":\"decline-card\"}"
```

## Main implementation notes

- The gateway exposes routes such as `/products/api/products`, `/orders/api/orders`, `/payments/api/pay`, `/payments/api/payments/{orderId}`, `/users/api/profile`, and `/users/api/users`.
- The gateway also serves the interactive frontend at `/` and exposes Notification Service status through `/notifications/api/notifications/status`.
- The order service uses OpenFeign to reserve product stock and call payment.
- If payment is not confirmed, the order service releases reserved stock.
- When an order is confirmed, the order service publishes an `order-events` Kafka message.
- The notification service consumes `order-events` and either logs a simulated email or sends email through SMTP when `MAIL_ENABLED=true`.
- Service-to-service calls use Eureka logical service names.
- Shared configuration lives in `config-server/src/main/resources/config`.

## Local development without Docker Compose

If you run services manually, start them in this order:

1. MySQL and Kafka
2. `service-registry`
3. `config-server`
4. `api-gateway`
5. `user-service`, `product-service`, `payment-service`, `order-service`, `notification-service`

Build all modules:

```bash
mvn clean verify -DskipTests
```

Run one module:

```bash
mvn spring-boot:run -pl service-registry
```
