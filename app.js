const STORAGE_KEY = "fish-task-ocean-state-v1";

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };

const state = {
  oceans: [],
  activeOceanId: null,
  filterPriority: "all",
  sortMode: "natural",
  settings: {
    speedMultiplier: 1,
    sizeMultiplier: 1,
    theme: "light",
  },
};

const els = {
  oceanList: document.getElementById("ocean-list"),
  oceanAddBtn: document.getElementById("ocean-add-btn"),
  taskForm: document.getElementById("task-form"),
  taskTitleInput: document.getElementById("task-title-input"),
  taskPriorityInput: document.getElementById("task-priority-input"),
  stage: document.getElementById("ocean-stage"),
  fishTemplate: document.getElementById("fish-template"),
  taskModal: document.getElementById("task-modal"),
  modalTaskTitle: document.getElementById("modal-task-title"),
  modalTaskPriority: document.getElementById("modal-task-priority"),
  modalFish: document.getElementById("modal-fish"),
  modalCompleteBtn: document.getElementById("modal-complete-btn"),
  modalCancelBtn: document.getElementById("modal-cancel-btn"),
  modalCloseBtn: document.getElementById("modal-close-btn"),
  oceanNameModal: document.getElementById("ocean-name-modal"),
  oceanNameTitle: document.getElementById("ocean-name-title"),
  oceanNameForm: document.getElementById("ocean-name-form"),
  oceanNameInput: document.getElementById("ocean-name-input"),
  oceanNameCancelBtn: document.getElementById("ocean-name-cancel-btn"),
  oceanNameCloseBtn: document.getElementById("ocean-name-close-btn"),
  oceanDeleteModal: document.getElementById("ocean-delete-modal"),
  oceanDeleteTitle: document.getElementById("ocean-delete-title"),
  oceanDeleteMessage: document.getElementById("ocean-delete-message"),
  oceanDeleteConfirmBtn: document.getElementById("ocean-delete-confirm-btn"),
  oceanDeleteCancelBtn: document.getElementById("ocean-delete-cancel-btn"),
  oceanDeleteCloseBtn: document.getElementById("ocean-delete-close-btn"),
  oceanResetBtn: document.getElementById("ocean-reset-btn"),
  oceanResetModal: document.getElementById("ocean-reset-modal"),
  oceanResetConfirmBtn: document.getElementById("ocean-reset-confirm-btn"),
  oceanResetCancelBtn: document.getElementById("ocean-reset-cancel-btn"),
  oceanResetCloseBtn: document.getElementById("ocean-reset-close-btn"),
  themeToggle: document.getElementById("theme-toggle"),
  themeToggleLabel: document.getElementById("theme-toggle-label"),
  speedInput: document.getElementById("speed-input"),
  speedValue: document.getElementById("speed-value"),
  sizeInput: document.getElementById("size-input"),
  sizeValue: document.getElementById("size-value"),
  themeAlert: document.getElementById("theme-alert"),
};

let animationFrame = 0;
let selectedTaskId = null;
let oceanModalMode = "add";
let oceanToDelete = null;
let oceanToReset = null;
let alertTimer = 0;

