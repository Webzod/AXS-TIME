const WHATSAPP_NUMBER = "584225015029"; // Número de WhatsApp de AXS TIME en formato internacional sin signos ni espacios
const products = window.AXS_PRODUCTS;
const formatterUSD = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const formatterBs = new Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const contactForm = document.querySelector("[data-contact-form]");
const shippingFields = document.querySelector("[data-shipping-fields]");
const pickupNote = document.querySelector("[data-pickup-note]");
const deliveryMethod = document.querySelector(".delivery-method");
const orderSummaryList = document.querySelector("[data-order-list]");
let orderItems = loadOrderItems();
let currentRate = window.AXS_EXCHANGE_RATE.rate;
let currentRateUpdatedAt = window.AXS_EXCHANGE_RATE.updatedAt;

function loadOrderItems() {
  try {
    const savedOrder = sessionStorage.getItem("axs-time-order");
    if (!savedOrder) return [];
    const parsedOrder = JSON.parse(savedOrder);
    if (!Array.isArray(parsedOrder.items)) throw new Error("El pedido guardado tiene un formato inválido.");

    return parsedOrder.items.filter(([id, quantity]) => (
      products.some((product) => product.id === id) &&
      Number.isInteger(quantity) &&
      quantity > 0
    ));
  } catch (error) {
    console.error("No se pudo recuperar el pedido guardado.", error);
    document.querySelector("[data-contact-status]").textContent = "No pudimos recuperar el pedido. Regresa al catálogo e inténtalo otra vez.";
    return [];
  }
}

function getOrderTotal() {
  return orderItems.reduce((sum, [id, quantity]) => {
    const product = products.find((item) => item.id === id);
    return sum + product.price * quantity;
  }, 0);
}

function renderOrderSummary() {
  const total = getOrderTotal();
  const hasOrder = orderItems.length > 0;
  document.querySelector("[data-order-empty]").hidden = hasOrder;
  document.querySelector("[data-order-total]").hidden = !hasOrder;
  document.querySelector("[data-submit-label]").firstChild.textContent = hasOrder ? "Enviar pedido por WhatsApp " : "Enviar consulta por WhatsApp ";
  document.querySelector("[data-message-label]").textContent = hasOrder ? "Notas para la tienda (opcional)" : "¿En qué podemos ayudarte?";
  document.querySelector("[data-form-note]").textContent = hasOrder
    ? "Al continuar, WhatsApp abrirá el pedido para que lo revises y lo envíes. El sitio no almacena tus datos ni procesa pagos."
    : "Al continuar, WhatsApp abrirá tu consulta para que la revises y la envíes. El sitio no almacena tus datos.";
  document.querySelector("#contact-message").required = !hasOrder;
  deliveryMethod.hidden = !hasOrder;

  orderSummaryList.innerHTML = orderItems.map(([id, quantity]) => {
    const product = products.find((item) => item.id === id);
    const decreaseLabel = quantity === 1 ? `Quitar ${product.name} del pedido` : `Quitar una unidad de ${product.name}`;
    return `
      <div class="order-summary-item">
        <div class="order-item-info">
          <strong>${product.name}</strong>
          <span>${formatterUSD.format(product.price)} c/u · ${formatterUSD.format(product.price * quantity)}</span>
        </div>
        <div class="order-quantity-control" aria-label="Cantidad de ${product.name}">
          <button type="button" data-order-change="-1" data-product-id="${id}" aria-label="${decreaseLabel}">−</button>
          <output aria-live="polite">${quantity}</output>
          <button type="button" data-order-change="1" data-product-id="${id}" aria-label="Agregar una unidad de ${product.name}">+</button>
        </div>
      </div>
    `;
  }).join("");

  if (!hasOrder) {
    document.querySelector("[data-order-rate]").hidden = true;
    document.querySelector("[data-order-rate]").textContent = "";
    updateDeliveryMethod();
    return;
  }

  document.querySelector("[data-order-rate]").hidden = false;
  document.querySelector("[data-order-usd]").textContent = formatterUSD.format(total);
  document.querySelector("[data-order-bs]").textContent = Number.isFinite(currentRate)
    ? `Bs ${formatterBs.format(total * currentRate)}`
    : "Equivalente Bs no disponible";
  document.querySelector("[data-order-rate]").textContent = Number.isFinite(currentRate)
    ? `Tasa oficial BCV publicada ${new Intl.DateTimeFormat("es-VE", { timeZone: "America/Caracas", dateStyle: "short", timeStyle: "short" }).format(new Date(currentRateUpdatedAt))} (hora de Venezuela). Precio referencial; confirmar al coordinar.`
    : "No se pudo consultar la tasa oficial. El equivalente en bolívares se confirmará al coordinar.";
  updateDeliveryMethod();
}

