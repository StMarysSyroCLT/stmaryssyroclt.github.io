// DL / Contacts page: shows, adds, edits and removes people in the DL-StMarysCLT contact group of the
// secretary account, through the "v1.1 Admin Page Gmail" Apps Script.
(function () {
  const endpoint = (window.churchAdminGmailDraft || {}).endpoint;
  const post = (fields, timeoutMs) => window.churchAdminGmailScript.post(endpoint, fields, timeoutMs);

  const elements = {
    title: document.querySelector("[data-contacts-title]"),
    loaded: document.querySelector("[data-contacts-loaded]"),
    status: document.querySelector("[data-contacts-status]"),
    search: document.querySelector("[data-contacts-search]"),
    wrap: document.querySelector("[data-contacts-wrap]"),
    body: document.querySelector("[data-contacts-body]"),
    refresh: document.querySelector("[data-contacts-refresh]"),
    addForm: document.querySelector("[data-add-contact]"),
    addStatus: document.querySelector("[data-add-status]")
  };

  let groupName = "DL-StMarysCLT";
  let members = [];
  // The person being edited, and what's typed so far (kept if the list redraws while searching).
  let editing = null;
  // When the list was last fetched from Google.
  let loadedAt = 0;

  // Guard rails against needless requests to Google: a list fetched in the last day is reused
  // when coming back to this page (Refresh always fetches), and Refresh rests briefly after each
  // load. Saved in this browser until then; auth.js clears it on sign-out.
  const CACHE_KEY = "churchAdminDlMembers";
  const CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
  const REFRESH_COOLDOWN_MS = 5000;

  function saveCache() {
    try {
      window.localStorage.setItem(CACHE_KEY, JSON.stringify({ groupName, members, loadedAt }));
    } catch {
      // Storage full or blocked: the page still works, it just fetches every time.
    }
  }

  function readCache() {
    try {
      const cached = JSON.parse(window.localStorage.getItem(CACHE_KEY) || "null");
      const age = Date.now() - (cached?.loadedAt || 0);
      return cached && Array.isArray(cached.members) && age >= 0 && age < CACHE_MAX_AGE_MS ? cached : null;
    } catch {
      return null;
    }
  }

  function updateLoadedNote() {
    if (!loadedAt) {
      elements.loaded.textContent = "";
      return;
    }

    const minutes = Math.floor((Date.now() - loadedAt) / 60000);
    const age = minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} hr`;
    elements.loaded.textContent = minutes < 1
      ? "Loaded just now"
      : `Loaded ${age} ago · Refresh for the latest`;
  }

  const byName = (a, b) => (a.name || a.email).localeCompare(b.name || b.email, "en", { sensitivity: "base" });

  function failureMessage(result, fallback) {
    if (result.status === "unauthorized") {
      return "Sign in to Google as the secretary account in this browser.";
    }

    if (result.status === "error") {
      return result.message;
    }

    return fallback;
  }

  function updateTitle() {
    elements.title.textContent = `${groupName} · ${members.length} ${members.length === 1 ? "person" : "people"}`;
  }

  function renderMembers() {
    const query = elements.search.value.trim().toLowerCase();
    const shown = query
      ? members.filter((member) => `${member.name} ${member.email}`.toLowerCase().includes(query))
      : members;

    elements.body.replaceChildren(...shown.map((member) => (editing?.id === member.id
      ? getEditRow(member)
      : getMemberRow(member))));

    elements.wrap.hidden = members.length === 0;
    updateTitle();
    updateLoadedNote();
    saveCache();

    if (members.length && !shown.length) {
      elements.status.textContent = `No one matches "${elements.search.value.trim()}".`;
    } else if (!members.length) {
      elements.status.textContent = `${groupName} is empty.`;
    } else {
      elements.status.textContent = "";
    }
  }

  function makeButton(label, className, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    button.addEventListener("click", () => onClick(button));
    return button;
  }

  function getMemberRow(member) {
    const row = document.createElement("tr");
    const name = document.createElement("td");
    const email = document.createElement("td");
    const actions = document.createElement("td");

    name.textContent = member.name || "—";
    // On narrow screens a long address wraps at the @ rather than mid-word.
    const at = member.email.indexOf("@");
    email.append(at > 0 ? member.email.slice(0, at) : member.email);

    if (at > 0) {
      email.append(document.createElement("wbr"), member.email.slice(at));
    }

    actions.className = "contacts-actions";
    actions.append(
      makeButton("Edit", "secondary-button small-button", () => startEdit(member)),
      makeButton("Remove", "secondary-button small-button danger-button", (button) => removeMember(member, button))
    );
    row.append(name, email, actions);
    return row;
  }

  // The row turns into a small form: name, email, Save, Cancel.
  function getEditRow(member) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    const form = document.createElement("form");
    const status = document.createElement("p");

    row.className = "editing-row";
    cell.colSpan = 3;
    form.className = "edit-contact-form";
    form.innerHTML = `
      <label>Name <input name="name" autocomplete="off" placeholder="Optional"></label>
      <label>Email <input name="email" type="email" autocomplete="off" required></label>
      <div class="edit-contact-buttons">
        <button class="secondary-button small-button" type="button" data-cancel>Cancel</button>
        <button class="primary-button small-button" type="submit">Save</button>
      </div>
    `;
    form.elements.name.value = editing.name;
    form.elements.email.value = editing.email;
    form.addEventListener("input", () => {
      editing.name = form.elements.name.value;
      editing.email = form.elements.email.value;
    });
    form.querySelector("[data-cancel]").addEventListener("click", () => {
      editing = null;
      renderMembers();
    });
    form.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        editing = null;
        renderMembers();
      }
    });
    form.addEventListener("submit", (event) => saveEdit(event, member, form, status));
    status.className = "inline-message";
    status.textContent = editing.message || "";
    cell.append(form, status);
    row.append(cell);
    return row;
  }

  function startEdit(member) {
    editing = { id: member.id, name: member.name, email: member.email, message: "" };
    renderMembers();
    elements.body.querySelector(".editing-row input[name=name]")?.focus();
  }

  async function saveEdit(event, member, form, status) {
    event.preventDefault();

    const name = form.elements.name.value.trim();
    const email = form.elements.email.value.trim();

    if (name === member.name && email === member.email) {
      editing = null;
      renderMembers();
      return;
    }

    if (members.some((item) => item.id !== member.id && item.email.toLowerCase() === email.toLowerCase())) {
      status.textContent = `${email} is already in ${groupName}.`;
      return;
    }

    form.querySelectorAll("input, button").forEach((control) => {
      control.disabled = true;
    });
    status.textContent = "Saving...";

    const result = await post({ action: "updateMember", id: member.id, name, email }, 30000);

    if (result.status === "updated") {
      members = members.map((item) => (item.id === member.id ? result.member : item)).sort(byName);
      editing = null;
      renderMembers();
      elements.status.textContent = `Saved ${result.member.name || result.member.email}.`;
      return;
    }

    form.querySelectorAll("input, button").forEach((control) => {
      control.disabled = false;
    });
    editing.message = failureMessage(result, "No reply from Gmail. Click Refresh to check before trying again.");
    status.textContent = editing.message;
  }

  async function loadMembers() {
    if (!endpoint) {
      elements.status.textContent = "Gmail endpoint is not configured.";
      return;
    }

    elements.refresh.disabled = true;
    elements.status.textContent = "Loading contacts...";
    let loaded = false;

    try {
      const result = await post({ action: "listGroup" }, 45000);

      if (result.status !== "members") {
        elements.status.textContent = failureMessage(result, "No reply from Gmail. Try Refresh.");
        return;
      }

      groupName = result.group || groupName;
      members = result.members || [];
      loadedAt = Date.now();
      loaded = true;
      editing = null;
      renderMembers();
    } finally {
      // After a successful load Refresh rests a few seconds; after a failure it's ready at once.
      window.setTimeout(() => {
        elements.refresh.disabled = false;
      }, loaded ? REFRESH_COOLDOWN_MS : 0);
    }
  }

  async function removeMember(member, button) {
    const label = member.name ? `${member.name} (${member.email})` : member.email;

    if (!window.confirm(`Remove ${label} from ${groupName}?\n\nThey stop getting the weekly email. Their contact stays in Google Contacts.`)) {
      return;
    }

    button.disabled = true;
    button.textContent = "Removing...";

    const result = await post({ action: "removeMember", id: member.id }, 30000);

    if (result.status === "removed") {
      members = members.filter((item) => item.id !== member.id);

      if (editing?.id === member.id) {
        editing = null;
      }

      renderMembers();
      elements.status.textContent = `Removed ${label}.`;
      return;
    }

    button.disabled = false;
    button.textContent = "Remove";
    elements.status.textContent = failureMessage(result, "No reply from Gmail. Click Refresh to check before trying again.");
  }

  async function addMember(event) {
    event.preventDefault();

    const form = elements.addForm;
    const button = form.querySelector("button[type=submit]");
    const name = form.elements.name.value.trim();
    const email = form.elements.email.value.trim();

    if (!endpoint) {
      elements.addStatus.textContent = "Gmail endpoint is not configured.";
      return;
    }

    if (members.some((member) => member.email.toLowerCase() === email.toLowerCase())) {
      elements.addStatus.textContent = `${email} is already in ${groupName}.`;
      return;
    }

    button.disabled = true;
    elements.addStatus.textContent = "Adding...";

    try {
      const result = await post({ action: "addMember", name, email }, 30000);

      if (result.status === "added") {
        members = members.concat(result.member).sort(byName);
        renderMembers();
        form.reset();
        elements.addStatus.textContent = `Added ${result.member.email}.`;
        return;
      }

      elements.addStatus.textContent = failureMessage(result, "No reply from Gmail. Click Refresh to check before trying again.");
    } finally {
      button.disabled = false;
    }
  }

  elements.search.addEventListener("input", renderMembers);
  elements.refresh.addEventListener("click", loadMembers);
  window.setInterval(updateLoadedNote, 30000);
  elements.addForm.addEventListener("submit", addMember);

  const cached = readCache();

  if (cached) {
    groupName = cached.groupName || groupName;
    members = cached.members;
    loadedAt = cached.loadedAt;
    renderMembers();
  } else {
    loadMembers();
  }
})();