function uid(prefix = "id") {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36)}`;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.oceans) || parsed.oceans.length === 0) return false;
    state.oceans = parsed.oceans;
    state.activeOceanId = parsed.activeOceanId || parsed.oceans[0].id;
    if (parsed.settings) {
      state.settings = {
        speedMultiplier: parsed.settings.speedMultiplier ?? 1,
        sizeMultiplier: parsed.settings.sizeMultiplier ?? 1,
        theme: parsed.settings.theme || "light",
      };
    }
    return true;
  } catch {
    return false;
  }
}

function saveState() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      oceans: state.oceans,
      activeOceanId: state.activeOceanId,
      settings: state.settings,
    }),
  );
}

function createOcean(name) {
  return {
    id: uid("ocean"),
    name,
    tasks: [],
  };
}

function createTask(title, priority) {
  const rect = els.stage.getBoundingClientRect();
  const w = Math.max(els.stage.clientWidth, rect.width, 700);
  const h = Math.max(els.stage.clientHeight, rect.height, 420);
  const speed = (0.6 + Math.random() * 1.25) * (state.settings.speedMultiplier || 1);
  const angle = (Math.random() - 0.5) * Math.PI;

  return {
    id: uid("task"),
    title,
    priority,
    createdAt: Date.now(),
    completed: false,
    x: 50 + Math.random() * Math.max(100, w - 160),
    y: 288 + Math.random() * Math.max(80, h - 400),
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed * 0.7,
    phase: Math.random() * Math.PI * 2,
    size: 0.75 + Math.random() * 0.5,
  };
}

function getActiveOcean() {
  return state.oceans.find((o) => o.id === state.activeOceanId) || null;
}

function setActiveOcean(id) {
  state.activeOceanId = id;
  saveState();
  render();
}

function ensureInitialData() {
  const didLoad = loadState();
  
  // Ensure "General" ocean always exists
  const generalOcean = state.oceans.find(o => o.name === "General");
  if (!generalOcean) {
    const newGeneral = createOcean("General");
    newGeneral.tasks.push(createTask("Plan sprint review", "high"));
    newGeneral.tasks.push(createTask("Update team notes", "medium"));
    newGeneral.tasks.push(createTask("Water plants", "low"));
    state.oceans.unshift(newGeneral); // Add at the beginning
    if (!state.activeOceanId) {
      state.activeOceanId = newGeneral.id;
    }
  }
  
  if (didLoad) {
    saveState(); // Save if we added the General ocean
    return;
  }

  // If this is a fresh start, the General ocean is already created above
  saveState();
}

function filteredAndSortedTasks(tasks) {
  return tasks
    .filter((t) => !t.completed)
    .filter((t) => state.filterPriority === "all" || t.priority === state.filterPriority)
    .sort((a, b) => {
      if (state.sortMode === "priority") return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
      if (state.sortMode === "newest") return b.createdAt - a.createdAt;
      if (state.sortMode === "oldest") return a.createdAt - b.createdAt;
      return 0;
    });
}

function clearStage() {
  while (els.stage.firstChild) {
    els.stage.removeChild(els.stage.firstChild);
  }
}

function makeFishElement(task) {
  const node = els.fishTemplate.content.firstElementChild.cloneNode(true);
  node.dataset.taskId = task.id;
  node.dataset.title = task.title;
  node.classList.add(`priority-${task.priority}`);
  const sizeMultiplier = state.settings.sizeMultiplier || 1;
  node.style.width = `${Math.round(160 * task.size * sizeMultiplier)}px`;
  node.style.height = `${Math.round(108 * task.size * sizeMultiplier)}px`;
  node.title = `Open task: ${task.title}`;
  node.addEventListener("click", () => openTaskModal(task.id));
  return node;
}

function renderOceanList() {
  els.oceanList.innerHTML = "";
  state.oceans.forEach((ocean) => {
    const item = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ocean-item-btn";
    if (ocean.id === state.activeOceanId) {
      btn.classList.add("active");
    }
    const openCount = ocean.tasks.filter((t) => !t.completed).length;
    btn.textContent = `${ocean.name} (${openCount})`;
    btn.addEventListener("click", () => setActiveOcean(ocean.id));
    item.appendChild(btn);

    if (state.oceans.length > 1 && ocean.name !== "General") {
      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "ocean-delete-btn";
      deleteBtn.textContent = "×";
      deleteBtn.title = "Delete ocean";
      deleteBtn.addEventListener("click", (event) => {
        event.stopPropagation(); // Prevent triggering the ocean button click
        openDeleteOceanModal(ocean.id);
      });
      btn.appendChild(deleteBtn);
    }

    els.oceanList.appendChild(item);
  });
}

function renderStage() {
  const ocean = getActiveOcean();
  clearStage();
  if (!ocean) return;

  const activeTasks = filteredAndSortedTasks(ocean.tasks);
  for (const task of activeTasks) {
    const fish = makeFishElement(task);
    task.el = fish;
    els.stage.appendChild(fish);
  }

  updateStats(ocean);
}

function updateStats(ocean) {
  const openTasks = ocean.tasks.filter((t) => !t.completed).length;
  els.oceanAddBtn.title = `${ocean.name}: ${openTasks} open tasks`;
}

function openResetOceanModal() {
  const ocean = getActiveOcean();
  if (!ocean) return;
  oceanToReset = ocean.id;
  const msg = document.getElementById("ocean-reset-message");
  msg.textContent = `Reset ocean "${ocean.name}"? This will remove all tasks from this ocean.`;
  els.oceanResetModal.classList.remove("hidden");
  els.oceanResetConfirmBtn.focus();
}

function closeResetOceanModal() {
  els.oceanResetModal.classList.add("hidden");
  oceanToReset = null;
}

function resetActiveOcean() {
  if (!oceanToReset) return;
  const ocean = state.oceans.find((o) => o.id === oceanToReset);
  if (!ocean) return;

  ocean.tasks = [];
  saveState();
  render();
  closeResetOceanModal();

  if (els.themeAlert) {
    els.themeAlert.textContent = `Ocean "${ocean.name}" has been reset.`;
    els.themeAlert.classList.remove("hidden");
    setTimeout(() => els.themeAlert.classList.add("hidden"), 2200);
  }
}

function render() {
  const ocean = getActiveOcean();
  renderOceanList();
  if (!ocean) return;
  renderStage();
}

function priorityLabel(priority) {
  if (priority === "high") return "High priority";
  if (priority === "medium") return "Medium priority";
  return "Low priority";
}

function modalFishSvg(priority) {
  if (priority === "high") {
    return "url(\"Screenshot_2026-03-30_222128-removebg-preview.png\")";
  }
  if (priority === "medium") {
    return "url(\"Screenshot_2026-03-30_222114-removebg-preview.png\")";
  }
  return "url(\"Screenshot_2026-03-30_222122-removebg-preview.png\")";
}

function openTaskModal(taskId) {
  const ocean = getActiveOcean();
  if (!ocean) return;
  const task = ocean.tasks.find((t) => t.id === taskId && !t.completed);
  if (!task) return;

  selectedTaskId = task.id;
  els.modalTaskTitle.textContent = task.title;
  els.modalTaskPriority.textContent = priorityLabel(task.priority);
  els.modalFish.style.backgroundImage = modalFishSvg(task.priority);
  els.taskModal.classList.remove("hidden");
}

function closeTaskModal() {
  selectedTaskId = null;
  els.taskModal.classList.add("hidden");
}

function openOceanNameModal(mode) {
  oceanModalMode = mode;
  const ocean = getActiveOcean();
  const isRename = mode === "rename";
  els.oceanNameTitle.textContent = isRename ? "Rename ocean" : "Add ocean";
  els.oceanNameInput.value = isRename && ocean ? ocean.name : "";
  els.oceanNameModal.classList.remove("hidden");
  setTimeout(() => els.oceanNameInput.focus(), 0);
}

function closeOceanNameModal() {
  els.oceanNameModal.classList.add("hidden");
  els.oceanNameForm.reset();
}

function openDeleteOceanModal(oceanId) {
  const ocean = state.oceans.find(o => o.id === oceanId);
  if (!ocean) return;
  oceanToDelete = oceanId;
  els.oceanDeleteMessage.textContent = `Are you sure you want to delete "${ocean.name}" and all its tasks? This action cannot be undone.`;
  els.oceanDeleteModal.classList.remove("hidden");
  els.oceanDeleteConfirmBtn.focus();
}

function closeDeleteOceanModal() {
  els.oceanDeleteModal.classList.add("hidden");
  oceanToDelete = null;
}

function applyTheme() {
  document.documentElement.classList.remove("theme-light", "theme-dark");
  const theme = state.settings.theme || "light";
  document.documentElement.classList.add(`theme-${theme}`);
}

if (els.speedInput) {
  els.speedInput.addEventListener("input", (event) => {
    els.speedValue.textContent = Number(event.target.value).toFixed(2);
  });
}
if (els.sizeInput) {
  els.sizeInput.addEventListener("input", (event) => {
    els.sizeValue.textContent = Number(event.target.value).toFixed(2);
  });
}

function updateThemeToggle() {
  if (!els.themeToggle) return;
  const currentTheme = state.settings.theme || "light";
  els.themeToggle.checked = currentTheme === "dark";
  els.themeToggleLabel.textContent = currentTheme === "dark" ? "Dark" : "Light";
}

els.themeToggle.addEventListener("change", () => {
  state.settings.theme = els.themeToggle.checked ? "dark" : "light";
  updateThemeToggle();
  saveState();
  applyTheme();
});


function showThemeAlert(message) {
  clearTimeout(alertTimer);
  els.themeAlert.textContent = message;
  els.themeAlert.classList.remove("hidden");
  alertTimer = setTimeout(() => {
    els.themeAlert.classList.add("hidden");
  }, 2200);
}

function flashFieldError(input) {
  input.classList.add("field-error");
  setTimeout(() => input.classList.remove("field-error"), 900);
  input.focus();
}

function submitOceanName(event) {
  event.preventDefault();
  const name = els.oceanNameInput.value.trim();
  if (!name) {
    showThemeAlert("Please name this ocean before saving.");
    flashFieldError(els.oceanNameInput);
    return;
  }

  if (oceanModalMode === "rename") {
    const ocean = getActiveOcean();
    if (!ocean) return;
    ocean.name = name;
  } else {
    const ocean = createOcean(name);
    state.oceans.push(ocean);
    state.activeOceanId = ocean.id;
  }

  saveState();
  render();
  closeOceanNameModal();
}

function completeTask(taskId, fishEl) {
  const ocean = getActiveOcean();
  if (!ocean) return;
  const task = ocean.tasks.find((t) => t.id === taskId);
  if (!task || task.completed) return;

  task.completed = true;

  // Snapshot fish position before tick() moves it
  const fishRect = fishEl.getBoundingClientRect();
  const stageRect = els.stage.getBoundingClientRect();
  const fishCenterX = fishRect.left - stageRect.left + fishRect.width / 2;
  const fishCenterY = fishRect.top - stageRect.top + fishRect.height / 2;

  // Lock fish in place - remove from tick loop by nulling el
  task.el = null;
  fishEl.style.cssText += `
    position: absolute;
    left: ${fishCenterX - fishRect.width / 2}px;
    top: ${fishCenterY - fishRect.height / 2}px;
    transform: none;
    pointer-events: none;
    transition: none;
  `;

  // Build a line + hook container
  const hookWrap = document.createElement("div");
  hookWrap.style.cssText = `
    position: absolute;
    left: ${fishCenterX - 50}px;
    top: 0px;
    width: 100px;
    z-index: 50;
    pointer-events: none;
    display: flex;
    flex-direction: column;
    align-items: center;
  `;

  // Hook image only - no line

  const hookImg = document.createElement("img");
  hookImg.src = "hook.png";
  hookImg.style.cssText = `
    width: 220px;
    height: 220px;
    object-fit: contain;
    mix-blend-mode: screen;
    margin-top: -2px;
  `;

  hookWrap.appendChild(hookImg);
  els.stage.appendChild(hookWrap);

  // Phase 1: hook drops down to fish (700ms)
  const dropHeight = fishCenterY + 10;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      hookWrap.style.transition = "top 0.7s cubic-bezier(0.4, 0, 0.6, 1)";
      hookWrap.style.top = `${fishCenterY - 60}px`;
    });
  });

  // Phase 2: hook grabs fish, reel everything up
  setTimeout(() => {
    const reelDuration = 800;
    hookWrap.style.transition = `top ${reelDuration}ms cubic-bezier(0.4, 0, 0.2, 1)`;
    fishEl.style.transition = `top ${reelDuration}ms cubic-bezier(0.4, 0, 0.2, 1), opacity 0.35s ease ${reelDuration * 0.6}ms`;

    hookWrap.style.top = `-${dropHeight + 80}px`;
    fishEl.style.top = `-${fishRect.height + 40}px`;
    fishEl.style.opacity = "0";
  }, 750);

  // Phase 3: cleanup
  setTimeout(() => {
    hookWrap.remove();
    saveState();
    render();
  }, 1700);
}

function completeSelectedTask() {
  if (!selectedTaskId) return;
  const fishEl = els.stage.querySelector(`[data-task-id="${selectedTaskId}"]`);
  if (!fishEl) return;
  completeTask(selectedTaskId, fishEl);
  closeTaskModal();
}

function handleOceanAdd() {
  openOceanNameModal("add");
}

function handleOceanRename() {
  const ocean = getActiveOcean();
  if (!ocean || ocean.name === "General") return;
  openOceanNameModal("rename");
}

function handleOceanDelete() {
  if (!oceanToDelete) return;
  const ocean = state.oceans.find(o => o.id === oceanToDelete);
  if (!ocean || ocean.name === "General") return;
  state.oceans = state.oceans.filter((o) => o.id !== oceanToDelete);
  if (state.oceans.length === 0) {
    const fallback = createOcean("New Ocean");
    state.oceans.push(fallback);
    state.activeOceanId = fallback.id;
  } else if (state.activeOceanId === oceanToDelete) {
    state.activeOceanId = state.oceans[0].id;
  }
  saveState();
  render();
  closeDeleteOceanModal();
}

function handleTaskAdd(event) {
  event.preventDefault();
  const ocean = getActiveOcean();
  if (!ocean) return;
  const title = els.taskTitleInput.value.trim();
  if (!title) {
    showThemeAlert("Write a task first so we can turn it into a fish.");
    flashFieldError(els.taskTitleInput);
    return;
  }

  const priority = els.taskPriorityInput.value;
  ocean.tasks.push(createTask(title, priority));
  els.taskTitleInput.value = "";
  saveState();
  renderStage();
}

function setTaskPriorityUI(value) {
  els.taskPriorityInput.value = value;
  const segment = document.querySelector(".priority-segment");
  if (!segment) return;
  segment.querySelectorAll(".priority-segment-btn").forEach((btn) => {
    const on = btn.dataset.priority === value;
    btn.classList.toggle("is-active", on);
    btn.setAttribute("aria-checked", on ? "true" : "false");
  });
}

function bindPrioritySegment() {
  const segment = document.querySelector(".priority-segment");
  if (!segment) return;
  const order = ["high", "medium", "low"];
  segment.querySelectorAll(".priority-segment-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      setTaskPriorityUI(btn.dataset.priority);
    });
    btn.addEventListener("keydown", (event) => {
      const idx = order.indexOf(btn.dataset.priority);
      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        event.preventDefault();
        const next = order[Math.min(order.length - 1, idx + 1)];
        setTaskPriorityUI(next);
        segment.querySelector(`[data-priority="${next}"]`)?.focus();
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        event.preventDefault();
        const prev = order[Math.max(0, idx - 1)];
        setTaskPriorityUI(prev);
        segment.querySelector(`[data-priority="${prev}"]`)?.focus();
      }
    });
  });
}

function bindEvents() {
  els.oceanAddBtn.addEventListener("click", handleOceanAdd);
  els.taskForm.addEventListener("submit", handleTaskAdd);
  bindPrioritySegment();
  els.modalCompleteBtn.addEventListener("click", completeSelectedTask);
  els.modalCancelBtn.addEventListener("click", closeTaskModal);
  els.modalCloseBtn.addEventListener("click", closeTaskModal);
  els.oceanNameForm.addEventListener("submit", submitOceanName);
  els.oceanNameCancelBtn.addEventListener("click", closeOceanNameModal);
  els.oceanNameCloseBtn.addEventListener("click", closeOceanNameModal);
  els.taskModal.addEventListener("click", (event) => {
    if (event.target === els.taskModal) closeTaskModal();
  });
  els.oceanNameModal.addEventListener("click", (event) => {
    if (event.target === els.oceanNameModal) closeOceanNameModal();
  });
  els.oceanDeleteConfirmBtn.addEventListener("click", handleOceanDelete);
  els.oceanDeleteCancelBtn.addEventListener("click", closeDeleteOceanModal);
  els.oceanDeleteCloseBtn.addEventListener("click", closeDeleteOceanModal);
  els.oceanDeleteModal.addEventListener("click", (event) => {
    if (event.target === els.oceanDeleteModal) closeDeleteOceanModal();
  });

  if (els.oceanResetBtn) {
    els.oceanResetBtn.addEventListener("click", openResetOceanModal);
  }
  els.oceanResetConfirmBtn.addEventListener("click", resetActiveOcean);
  els.oceanResetCancelBtn.addEventListener("click", closeResetOceanModal);
  els.oceanResetCloseBtn.addEventListener("click", closeResetOceanModal);
  els.oceanResetModal.addEventListener("click", (event) => {
    if (event.target === els.oceanResetModal) closeResetOceanModal();
  });

  window.addEventListener("resize", () => {
    const ocean = getActiveOcean();
    if (!ocean) return;
    const w = Math.max(els.stage.clientWidth, 420);
    const h = Math.max(els.stage.clientHeight, 320);
    for (const task of ocean.tasks) {
      task.x = Math.min(Math.max(task.x, 10), w - 130);
      task.y = Math.min(Math.max(task.y, 10), h - 80);
    }
  });

  // Quick manage actions without extra UI clutter.
  els.oceanList.addEventListener("dblclick", handleOceanRename);
}

function tick() {
  const ocean = getActiveOcean();
  if (ocean) {
    const boundsW = Math.max(els.stage.clientWidth, 420);
    const boundsH = Math.max(els.stage.clientHeight, 320);
    const fishTasks = filteredAndSortedTasks(ocean.tasks);

    for (const task of fishTasks) {
      task.phase += 0.08;
      task.x += task.vx;
      task.y += task.vy + Math.sin(task.phase) * 0.28;

      const waveBottom = 288;
      if (task.x < 0 || task.x > boundsW - 210) task.vx *= -1;
      if (task.y < waveBottom || task.y > boundsH - 130) task.vy *= -1;

      task.x = Math.max(0, Math.min(boundsW - 210, task.x));
      task.y = Math.max(waveBottom, Math.min(boundsH - 130, task.y));

      if (task.el) {
        const facingRight = task.vx >= 0;
        const wiggle = Math.sin(task.phase) * 4;
        const scaleX = facingRight ? -1 : 1;
        task.el.style.left = `${task.x}px`;
        task.el.style.top = `${task.y}px`;
        task.el.style.transform = `scaleX(${scaleX}) rotate(${wiggle}deg)`;
        if (facingRight) {
          task.el.classList.add('facing-left');
        } else {
          task.el.classList.remove('facing-left');
        }
      }
    }
  }

  animationFrame = requestAnimationFrame(tick);
}

function init() {
  ensureInitialData();
  bindEvents();
  applyTheme();
  updateThemeToggle();
  setTaskPriorityUI(els.taskPriorityInput.value || "medium");
  render();
  cancelAnimationFrame(animationFrame);
  animationFrame = requestAnimationFrame(tick);
}

init();
