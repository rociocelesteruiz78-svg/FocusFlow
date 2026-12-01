const STORAGE_KEY = "focusflow_items_v1";

const $ = (id) => document.getElementById(id);

let items = loadItems();
let currentView = "all";
let currentKind = "all";

function loadItems() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveItems() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

function dateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function createId() {
  if (window.crypto && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function isHabitDoneToday(item) {
  return Array.isArray(item.completedDates) &&
    item.completedDates.includes(dateKey());
}

function getStreak(item) {
  const dates = new Set(item.completedDates || []);
  let streak = 0;
  const current = new Date();

  if (!dates.has(dateKey(current))) {
    current.setDate(current.getDate() - 1);
  }

  while (dates.has(dateKey(current))) {
    streak++;
    current.setDate(current.getDate() - 1);
  }

  return streak;
}

function isCompleted(item) {
  return item.kind === "habit"
    ? isHabitDoneToday(item)
    : Boolean(item.completed);
}

/* ESTADÍSTICAS */

function renderStats() {
  const tasks = items.filter(item => item.kind === "task");
  const habits = items.filter(item => item.kind === "habit");

  const pending = tasks.filter(item => !item.completed).length;
  const completed = tasks.filter(item => item.completed).length;
  const habitsDone = habits.filter(isHabitDoneToday).length;

  const total = tasks.length + habits.length;
  const done = completed + habitsDone;

  const percent = total === 0
    ? 0
    : Math.round((done / total) * 100);

  $("pendingCount").textContent = pending;
  $("completedCount").textContent = completed;
  $("habitsDone").textContent = habitsDone;
  $("habitsTotal").textContent = habits.length;
  $("progressPercent").textContent = `${percent}%`;
  $("progressLabel").textContent = `${percent}%`;
  $("progressBar").style.width = `${percent}%`;
}

/* FILTROS Y VISTAS */

function getVisibleItems() {
  const search = $("searchInput").value.trim().toLowerCase();
  const status = $("statusFilter").value;
  const category = $("categoryFilter").value;

  return items.filter(item => {
    if (currentView === "tasks" && item.kind !== "task") return false;
    if (currentView === "habits" && item.kind !== "habit") return false;
    if (currentView === "favorites" && !item.favorite) return false;

    if (currentKind !== "all" && item.kind !== currentKind) {
      return false;
    }

    if (category !== "all" && item.category !== category) {
      return false;
    }

    if (search) {
      const text = `${item.title} ${item.description}`.toLowerCase();
      if (!text.includes(search)) return false;
    }

    if (status === "pending" && isCompleted(item)) return false;
    if (status === "completed" && !isCompleted(item)) return false;

    return true;
  });
}

/* MOSTRAR ACTIVIDADES */

function renderItems() {
  const visible = getVisibleItems();

  $("resultCount").textContent =
    `${visible.length} ${visible.length === 1 ? "actividad" : "actividades"}`;

  if (visible.length === 0) {
    $("itemList").innerHTML = `
      <div class="empty-state">
        <h3>No hay actividades para mostrar</h3>
        <p>Probá cambiando los filtros o agregando una actividad.</p>
      </div>
    `;
    return;
  }

  $("itemList").innerHTML = visible.map(item => {
    const done = isCompleted(item);
    const streak = item.kind === "habit" ? getStreak(item) : 0;

    return `
      <article class="item-card ${done ? "completed" : ""}">
        <input
          class="item-check"
          type="checkbox"
          data-action="complete"
          data-id="${escapeHTML(item.id)}"
          ${done ? "checked" : ""}
          aria-label="Marcar como completada"
        >

        <div class="item-info">
          <h3>${escapeHTML(item.title)}</h3>
          <p>${escapeHTML(item.description || "Sin descripción")}</p>

          <span class="badge">
            ${escapeHTML(item.category)}
          </span>

          <span class="badge">
            ${item.kind === "habit" ? "Hábito" : "Tarea"}
          </span>

          ${item.kind === "habit"
            ? `<span class="badge">🔥 ${streak} días</span>`
            : ""}
        </div>

        <div class="item-actions">
          <button
            type="button"
            data-action="favorite"
            data-id="${escapeHTML(item.id)}"
            aria-label="Cambiar favorito"
            title="Favorito"
          >${item.favorite ? "★" : "☆"}</button>

          <button
            type="button"
            data-action="edit"
            data-id="${escapeHTML(item.id)}"
            aria-label="Editar"
            title="Editar"
          >✎</button>

          <button
            type="button"
            data-action="delete"
            data-id="${escapeHTML(item.id)}"
            aria-label="Eliminar"
            title="Eliminar"
          >×</button>
        </div>
      </article>
    `;
  }).join("");
}

function render() {
  renderStats();
  renderItems();
}

/* MODAL */

function openModal(item = null) {
  $("itemForm").reset();
  $("itemId").value = item ? item.id : "";
  $("modalTitle").textContent = item
    ? "Editar actividad"
    : "Nueva actividad";

  if (item) {
    $("title").value = item.title;
    $("description").value = item.description || "";
    $("kind").value = item.kind;
    $("category").value = item.category;
    $("favorite").checked = Boolean(item.favorite);
  }

  $("formError").textContent = "";
  $("modal").classList.add("show");
  $("title").focus();
}

function closeModal() {
  $("modal").classList.remove("show");
  $("itemForm").reset();
  $("itemId").value = "";
  $("formError").textContent = "";
}

/* CREAR Y EDITAR */

function handleForm(event) {
  event.preventDefault();

  const id = $("itemId").value;
  const title = $("title").value.trim();
  const description = $("description").value.trim();
  const kind = $("kind").value;
  const category = $("category").value;
  const favorite = $("favorite").checked;

  if (!title) {
    $("formError").textContent =
      "Por favor, escribí un nombre para la actividad.";
    return;
  }

  if (id) {
    const index = items.findIndex(item => item.id === id);

    if (index !== -1) {
      const old = items[index];

      items[index] = {
        ...old,
        title,
        description,
        category,
        kind,
        favorite,
        completed: kind === old.kind ? old.completed : false,
        completedDates: kind === old.kind
          ? (old.completedDates || [])
          : []
      };
    }
  } else {
    items.push({
      id: createId(),
      title,
      description,
      category,
      kind,
      favorite,
      completed: false,
      completedDates: [],
      createdAt: new Date().toISOString()
    });
  }

  saveItems();
  closeModal();
  render();
}

/* ACCIONES */

function toggleComplete(id, checked) {
  const item = items.find(item => item.id === id);
  if (!item) return;

  if (item.kind === "habit") {
    const dates = new Set(item.completedDates || []);

    if (checked) {
      dates.add(dateKey());
    } else {
      dates.delete(dateKey());
    }

    item.completedDates = [...dates];
  } else {
    item.completed = checked;
  }

  saveItems();
  render();
}

function toggleFavorite(id) {
  const item = items.find(item => item.id === id);
  if (!item) return;

  item.favorite = !item.favorite;
  saveItems();
  render();
}

function editItem(id) {
  const item = items.find(item => item.id === id);
  if (item) openModal(item);
}

function deleteItem(id) {
  const item = items.find(item => item.id === id);
  if (!item) return;

  if (!confirm(`¿Querés eliminar "${item.title}"?`)) return;

  items = items.filter(item => item.id !== id);
  saveItems();
  render();
}

/* EVENTOS */

$("addBtn").addEventListener("click", () => openModal());
$("closeModal").addEventListener("click", closeModal);
$("cancelBtn").addEventListener("click", closeModal);
$("itemForm").addEventListener("submit", handleForm);

$("modal").addEventListener("click", event => {
  if (event.target === $("modal")) closeModal();
});

$("searchInput").addEventListener("input", renderItems);
$("statusFilter").addEventListener("change", renderItems);
$("categoryFilter").addEventListener("change", renderItems);

document.querySelectorAll(".nav button").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".nav button")
      .forEach(btn => btn.classList.remove("active"));

    button.classList.add("active");
    currentView = button.dataset.view;

    currentKind = "all";

    document.querySelectorAll(".tabs button")
      .forEach(btn => btn.classList.toggle(
        "active",
        btn.dataset.kind === "all"
      ));

    $("searchInput").value = "";
    $("statusFilter").value = "all";
    $("categoryFilter").value = "all";

    render();
  });
});

document.querySelectorAll(".tabs button").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tabs button")
      .forEach(btn => btn.classList.remove("active"));

    button.classList.add("active");
    currentKind = button.dataset.kind;
    renderItems();
  });
});

$("itemList").addEventListener("click", event => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const id = button.dataset.id;
  const action = button.dataset.action;

  if (action === "favorite") toggleFavorite(id);
  if (action === "edit") editItem(id);
  if (action === "delete") deleteItem(id);
});

$("itemList").addEventListener("change", event => {
  const checkbox = event.target.closest(
    'input[data-action="complete"]'
  );

  if (!checkbox) return;

  toggleComplete(checkbox.dataset.id, checkbox.checked);
});

/* INICIO */

render();
