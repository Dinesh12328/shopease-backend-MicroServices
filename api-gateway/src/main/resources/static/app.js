const state = {
    products: [],
    users: [],
    orders: [],
    profile: null,
    cart: readCart(),
    serviceResults: [],
    endpointResults: [],
    logs: [],
};

const services = [
    {name: "Gateway", path: "/actuator/health", role: "Routes UI and APIs"},
    {name: "User", path: "/users/actuator/health", role: "Profiles"},
    {name: "Product", path: "/products/actuator/health", role: "Catalog + stock"},
    {name: "Order", path: "/orders/actuator/health", role: "Checkout workflow"},
    {name: "Payment", path: "/payments/actuator/health", role: "Payment status"},
    {name: "Notification", path: "/notifications/actuator/health", role: "Kafka email"},
];

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

document.addEventListener("DOMContentLoaded", () => {
    bindEvents();
    renderCart();
    renderServiceMap();
    loadDashboard();
});

function bindEvents() {
    $("#refreshButton").addEventListener("click", loadDashboard);
    $("#endpointTestButton").addEventListener("click", runEndpointVerification);
    $("#healthButton").addEventListener("click", checkServices);
    $("#loadProfileButton").addEventListener("click", loadProfile);
    $("#reloadUsersButton").addEventListener("click", loadUsers);
    $("#loadOrdersButton").addEventListener("click", loadOrders);
    $("#runSmokeTestButton").addEventListener("click", runEndpointVerification);
    $("#clearLogButton").addEventListener("click", clearApiLog);
    $("#checkoutButton").addEventListener("click", checkoutCart);
    $("#clearCartButton").addEventListener("click", clearCart);
    $("#productSearch").addEventListener("input", renderProducts);
    $("#stockFilter").addEventListener("change", renderProducts);
    $("#currentUserId").addEventListener("change", selectUserFromInput);
    $("#userForm").addEventListener("submit", createUser);
    $("#productForm").addEventListener("submit", createProduct);
}

async function loadDashboard() {
    setGlobalStatus("Refreshing dashboard...", "checking");
    toast("Refreshing ShopEase dashboard...");

    const results = await Promise.allSettled([
        loadProfile(),
        loadUsers(),
        loadProducts(),
        loadOrders(),
        checkServices(),
    ]);

    const failed = results.filter((result) => result.status === "rejected").length;
    updateMetrics();

    if (failed) {
        setGlobalStatus("Some services need attention", "down");
        toast(`${failed} dashboard section(s) could not load. Check the API console.`, "error");
        return;
    }

    setGlobalStatus("Connected", "up");
    toast("Dashboard refreshed successfully.", "success");
}

async function api(path, options = {}) {
    const method = options.method || "GET";
    const startedAt = performance.now();
    const headers = {
        Accept: "application/json",
        ...(options.body ? {"Content-Type": "application/json"} : {}),
        ...(options.headers || {}),
    };

    try {
        const response = await fetch(path, {...options, headers});
        const raw = await response.text();
        const payload = parsePayload(raw);
        const elapsed = Math.round(performance.now() - startedAt);

        if (!response.ok) {
            const message = payload?.message || payload?.error || payload?.detail || response.statusText;
            logApi({method, path, status: response.status, ok: false, elapsed, detail: message});
            throw new Error(`${response.status} ${message}`);
        }

        logApi({method, path, status: response.status, ok: true, elapsed});
        return payload;
    } catch (error) {
        const elapsed = Math.round(performance.now() - startedAt);
        if (!String(error.message).match(/^\d{3}\s/)) {
            logApi({method, path, status: "ERR", ok: false, elapsed, detail: error.message});
        }
        throw error;
    }
}

function parsePayload(raw) {
    if (!raw) {
        return null;
    }

    try {
        return JSON.parse(raw);
    } catch {
        return raw;
    }
}

async function selectUserFromInput() {
    const userId = Number($("#currentUserId").value || 1);
    $("#currentUserId").value = userId;
    await Promise.allSettled([loadProfile(), loadOrders()]);
}

