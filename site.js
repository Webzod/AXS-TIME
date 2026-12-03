const VENEZUELA_TIME_ZONE = "America/Caracas";
const EXCHANGE_RATE_URL = "https://ve.dolarapi.com/v1/dolares/oficial";
const THEME_STORAGE_KEY = "axs-time-theme";

window.AXS_EXCHANGE_RATE = { rate: null, updatedAt: null, error: null };

function applyTheme(theme, persist = false) {
  const isLight = theme === "light";
  if (isLight) {
    document.documentElement.dataset.theme = "light";
  } else {
    delete document.documentElement.dataset.theme;
  }

  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", isLight ? "#ffffff" : "#09090a");

  const toggle = document.querySelector("[data-theme-toggle]");
  const label = document.querySelector("[data-theme-label]");
  if (toggle) {
    const nextAction = isLight ? "Cambiar a modo oscuro" : "Cambiar a modo claro";
    toggle.setAttribute("aria-pressed", String(isLight));
    toggle.setAttribute("aria-label", nextAction);
    toggle.title = nextAction;
  }
  if (label) {
    label.textContent = isLight ? "Oscuro" : "Claro";
  }

  if (persist) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isLight ? "light" : "dark");
    } catch (error) {
      console.error("No se pudo guardar la preferencia de tema.", error);
    }
  }
}

function initThemeToggle() {
  let savedTheme = "dark";
  try {
    if (localStorage.getItem(THEME_STORAGE_KEY) === "light") savedTheme = "light";
  } catch {}
  if (document.documentElement.dataset.theme === "light") savedTheme = "light";

  applyTheme(savedTheme, false);

  const toggle = document.querySelector("[data-theme-toggle]");
  if (!toggle) return;
  toggle.addEventListener("click", () => {
    const nextTheme = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    applyTheme(nextTheme, true);
  });
}

function getZonedParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(date);
  return Object.fromEntries(parts.filter((part) => part.type !== "literal").map((part) => [part.type, Number(part.value)]));
}

function dateAtZonedTime(dateParts, hour, timeZone) {
  const desiredUtc = Date.UTC(dateParts.year, dateParts.month - 1, dateParts.day, hour);
  let timestamp = desiredUtc;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const zonedParts = getZonedParts(new Date(timestamp), timeZone);
    const representedUtc = Date.UTC(
      zonedParts.year,
      zonedParts.month - 1,
      zonedParts.day,
      zonedParts.hour,
      zonedParts.minute
    );
    timestamp += desiredUtc - representedUtc;
  }

  return new Date(timestamp);
}

function nextCalendarDay(dateParts) {
  const next = new Date(Date.UTC(dateParts.year, dateParts.month - 1, dateParts.day + 1));
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() };
}

function updateStoreHours() {
  const status = document.querySelector("[data-store-hours]");
  const message = document.querySelector("[data-hours-message]");
  if (!status || !message) return;

  try {
    const now = new Date();
    const caracasParts = getZonedParts(now, VENEZUELA_TIME_ZONE);
    const minutesSinceMidnight = caracasParts.hour * 60 + caracasParts.minute;
    const weekday = new Date(Date.UTC(caracasParts.year, caracasParts.month - 1, caracasParts.day)).getUTCDay();
    const openingMinutes = 9 * 60;
    const closingMinutes = 17 * 60;
    const isSunday = weekday === 0;
    const isOpen = !isSunday && minutesSinceMidnight >= openingMinutes && minutesSinceMidnight < closingMinutes;
    let nextEvent;
    let eventLabel;

    if (isOpen) {
      nextEvent = dateAtZonedTime(caracasParts, 17, VENEZUELA_TIME_ZONE);
      eventLabel = "Cierra";
    } else {
      let daysUntilOpening = 0;
      if (isSunday) daysUntilOpening = 1;
      else if (minutesSinceMidnight >= openingMinutes) daysUntilOpening = weekday === 6 ? 2 : 1;

      let nextOpeningParts = caracasParts;
      for (let day = 0; day < daysUntilOpening; day += 1) {
        nextOpeningParts = nextCalendarDay(nextOpeningParts);
      }

      nextEvent = dateAtZonedTime(nextOpeningParts, 9, VENEZUELA_TIME_ZONE);
      eventLabel = "Abre";
    }

    const localEvent = new Intl.DateTimeFormat("es-VE", {
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      weekday: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZoneName: "short"
    }).format(nextEvent);

    status.classList.toggle("is-open", isOpen);
    status.classList.toggle("is-closed", !isOpen);
    message.textContent = isSunday
      ? `Cerrado · Solo pedidos · Abre ${localEvent}`
      : `${isOpen ? "Abierto" : "Cerrado"} · ${eventLabel} ${localEvent}`;
    status.title = "Horario: lunes a sábado, 9:00 a. m.–5:00 p. m. en Venezuela. Domingo: cerrado, solo recibimos pedidos. La próxima apertura o cierre se muestra en tu hora local.";
  } catch (error) {
    console.error("No se pudo calcular el horario local de AXS TIME.", error);
    status.classList.remove("is-open");
    status.classList.add("is-closed");
    message.textContent = "Lun.–sáb. 9:00 a. m.–5:00 p. m.; dom. solo pedidos (Venezuela)";
  }
}

function renderRateStatus(rateInfo) {
  const status = document.querySelector("[data-rate-status]");
  if (!status) return;

  if (rateInfo.error) {
    status.textContent = "no disponible; verifica la tasa antes de comprar";
    return;
  }

  if (!Number.isFinite(rateInfo.rate)) {
    status.textContent = "consultando tasa oficial…";
    return;
  }

  const updatedAt = new Intl.DateTimeFormat("es-VE", {
    timeZone: VENEZUELA_TIME_ZONE,
    dateStyle: "short",
    timeStyle: "short"
  }).format(new Date(rateInfo.updatedAt));
  status.textContent = `1 USD = Bs ${new Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(rateInfo.rate)} · actualizada ${updatedAt} (Venezuela)`;
}

async function updateExchangeRate() {
  try {
    const response = await fetch(EXCHANGE_RATE_URL, { cache: "no-store" });
    if (!response.ok) throw new Error(`La fuente de tasa respondió con HTTP ${response.status}.`);

    const data = await response.json();
    const rate = Number(data.promedio);
    const updatedAt = new Date(data.fechaActualizacion);
    if (!Number.isFinite(rate) || rate <= 0 || Number.isNaN(updatedAt.getTime())) {
      throw new Error("La fuente de tasa devolvió datos incompletos o inválidos.");
    }

    window.AXS_EXCHANGE_RATE = { rate, updatedAt: updatedAt.toISOString(), error: null };
  } catch (error) {
    console.error("No se pudo actualizar la tasa oficial del dólar.", error);
    window.AXS_EXCHANGE_RATE = { rate: null, updatedAt: null, error: error.message };
  }

  renderRateStatus(window.AXS_EXCHANGE_RATE);
  window.dispatchEvent(new CustomEvent("axs-rate-updated", { detail: window.AXS_EXCHANGE_RATE }));
}

const revealObserver = new IntersectionObserver((entries, observer) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    }
  });
}, { threshold: 0.12 });

function observeReveals(root = document) {
  root.querySelectorAll(".reveal:not(.is-visible)").forEach((element) => revealObserver.observe(element));
}

window.AXS_OBSERVE_REVEALS = observeReveals;
observeReveals();

initThemeToggle();
updateStoreHours();
window.setInterval(updateStoreHours, 60_000);
renderRateStatus(window.AXS_EXCHANGE_RATE);
updateExchangeRate();
window.setInterval(updateExchangeRate, 30 * 60_000);
