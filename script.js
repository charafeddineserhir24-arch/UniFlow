/* ============================================================
   Smart Academic Kanban — JavaScript
   ============================================================ */

// ─── Constants ───────────────────────────────────────────────
const STORAGE_KEY = 'kanban_tasks';
const COLUMNS     = ['todo', 'doing', 'done'];
const PRIORITY_ORDER = { urgent: 0, important: 1, low: 2 };

// ─── State ───────────────────────────────────────────────────
/** @type {Array<{id:string, title:string, deadline:string, priority:string, column:string}>} */
let tasks = [];

// ─── Initialisation ──────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  loadFromStorage();
  renderBoard();
  setDefaultDeadline();
});

/** Pre-fill the deadline input to "now + 1 day" for convenience */
function setDefaultDeadline() {
  const input = document.getElementById('taskDeadline');
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  // Format: YYYY-MM-DDTHH:MM  (required by datetime-local)
  input.value = tomorrow.toISOString().slice(0, 16);
}

// ─── Storage ─────────────────────────────────────────────────
function saveToStorage() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function loadFromStorage() {
  const raw = localStorage.getItem(STORAGE_KEY);
  tasks = raw ? JSON.parse(raw) : [];
}

// ─── Add Task ────────────────────────────────────────────────
/**
 * Handles form submission: creates a new task and renders it.
 * @param {Event} event
 */
function addTask(event) {
  event.preventDefault();

  const title    = document.getElementById('taskTitle').value.trim();
  const deadline = document.getElementById('taskDeadline').value;
  const priority = document.getElementById('taskPriority').value;

  if (!title || !deadline || !priority) return;

  const task = {
    id:       generateId(),
    title,
    deadline,
    priority,
    column:   'todo'   // new tasks always start in "To Do"
  };

  tasks.push(task);
  saveToStorage();
  renderBoard();

  // Reset form (keep deadline default)
  document.getElementById('taskTitle').value    = '';
  document.getElementById('taskPriority').value = '';
  setDefaultDeadline();
}

/** Generates a simple unique ID */
function generateId() {
  return '_' + Math.random().toString(36).slice(2, 11);
}

// ─── Move / Delete ───────────────────────────────────────────
/**
 * Moves a task to a different column.
 * @param {string} id
 * @param {string} targetColumn  'todo' | 'doing' | 'done'
 */
function moveTask(id, targetColumn) {
  const task = tasks.find(t => t.id === id);
  if (task) {
    task.column = targetColumn;
    saveToStorage();
    renderBoard();
  }
}

/**
 * Permanently removes a task.
 * @param {string} id
 */
function deleteTask(id) {
  tasks = tasks.filter(t => t.id !== id);
  saveToStorage();
  renderBoard();
}

// ─── Smart Suggestion ────────────────────────────────────────
/**
 * Recommendation algorithm:
 *  1. Exclude tasks in "done"
 *  2. Sort by priority (urgent → important → low)
 *  3. Within same priority, sort by nearest deadline
 *  4. Return the first task
 */
function suggestTask() {
  const active = tasks.filter(t => t.column !== 'done');

  if (active.length === 0) {
    updateSuggestion('🎉 All tasks are done! Great job!');
    return;
  }

  const sorted = [...active].sort((a, b) => {
    // Primary sort: priority
    const pDiff = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
    if (pDiff !== 0) return pDiff;
    // Secondary sort: deadline (ascending)
    return new Date(a.deadline) - new Date(b.deadline);
  });

  const best = sorted[0];
  const deadlineStr = formatDeadline(best.deadline);
  const priorityLabel = capitalise(best.priority);

  updateSuggestion(
    `📌 "${best.title}" — ${priorityLabel} priority · Due ${deadlineStr}`
  );
}

/** Updates the suggestion text in the UI */
function updateSuggestion(text) {
  document.getElementById('suggestionText').textContent = text;
}

// ─── Render ──────────────────────────────────────────────────
/** Re-renders all three columns from the current tasks array */
function renderBoard() {
  COLUMNS.forEach(col => {
    const list      = document.getElementById(`list-${col}`);
    const countEl   = document.getElementById(`count-${col}`);
    const colTasks  = tasks.filter(t => t.column === col);

    countEl.textContent = colTasks.length;
    list.innerHTML = '';

    if (colTasks.length === 0) {
      list.innerHTML = `
        <div class="empty-state">
          <span class="empty-state-icon">${emptyIcon(col)}</span>
          No tasks here yet
        </div>`;
      return;
    }

    colTasks.forEach(task => {
      list.appendChild(createTaskCard(task));
    });
  });
}

/**
 * Builds a task card DOM element.
 * @param {object} task
 * @returns {HTMLElement}
 */
function createTaskCard(task) {
  const card = document.createElement('div');
  const isNear = isDeadlineNear(task.deadline);

  card.className = [
    'task-card',
    `priority-${task.priority}`,
    isNear && task.column !== 'done' ? 'deadline-alert' : ''
  ].join(' ').trim();

  card.dataset.id = task.id;

  // Build move buttons (exclude current column)
  const moveButtons = COLUMNS
    .filter(col => col !== task.column)
    .map(col => `
      <button class="btn-move" onclick="moveTask('${task.id}', '${col}')">
        → ${columnLabel(col)}
      </button>`)
    .join('');

  const deadlineClass = isNear && task.column !== 'done' ? 'near' : '';
  const deadlineNote  = isNear && task.column !== 'done' ? ' ⚠️ Due soon!' : '';

  card.innerHTML = `
    <div class="task-card-header">
      <span class="task-title">${escapeHtml(task.title)}</span>
      <span class="priority-badge ${task.priority}">${capitalise(task.priority)}</span>
    </div>
    <div class="task-deadline ${deadlineClass}">
      🕐 ${formatDeadline(task.deadline)}${deadlineNote}
    </div>
    <div class="task-actions">
      ${moveButtons}
      <button class="btn-delete" onclick="deleteTask('${task.id}')">🗑 Delete</button>
    </div>
  `;

  return card;
}

// ─── Helpers ─────────────────────────────────────────────────
/**
 * Returns true if the deadline is within the next 24 hours (and not past).
 * @param {string} deadlineStr  ISO datetime string
 */
function isDeadlineNear(deadlineStr) {
  const now      = Date.now();
  const deadline = new Date(deadlineStr).getTime();
  const diff     = deadline - now;
  return diff > 0 && diff < 24 * 60 * 60 * 1000;
}

/**
 * Formats a datetime-local string into a readable format.
 * @param {string} deadlineStr
 * @returns {string}
 */
function formatDeadline(deadlineStr) {
  const date = new Date(deadlineStr);
  return date.toLocaleString(undefined, {
    month:  'short',
    day:    'numeric',
    hour:   '2-digit',
    minute: '2-digit'
  });
}

/** Human-readable column label */
function columnLabel(col) {
  return { todo: 'To Do', doing: 'Doing', done: 'Done' }[col] || col;
}

/** Empty state icon per column */
function emptyIcon(col) {
  return { todo: '📭', doing: '⏳', done: '🏆' }[col] || '📋';
}

/** Capitalises the first letter of a string */
function capitalise(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Escapes HTML special characters to prevent XSS.
 * @param {string} str
 * @returns {string}
 */
function escapeHtml(str) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
  return str.replace(/[&<>"']/g, ch => map[ch]);
}