async function loadProfile() {
    const userId = Number($("#currentUserId").value || 1);
    try {
        const profile = await api("/users/api/profile", {
            headers: {"X-User-Id": String(userId)},
        });
        state.profile = profile;
        $("#profileBadge").textContent = `User #${profile.id}`;
        $("#profileCard").innerHTML = `
            <strong>${escapeHtml(profile.name)}</strong>
            <span>${escapeHtml(profile.email)}</span>
        `;
        return profile;
    } catch (error) {
        state.profile = null;
        $("#profileBadge").textContent = `User #${userId}`;
        $("#profileCard").innerHTML = `
            <strong>Profile unavailable</strong>
            <span>${escapeHtml(error.message)}</span>
        `;
        throw error;
    }
}

async function loadUsers() {
    try {
        state.users = await api("/users/api/users");
        renderUsers();
        return state.users;
    } catch (error) {
        $("#usersList").innerHTML = `<span class="muted">Users unavailable: ${escapeHtml(error.message)}</span>`;
        throw error;
    }
}

function renderUsers() {
    if (!state.users.length) {
        $("#usersList").innerHTML = `<span class="muted">No shoppers yet.</span>`;
        return;
    }

    $("#usersList").innerHTML = state.users.slice(0, 6).map((user) => `
        <button class="mini-user" type="button" data-user-id="${user.id}">
            <strong>${escapeHtml(user.name)}</strong>
            <span>${escapeHtml(user.email)}</span>
        </button>
    `).join("");

    $$("[data-user-id]").forEach((button) => {
        button.addEventListener("click", async () => {
            $("#currentUserId").value = button.dataset.userId;
            await selectUserFromInput();
            toast(`Selected shopper #${button.dataset.userId}.`, "success");
        });
    });
}

async function createUser(event) {
    event.preventDefault();
    const button = event.submitter;
    setBusy(button, true, "Creating...");

    try {
        const user = await api("/users/api/users", {
            method: "POST",
            body: JSON.stringify({
                name: $("#newUserName").value.trim(),
                email: $("#newUserEmail").value.trim(),
            }),
        });
        $("#currentUserId").value = user.id;
        event.target.reset();
        toast(`Created and selected ${user.name}.`, "success");
        await Promise.allSettled([loadProfile(), loadUsers(), loadOrders()]);
    } catch (error) {
        toast(`Could not create user: ${error.message}`, "error");
    } finally {
        setBusy(button, false);
    }
}

async function loadProducts() {
    try {
        state.products = await api("/products/api/products");
        renderProducts();
        updateMetrics();
        return state.products;
    } catch (error) {
        $("#productsList").innerHTML = `<div class="empty-state wide">Products unavailable: ${escapeHtml(error.message)}</div>`;
        updateMetrics();
        throw error;
    }
}

function renderProducts() {
    const query = $("#productSearch").value.trim().toLowerCase();
    const filter = $("#stockFilter").value;

    const products = state.products.filter((product) => {
        const matchesSearch = !query || product.name.toLowerCase().includes(query) || String(product.id).includes(query);
        const stock = Number(product.stock || 0);
        const matchesFilter = filter === "all"
            || (filter === "in-stock" && stock > 0)
            || (filter === "low-stock" && stock > 0 && stock <= 3)
            || (filter === "out-of-stock" && stock <= 0);
        return matchesSearch && matchesFilter;
    });

    if (!products.length) {
        $("#productsList").innerHTML = `<div class="empty-state wide">No matching products. Try another filter or add a product.</div>`;
        return;
    }

    $("#productsList").innerHTML = products.map((product) => {
        const stock = Number(product.stock || 0);
        const inCart = state.cart.find((item) => item.productId === product.id);
        const stockClass = stock <= 0 ? "out" : stock <= 3 ? "low" : "ok";

        return `
            <article class="product-card">
                <div class="product-art">${initials(product.name)}</div>
                <div class="product-body">
                    <div class="product-title-row">
                        <strong>${escapeHtml(product.name)}</strong>
                        <span class="stock-pill ${stockClass}">${stock <= 0 ? "Out" : `${stock} in stock`}</span>
                    </div>
                    <div class="product-meta">
                        <span>Product #${product.id}</span>
                        <span class="price">${formatCurrency(product.price)}</span>
                    </div>
                    <div class="product-actions">
                        <button type="button" class="primary-button" data-add-product="${product.id}" ${stock <= 0 ? "disabled" : ""}>
                            ${inCart ? "Add another" : "Add to cart"}
                        </button>
                        <button type="button" data-quick-buy="${product.id}" ${stock <= 0 ? "disabled" : ""}>
                            Quick buy
                        </button>
                    </div>
                </div>
            </article>
        `;
    }).join("");

    $$("[data-add-product]").forEach((button) => {
        button.addEventListener("click", () => addToCart(Number(button.dataset.addProduct)));
    });

    $$("[data-quick-buy]").forEach((button) => {
        button.addEventListener("click", async () => {
            addToCart(Number(button.dataset.quickBuy));
            await checkoutCart();
        });
    });
}

