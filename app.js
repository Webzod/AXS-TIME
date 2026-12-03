const products = window.AXS_PRODUCTS;

const formatterUSD = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const formatterBs = new Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const state = { filter: "all", search: "", rate: null, cart: new Map() };
const productGrid = document.querySelector("[data-product-grid]");
const cartDrawer = document.querySelector("[data-cart-drawer]");
const backdrop = document.querySelector("[data-drawer-backdrop]");
const toast = document.querySelector("[data-toast]");
let toastTimer;

function formatBs(usd) {
  if (!Number.isFinite(state.rate)) return "Bs — (tasa no disponible)";
  return `Bs ${formatterBs.format(usd * state.rate)}`;
}

function renderProducts() {
  const visibleProducts = products.filter((product) => {
    const matchesFilter = state.filter === "all" || product.category === state.filter;
    const query = state.search.trim().toLocaleLowerCase("es");
    const matchesSearch = !query || `${product.name} ${product.categoryLabel} ${product.description}`.toLocaleLowerCase("es").includes(query);
    return matchesFilter && matchesSearch;
  });

  productGrid.innerHTML = visibleProducts.map((product) => `
    <article class="product-card reveal">
      <div class="product-image-wrap">
        <img src="${product.image}" alt="${product.alt}" loading="lazy">
        <span class="product-tag${product.tag === "SELECCIÓN AXS" ? " tag-gold" : ""}">${product.tag}</span>
        <button class="product-add" type="button" data-add="${product.id}" aria-label="Agregar ${product.name} al pedido">+</button>
      </div>
      <div class="product-info">
        <p class="product-category">${product.categoryLabel}</p>
        <h3>${product.name}</h3>
        <p class="product-description">${product.description}</p>
        <div class="product-price">
          <span class="price-usd">${formatterUSD.format(product.price)}</span>
          <span class="price-bs">${formatBs(product.price)}</span>
        </div>
      </div>
    </article>
  `).join("");
  window.AXS_OBSERVE_REVEALS(productGrid);
  document.querySelector("[data-empty-state]").hidden = visibleProducts.length > 0;
}

function renderCart() {
  const cartItems = [...state.cart.entries()];
  const itemCount = cartItems.reduce((sum, [, quantity]) => sum + quantity, 0);
  const total = cartItems.reduce((sum, [id, quantity]) => {
    const product = products.find((item) => item.id === id);
    return sum + product.price * quantity;
  }, 0);

  document.querySelector("[data-cart-count]").textContent = String(itemCount);
  document.querySelector("[data-cart-total-usd]").textContent = formatterUSD.format(total);
  document.querySelector("[data-cart-total-bs]").textContent = formatBs(total);
  document.querySelector("[data-cart-empty]").classList.toggle("is-visible", cartItems.length === 0);
  document.querySelector("[data-drawer-footer]").classList.toggle("is-hidden", cartItems.length === 0);
  document.querySelector("[data-cart-items]").innerHTML = cartItems.map(([id, quantity]) => {
    const product = products.find((item) => item.id === id);
    return `
      <article class="cart-item">
        <img src="${product.image}" alt="">
        <div>
          <h3>${product.name}</h3>
          <p>${formatterUSD.format(product.price)} · ${formatBs(product.price)}</p>
          <div class="quantity-control" aria-label="Cantidad de ${product.name}">
            <button type="button" data-quantity="${id}" data-change="-1" aria-label="Quitar una unidad de ${product.name}">−</button>
            <span>${quantity}</span>
            <button type="button" data-quantity="${id}" data-change="1" aria-label="Agregar una unidad de ${product.name}">+</button>
          </div>
        </div>
        <button class="cart-item-remove" type="button" data-remove="${id}" aria-label="Eliminar ${product.name} del pedido">×</button>
      </article>
    `;
  }).join("");
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2400);
}

function openCart() {
  cartDrawer.classList.add("is-open");
  backdrop.classList.add("is-open");
  cartDrawer.setAttribute("aria-hidden", "false");
  document.body.classList.add("cart-open");
  document.querySelector("[data-close-cart]").focus();
}

function closeCart() {
  cartDrawer.classList.remove("is-open");
  backdrop.classList.remove("is-open");
  cartDrawer.setAttribute("aria-hidden", "true");
  document.body.classList.remove("cart-open");
}

function saveOrderForContact() {
  try {
    if (state.cart.size) {
      sessionStorage.setItem("axs-time-order", JSON.stringify({ items: [...state.cart.entries()] }));
    } else {
      sessionStorage.removeItem("axs-time-order");
    }
    return true;
  } catch (error) {
    console.error("No se pudo preparar el pedido para la página de contacto.", error);
    showToast("No pudimos preparar el pedido. Revisa la configuración del navegador e inténtalo otra vez.");
    return false;
  }
}

document.querySelectorAll("[data-filter]").forEach((button) => {
  button.addEventListener("click", () => {
    state.filter = button.dataset.filter;
    document.querySelectorAll("[data-filter]").forEach((item) => item.classList.toggle("is-active", item === button));
    renderProducts();
  });
});

document.querySelector("[data-search]").addEventListener("input", (event) => {
  state.search = event.target.value;
  renderProducts();
});

window.addEventListener("axs-rate-updated", (event) => {
  state.rate = event.detail.rate;
  state.rateUpdatedAt = event.detail.updatedAt;
  renderProducts();
  renderCart();
});

productGrid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-add]");
  if (!button) return;
  const id = button.dataset.add;
  state.cart.set(id, (state.cart.get(id) || 0) + 1);
  renderCart();
  showToast(`${products.find((product) => product.id === id).name} agregado al pedido`);
});

document.querySelector("[data-cart-items]").addEventListener("click", (event) => {
  const quantityButton = event.target.closest("[data-quantity]");
  const removeButton = event.target.closest("[data-remove]");
  if (removeButton) {
    state.cart.delete(removeButton.dataset.remove);
    renderCart();
    return;
  }
  if (!quantityButton) return;
  const id = quantityButton.dataset.quantity;
  const nextQuantity = (state.cart.get(id) || 0) + Number(quantityButton.dataset.change);
  if (nextQuantity <= 0) state.cart.delete(id);
  else state.cart.set(id, nextQuantity);
  renderCart();
});

document.querySelectorAll("[data-open-cart]").forEach((button) => button.addEventListener("click", openCart));
document.querySelectorAll("[data-close-cart]").forEach((button) => button.addEventListener("click", closeCart));
backdrop.addEventListener("click", closeCart);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeCart();
});

document.querySelector("[data-checkout]").addEventListener("click", () => {
  const cartItems = [...state.cart.entries()];
  if (!cartItems.length) return;
  if (!saveOrderForContact()) return;
  window.location.href = "contact.html";
});

document.querySelectorAll('a[href="contact.html"]').forEach((link) => {
  link.addEventListener("click", (event) => {
    if (!saveOrderForContact()) event.preventDefault();
  });
});

const menuToggle = document.querySelector(".menu-toggle");
const primaryNav = document.querySelector(".primary-nav");
menuToggle.addEventListener("click", () => {
  const isExpanded = menuToggle.getAttribute("aria-expanded") === "true";
  menuToggle.setAttribute("aria-expanded", String(!isExpanded));
  menuToggle.setAttribute("aria-label", isExpanded ? "Abrir menú" : "Cerrar menú");
  primaryNav.classList.toggle("is-open", !isExpanded);
});
primaryNav.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => {
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "Abrir menú");
    primaryNav.classList.remove("is-open");
  });
});

document.querySelector("[data-year]").textContent = String(new Date().getFullYear());
renderProducts();
renderCart();