function saveUpdatedOrder() {
  try {
    if (orderItems.length) {
      sessionStorage.setItem("axs-time-order", JSON.stringify({ items: orderItems }));
    } else {
      sessionStorage.removeItem("axs-time-order");
    }
  } catch (error) {
    console.error("No se pudo guardar la cantidad actualizada del pedido.", error);
    document.querySelector("[data-contact-status]").textContent = "No se pudo guardar el cambio en el navegador; el pedido actual sí está actualizado.";
  }
}

function updateDeliveryMethod() {
  const selectedMethod = contactForm.querySelector('input[name="deliveryMethod"]:checked')?.value;
  const showShippingFields = orderItems.length > 0 && selectedMethod === "delivery";
  const showPickupNote = orderItems.length > 0 && selectedMethod === "pickup";

  shippingFields.hidden = !showShippingFields;
  pickupNote.hidden = !showPickupNote;
  document.querySelector("#contact-state").required = showShippingFields;
  document.querySelector("#contact-city").required = showShippingFields;
  document.querySelector("#contact-address").required = showShippingFields;
}

orderSummaryList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-order-change]");
  if (!button) return;

  const productId = button.dataset.productId;
  const change = Number(button.dataset.orderChange);
  const itemIndex = orderItems.findIndex(([id]) => id === productId);
  if (itemIndex < 0) return;

  const nextQuantity = orderItems[itemIndex][1] + change;
  orderItems = nextQuantity > 0
    ? orderItems.map(([id, quantity]) => id === productId ? [id, nextQuantity] : [id, quantity])
    : orderItems.filter(([id]) => id !== productId);

  document.querySelector("[data-contact-status]").textContent = "";
  saveUpdatedOrder();
  renderOrderSummary();
});

function buildWhatsAppMessage(formData) {
  const name = formData.get("name").trim();
  const email = formData.get("email").trim();
  const note = formData.get("message").trim();
  const lines = [
    orderItems.length ? "Hola, quiero coordinar este pedido de AXS TIME:" : "Hola, tengo una consulta para AXS TIME:",
    "",
    `Nombre: ${name}`,
    `Correo: ${email}`
  ];

  if (orderItems.length) {
    lines.push("", "Productos:");
    orderItems.forEach(([id, quantity]) => {
      const product = products.find((item) => item.id === id);
      lines.push(`• ${product.name} x${quantity} — ${formatterUSD.format(product.price * quantity)}`);
    });

    const total = getOrderTotal();
    lines.push(`Subtotal: ${formatterUSD.format(total)}`);
    if (Number.isFinite(currentRate)) {
      lines.push(`Equivalente referencial: Bs ${formatterBs.format(total * currentRate)}`);
      lines.push(`Tasa BCV publicada: Bs ${formatterBs.format(currentRate)} por USD`);
    } else {
      lines.push("La tasa y el equivalente en bolívares están pendientes de confirmación.");
    }

    const selectedMethod = formData.get("deliveryMethod");
    if (selectedMethod === "pickup") {
      lines.push("", "Entrega: Retiro en tienda");
    } else {
      lines.push(
        "",
        "Entrega: Envío a domicilio",
        `Estado: ${formData.get("state")}`,
        `Ciudad o municipio: ${formData.get("city").trim()}`,
        `Dirección: ${formData.get("address").trim()}`
      );
    }
  }

  if (note) lines.push("", `Notas: ${note}`);
  lines.push("", "¿Me confirman disponibilidad, precio final y opciones de entrega?");
  return lines.join("\n");
}

contactForm.addEventListener("change", (event) => {
  if (event.target.name === "deliveryMethod") updateDeliveryMethod();
});

contactForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(contactForm);
  const message = buildWhatsAppMessage(formData);
  const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
  window.open(url, "_blank", "noopener,noreferrer");
  document.querySelector("[data-contact-status]").textContent = "WhatsApp se abrió con el pedido. Revísalo y confirma allí el envío.";
});

window.addEventListener("axs-rate-updated", (event) => {
  currentRate = event.detail.rate;
  currentRateUpdatedAt = event.detail.updatedAt;
  renderOrderSummary();
});

document.querySelector(".menu-toggle").addEventListener("click", (event) => {
  const button = event.currentTarget;
  const isExpanded = button.getAttribute("aria-expanded") === "true";
  button.setAttribute("aria-expanded", String(!isExpanded));
  button.setAttribute("aria-label", isExpanded ? "Abrir menú" : "Cerrar menú");
  document.querySelector(".primary-nav").classList.toggle("is-open", !isExpanded);
});
document.querySelectorAll(".primary-nav a").forEach((link) => {
  link.addEventListener("click", () => {
    document.querySelector(".menu-toggle").setAttribute("aria-expanded", "false");
    document.querySelector(".menu-toggle").setAttribute("aria-label", "Abrir menú");
    document.querySelector(".primary-nav").classList.remove("is-open");
  });
});

document.querySelector("[data-year]").textContent = String(new Date().getFullYear());
renderOrderSummary();