async function createProduct(event) {
    event.preventDefault();
    const button = event.submitter;
    setBusy(button, true, "Adding...");

    try {
        const product = await api("/products/api/products", {
            method: "POST",
            body: JSON.stringify({
                name: $("#productName").value.trim(),
                price: Number($("#productPrice").value),
                stock: Number($("#productStock").value),
            }),
        });
        event.target.reset();
        toast(`Added ${product.name} to the catalog.`, "success");
        await loadProducts();
    } catch (error) {
        toast(`Could not add product: ${error.message}`, "error");
    } finally {
        setBusy(button, false);
    }
}

function addToCart(productId) {
    const product = state.products.find((item) => item.id === productId);
    if (!product) {
        toast("Product not found.", "error");
        return;
    }

    if (Number(product.stock || 0) <= 0) {
        toast(`${product.name} is out of stock.`, "error");
        return;
    }

    const existing = state.cart.find((item) => item.productId === productId);
    if (existing) {
        if (existing.quantity >= Number(product.stock || 0)) {
            toast(`Only ${product.stock} available for ${product.name}.`, "error");
            return;
        }
        existing.quantity += 1;
    } else {
        state.cart.push({
            productId: product.id,
            name: product.name,
            price: Number(product.price),
            quantity: 1,
        });
    }

    persistCart();
    renderCart();
    renderProducts();
    toast(`${product.name} added to cart.`, "success");
}

function changeCartQuantity(productId, delta) {
    const product = state.products.find((item) => item.id === productId);
    const item = state.cart.find((entry) => entry.productId === productId);
    if (!item) {
        return;
    }

    const next = item.quantity + delta;
    if (next <= 0) {
        removeFromCart(productId);
        return;
    }

    if (product && next > Number(product.stock || 0)) {
        toast(`Only ${product.stock} available for ${product.name}.`, "error");
        return;
    }

    item.quantity = next;
    persistCart();
    renderCart();
    renderProducts();
}

function removeFromCart(productId) {
    state.cart = state.cart.filter((item) => item.productId !== productId);
    persistCart();
    renderCart();
    renderProducts();
}

function clearCart() {
    state.cart = [];
    persistCart();
    renderCart();
    renderProducts();
    toast("Cart cleared.");
}

function renderCart() {
    if (!state.cart.length) {
        $("#cartItems").innerHTML = `<div class="empty-state">Your cart is empty.</div>`;
    } else {
        $("#cartItems").innerHTML = state.cart.map((item) => `
            <div class="cart-line">
                <div>
                    <strong>${escapeHtml(item.name)}</strong>
                    <span>${formatCurrency(item.price)} each</span>
                </div>
                <div class="qty-control">
                    <button type="button" data-cart-minus="${item.productId}">-</button>
                    <strong>${item.quantity}</strong>
                    <button type="button" data-cart-plus="${item.productId}">+</button>
                </div>
                <button class="icon-button" type="button" data-cart-remove="${item.productId}" aria-label="Remove ${escapeHtml(item.name)}">x</button>
            </div>
        `).join("");

        $$("[data-cart-minus]").forEach((button) => {
            button.addEventListener("click", () => changeCartQuantity(Number(button.dataset.cartMinus), -1));
        });
        $$("[data-cart-plus]").forEach((button) => {
            button.addEventListener("click", () => changeCartQuantity(Number(button.dataset.cartPlus), 1));
        });
        $$("[data-cart-remove]").forEach((button) => {
            button.addEventListener("click", () => removeFromCart(Number(button.dataset.cartRemove)));
        });
    }

    const total = cartTotal();
    $("#cartSummary").innerHTML = `<span>Total</span><strong>${formatCurrency(total)}</strong>`;
    $("#checkoutButton").disabled = state.cart.length === 0;
    updateMetrics();
}

