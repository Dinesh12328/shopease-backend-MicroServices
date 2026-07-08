const state = {
    products: [],
    profile: null,
};

const $ = (selector) => document.querySelector(selector);

const services = [
    ["Gateway", "/actuator/health"],
    ["User Service", "/users/actuator/health"],
    ["Product Service", "/products/actuator/health"],
    ["Order Service", "/orders/actuator/health"],
    ["Payment Service", "/payments/actuator/health"],
    ["Notification Service", "/notifications/actuator/health"],
];

document.addEventListener("DOMContentLoaded", () => {
    bindEvents();
    loadDashboard();
});

function bindEvents() {
    $("#refreshButton").addEventListener("click", loadDashboard);
    $("#healthButton").addEventListener("click", checkServices);
    $("#loadProfileButton").addEventListener("click", loadProfile);
    $("#loadOrdersButton").addEventListener("click", loadOrders);
    $("#currentUserId").addEventListener("change", () => {
        $("#orderUserId").value = $("#currentUserId").value || 1;
        loadProfile();
        loadOrders();
    });
    $("#userForm").addEventListener("submit", createUser);
    $("#productForm").addEventListener("submit", createProduct);
    $("#orderForm").addEventListener("submit", placeOrder);
}

async function loadDashboard() {
    showMessage("Loading dashboard data...");
    await Promise.allSettled([
        loadProfile(),
        loadProducts(),
        loadOrders(),
        checkServices(),
    ]);
    showMessage("Dashboard refreshed.", "success");
}

async function api(path, options = {}) {
    const headers = {
        Accept: "application/json",
        ...(options.body ? {"Content-Type": "application/json"} : {}),
        ...(options.headers || {}),
    };

    const response = await fetch(path, {...options, headers});
    const raw = await response.text();
    const payload = parsePayload(raw);

    if (!response.ok) {
        const message = payload?.message || payload?.error || payload?.detail || response.statusText;
        throw new Error(`${response.status} ${message}`);
    }

    return payload;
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
        $("#orderUserId").value = profile.id;
        $("#orderEmail").value = profile.email;
    } catch (error) {
        $("#profileBadge").textContent = `User #${userId}`;
        $("#profileCard").innerHTML = `
            <strong>Profile unavailable</strong>
            <span>${escapeHtml(error.message)}</span>
        `;
    }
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
        $("#orderUserId").value = user.id;
        $("#orderEmail").value = user.email;
        event.target.reset();
        showMessage(`Created shopper ${user.name}.`, "success");
        await loadProfile();
        await loadOrders();
    } catch (error) {
        showMessage(`Could not create user: ${error.message}`, "error");
    } finally {
        setBusy(button, false);
    }
}

async function loadProducts() {
    try {
        state.products = await api("/products/api/products");
        renderProducts();
    } catch (error) {
        $("#productsList").innerHTML = `<div class="empty-cell">Products unavailable: ${escapeHtml(error.message)}</div>`;
    }
}

function renderProducts() {
    if (!state.products.length) {
        $("#productsList").innerHTML = `<div class="empty-cell">No products yet. Add one below.</div>`;
        return;
    }

    $("#productsList").innerHTML = state.products.map((product) => `
        <div class="product-card">
            <strong>${escapeHtml(product.name)}</strong>
            <div class="product-meta">
                <span>ID #${product.id}</span>
                <span class="price">${formatCurrency(product.price)}</span>
            </div>
            <div class="product-meta">
                <span>Stock</span>
                <strong>${product.stock}</strong>
            </div>
            <button type="button" data-product-id="${product.id}">Order this</button>
        </div>
    `).join("");

    document.querySelectorAll("[data-product-id]").forEach((button) => {
        button.addEventListener("click", () => {
            const product = state.products.find((item) => item.id === Number(button.dataset.productId));
            $("#orderProductId").value = product.id;
            $("#orderQuantity").value = 1;
            showMessage(`Selected ${product.name} for checkout.`, "success");
            $(".order-panel").scrollIntoView({behavior: "smooth", block: "start"});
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
        showMessage(`Added product ${product.name}.`, "success");
        await loadProducts();
    } catch (error) {
        showMessage(`Could not add product: ${error.message}`, "error");
    } finally {
        setBusy(button, false);
    }
}

async function placeOrder(event) {
    event.preventDefault();
    const button = event.submitter;
    setBusy(button, true, "Placing...");

    try {
        const order = await api("/orders/api/orders", {
            method: "POST",
            body: JSON.stringify({
                userId: Number($("#orderUserId").value),
                userEmail: $("#orderEmail").value.trim(),
                productId: Number($("#orderProductId").value),
                quantity: Number($("#orderQuantity").value),
                paymentMethod: $("#paymentMethod").value,
            }),
        });
        showMessage(`Order #${order.id} confirmed for ${order.productName}.`, "success");
        $("#currentUserId").value = order.userId;
        await Promise.allSettled([loadProducts(), loadOrders(), checkServices()]);
    } catch (error) {
        showMessage(`Order failed: ${error.message}`, "error");
        await loadProducts();
    } finally {
        setBusy(button, false);
    }
}

async function loadOrders() {
    const userId = Number($("#orderUserId").value || $("#currentUserId").value || 1);
    $("#currentUserId").value = userId;

    try {
        const orders = await api(`/orders/api/orders?userId=${encodeURIComponent(userId)}`);
        renderOrders(orders);
    } catch (error) {
        $("#ordersTable").innerHTML = `
            <tr><td colspan="6" class="empty-cell">Orders unavailable: ${escapeHtml(error.message)}</td></tr>
        `;
    }
}

function renderOrders(orders) {
    if (!orders.length) {
        $("#ordersTable").innerHTML = `
            <tr><td colspan="6" class="empty-cell">No orders for this user yet.</td></tr>
        `;
        return;
    }

    $("#ordersTable").innerHTML = orders.map((order) => `
        <tr>
            <td>#${order.id}</td>
            <td>${escapeHtml(order.productName)}</td>
            <td>${order.quantity}</td>
            <td>${formatCurrency(order.totalAmount)}</td>
            <td><span class="status-pill">${escapeHtml(order.status)}</span></td>
            <td>${formatDate(order.createdAt)}</td>
        </tr>
    `).join("");
}

async function checkServices() {
    const healthList = $("#healthList");
    healthList.innerHTML = services.map(([name]) => `
        <div class="health-row muted" data-status="checking">
            <span>${name}</span>
        </div>
    `).join("");

    const results = await Promise.all(services.map(async ([name, path]) => {
        try {
            const health = await api(path);
            return {name, status: health?.status || "UP", up: true};
        } catch (error) {
            return {name, status: "DOWN", up: false};
        }
    }));

    healthList.innerHTML = results.map((service) => `
        <div class="health-row ${service.up ? "up" : "down"}" data-status="${service.status}">
            <span>${service.name}</span>
        </div>
    `).join("");
}

function showMessage(message, type = "info") {
    const toast = $("#toast");
    toast.textContent = message;
    toast.className = `status-strip ${type === "success" ? "success" : type === "error" ? "error" : ""}`;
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

function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}