async function checkoutCart() {
    if (!state.cart.length) {
        toast("Add products to cart first.", "error");
        return;
    }

    const button = $("#checkoutButton");
    setBusy(button, true, "Checking out...");

    const userId = Number($("#currentUserId").value || 1);
    const userEmail = state.profile?.email || "demo@shopease.local";
    const paymentMethod = $("#paymentMethod").value;
    const cartSnapshot = [...state.cart];
    const successes = [];
    const failures = [];

    try {
        for (const item of cartSnapshot) {
            try {
                const order = await api("/orders/api/orders", {
                    method: "POST",
                    body: JSON.stringify({
                        userId,
                        userEmail,
                        productId: item.productId,
                        quantity: item.quantity,
                        paymentMethod,
                    }),
                });
                successes.push(order);
                state.cart = state.cart.filter((entry) => entry.productId !== item.productId);
                persistCart();
                renderCart();
            } catch (error) {
                failures.push({item, error});
            }
        }

        await Promise.allSettled([loadProducts(), loadOrders(), checkServices()]);

        if (successes.length && !failures.length) {
            toast(`Checkout complete: ${successes.length} order(s) confirmed.`, "success");
        } else if (successes.length) {
            toast(`${successes.length} order(s) confirmed, ${failures.length} failed.`, "error");
        } else {
            toast(`Checkout failed: ${failures[0]?.error.message || "No orders confirmed"}`, "error");
        }
    } finally {
        setBusy(button, false);
    }
}

async function loadOrders() {
    const userId = Number($("#currentUserId").value || 1);
    try {
        state.orders = await api(`/orders/api/orders?userId=${encodeURIComponent(userId)}`);
        renderOrders();
        updateMetrics();
        return state.orders;
    } catch (error) {
        $("#ordersTable").innerHTML = `
            <tr><td colspan="7" class="empty-cell">Orders unavailable: ${escapeHtml(error.message)}</td></tr>
        `;
        updateMetrics();
        throw error;
    }
}

function renderOrders() {
    if (!state.orders.length) {
        $("#ordersTable").innerHTML = `
            <tr><td colspan="7" class="empty-cell">No orders for this user yet.</td></tr>
        `;
        return;
    }

    $("#ordersTable").innerHTML = state.orders.map((order) => `
        <tr>
            <td>#${order.id}</td>
            <td>${escapeHtml(order.productName)}</td>
            <td>${order.quantity}</td>
            <td>${formatCurrency(order.totalAmount)}</td>
            <td><span class="status-pill">${escapeHtml(order.status)}</span></td>
            <td>${formatDate(order.createdAt)}</td>
            <td><button class="text-button" type="button" data-payment-status="${order.id}">Check</button></td>
        </tr>
    `).join("");

    $$("[data-payment-status]").forEach((button) => {
        button.addEventListener("click", () => checkPaymentStatus(Number(button.dataset.paymentStatus)));
    });
}

async function checkPaymentStatus(orderId) {
    try {
        const payment = await api(`/payments/api/payments/${orderId}`);
        toast(`Order #${orderId} payment is ${payment.status}.`, payment.status === "CONFIRMED" ? "success" : "error");
    } catch (error) {
        toast(`Payment status unavailable: ${error.message}`, "error");
    }
}

async function checkServices() {
    renderServiceChecking();

    const results = await Promise.all(services.map(async (service) => {
        try {
            const health = await api(service.path);
            return {...service, status: health?.status || "UP", up: true};
        } catch (error) {
            return {...service, status: "DOWN", up: false, detail: error.message};
        }
    }));

    state.serviceResults = results;
    renderServiceMap();
    renderHealthList();
    updateMetrics();

    const up = results.filter((service) => service.up).length;
    if (up === results.length) {
        setGlobalStatus("All services up", "up");
        toast("All services are reporting healthy.", "success");
    } else {
        setGlobalStatus(`${up}/${results.length} services up`, "down");
    }

    return results;
}

function renderServiceChecking() {
    $("#healthList").innerHTML = services.map((service) => `
        <div class="health-row muted" data-status="checking">
            <span>${service.name}</span>
        </div>
    `).join("");
}

function renderHealthList() {
    if (!state.serviceResults.length) {
        $("#healthList").innerHTML = `<div class="health-row muted">Click Service health.</div>`;
        return;
    }

    $("#healthList").innerHTML = state.serviceResults.map((service) => `
        <div class="health-row ${service.up ? "up" : "down"}" data-status="${service.status}">
            <span>
                <strong>${service.name}</strong>
                <small>${escapeHtml(service.role)}</small>
            </span>
        </div>
    `).join("");
}

function renderServiceMap() {
    const resultsByName = new Map(state.serviceResults.map((service) => [service.name, service]));
    $("#serviceMap").innerHTML = services.map((service) => {
        const result = resultsByName.get(service.name);
        const status = result ? (result.up ? "up" : "down") : "unknown";
        return `
            <div class="service-node ${status}">
                <span>${service.name}</span>
                <small>${result?.status || "unknown"}</small>
            </div>
        `;
    }).join("");
}

async function runEndpointVerification() {
    const buttons = [$("#endpointTestButton"), $("#runSmokeTestButton")];
    buttons.forEach((button) => setBusy(button, true, "Checking..."));

    state.endpointResults = [];
    let createdProduct = null;
    let createdOrder = null;

    const run = async (name, check) => {
        state.endpointResults.push({name, status: "RUNNING", detail: "Checking..."});
        renderTestResults();

        try {
            const detail = await check();
            state.endpointResults[state.endpointResults.length - 1] = {name, status: "PASS", detail};
        } catch (error) {
            state.endpointResults[state.endpointResults.length - 1] = {name, status: "FAIL", detail: error.message};
        }

        renderTestResults();
    };

    toast("Running endpoint verification...");

    await run("Gateway health", async () => {
        const health = await api("/actuator/health");
        return `Gateway status: ${health?.status || "UP"}`;
    });

    await run("Load user profile", async () => {
        const profile = await api("/users/api/profile", {
            headers: {"X-User-Id": String($("#currentUserId").value || 1)},
        });
        state.profile = profile;
        return `Loaded ${profile.email}`;
    });

    await run("List users", async () => {
        const users = await api("/users/api/users");
        return `${users.length} user(s) returned`;
    });

    await run("List products", async () => {
        state.products = await api("/products/api/products");
        renderProducts();
        return `${state.products.length} product(s) available`;
    });

    await run("Create test product", async () => {
        const stamp = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
        createdProduct = await api("/products/api/products", {
            method: "POST",
            body: JSON.stringify({
                name: `Verification Item ${stamp}`,
                price: 19.99,
                stock: 5,
            }),
        });
        return `Created product #${createdProduct.id}`;
    });

    await run("Place confirmed order", async () => {
        const productId = createdProduct?.id || state.products[0]?.id;
        if (!productId) {
            throw new Error("No product available for order test");
        }

        createdOrder = await api("/orders/api/orders", {
            method: "POST",
            body: JSON.stringify({
                userId: Number($("#currentUserId").value || 1),
                userEmail: state.profile?.email || "demo@shopease.local",
                productId,
                quantity: 1,
                paymentMethod: "card",
            }),
        });
        return `Confirmed order #${createdOrder.id}`;
    });

    await run("Payment status", async () => {
        if (!createdOrder?.id) {
            throw new Error("No order created for payment check");
        }
        const payment = await api(`/payments/api/payments/${createdOrder.id}`);
        return `Payment ${payment.status}`;
    });

    await run("Load order history", async () => {
        const userId = createdOrder?.userId || Number($("#currentUserId").value || 1);
        const orders = await api(`/orders/api/orders?userId=${encodeURIComponent(userId)}`);
        state.orders = orders;
        renderOrders();
        return `${orders.length} order(s) returned`;
    });

    await run("Notification status", async () => {
        const status = await api("/notifications/api/notifications/status");
        return `${status.service}; mail enabled: ${status.mailEnabled}`;
    });

    await Promise.allSettled([loadProducts(), loadOrders(), checkServices()]);

    const failures = state.endpointResults.filter((result) => result.status === "FAIL");
    if (failures.length) {
        toast(`${failures.length} endpoint check(s) failed. See the verification panel.`, "error");
    } else {
        toast("All endpoint checks passed.", "success");
    }

    buttons.forEach((button) => setBusy(button, false));
}

function renderTestResults() {
    if (!state.endpointResults.length) {
        $("#endpointResults").innerHTML = `<div class="test-row muted">No endpoint tests have run yet.</div>`;
        return;
    }

    $("#endpointResults").innerHTML = state.endpointResults.map((result) => {
        const cssClass = result.status === "PASS"
            ? "pass"
            : result.status === "FAIL"
                ? "fail"
                : "muted";
        return `
            <div class="test-row ${cssClass}" data-status="${escapeHtml(result.status)}">
                <span>
                    ${escapeHtml(result.name)}
                    <small>${escapeHtml(result.detail)}</small>
                </span>
            </div>
        `;
    }).join("");
}

function logApi(entry) {
    state.logs.unshift({
        ...entry,
        at: new Date(),
    });
    state.logs = state.logs.slice(0, 18);
    renderApiLog();
}

function renderApiLog() {
    if (!state.logs.length) {
        $("#apiLog").innerHTML = `<div class="log-row muted">API calls will appear here.</div>`;
        return;
    }

    $("#apiLog").innerHTML = state.logs.map((entry) => `
        <div class="log-row ${entry.ok ? "ok" : "bad"}">
            <span>
                <strong>${entry.method}</strong>
                ${escapeHtml(entry.path)}
                ${entry.detail ? `<small>${escapeHtml(entry.detail)}</small>` : ""}
            </span>
            <em>${entry.status} - ${entry.elapsed}ms</em>
        </div>
    `).join("");
}

function clearApiLog() {
    state.logs = [];
    renderApiLog();
}

function updateMetrics() {
    $("#productCount").textContent = String(state.products.length || 0);
    $("#orderCount").textContent = String(state.orders.length || 0);
    $("#cartCount").textContent = String(state.cart.reduce((sum, item) => sum + item.quantity, 0));

    if (!state.serviceResults.length) {
        $("#servicesCount").textContent = "--";
    } else {
        const up = state.serviceResults.filter((service) => service.up).length;
        $("#servicesCount").textContent = `${up}/${state.serviceResults.length}`;
    }
}

function toast(message, type = "info") {
    const stack = $("#toastStack");
    const item = document.createElement("div");
    item.className = `toast ${type}`;
    item.textContent = message;
    stack.appendChild(item);
    window.setTimeout(() => item.remove(), 4600);
}

function setGlobalStatus(message, type) {
    const status = $("#globalStatus");
    status.textContent = message;
    status.className = `system-pill ${type || ""}`;
}

function setBusy(button, busy, busyText) {
    if (!button) {
        return;
    }

    if (busy) {
        button.dataset.originalText = button.textContent;
        button.textContent = busyText || "Working...";
        button.disabled = true;
        return;
    }

    button.textContent = button.dataset.originalText || button.textContent;
    button.disabled = false;
}

function cartTotal() {
    return state.cart.reduce((sum, item) => sum + Number(item.price || 0) * item.quantity, 0);
}

function persistCart() {
    localStorage.setItem("shopease-cart", JSON.stringify(state.cart));
}

function readCart() {
    try {
        return JSON.parse(localStorage.getItem("shopease-cart") || "[]");
    } catch {
        return [];
    }
}

function formatCurrency(value) {
    return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
    }).format(Number(value || 0));
}

function formatDate(value) {
    if (!value) {
        return "-";
    }

    return new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
    }).format(new Date(value));
}

function initials(value) {
    const parts = String(value || "SE").trim().split(/\s+/).slice(0, 2);
    return parts.map((part) => part[0]?.toUpperCase() || "").join("") || "SE";
}

function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}
