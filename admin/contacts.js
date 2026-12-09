// DL / Contacts page: shows, adds and removes people in the DL-StMarysCLT contact group of the
// secretary account, through the "v1.1 Admin Page Gmail" Apps Script.
(function () {
  const endpoint = (window.churchAdminGmailDraft || {}).endpoint;
  const post = (fields, timeoutMs) => window.churchAdminGmailScript.post(endpoint, fields, timeoutMs);

  const elements = {
    title: document.querySelector("[data-contacts-title]"),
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

    elements.body.replaceChildren(...shown.map((member) => {
      const row = document.createElement("tr");
      const name = document.createElement("td");
      const email = document.createElement("td");
      const actions = document.createElement("td");
      const remove = document.createElement("button");

      name.textContent = member.name || "—";
      email.textContent = member.email;
      remove.type = "button";
      remove.className = "secondary-button small-button danger-button";
      remove.textContent = "Remove";
      remove.addEventListener("click", () => removeMember(member, remove));
      actions.className = "contacts-actions";
      actions.append(remove);
      row.append(name, email, actions);
      return row;
    }));

    elements.wrap.hidden = members.length === 0;
    updateTitle();

    if (members.length && !shown.length) {
      elements.status.textContent = `No one matches "${elements.search.value.trim()}".`;
    } else if (!members.length) {
      elements.status.textContent = `${groupName} is empty.`;
    } else {
      elements.status.textContent = "";
    }
  }

  async function loadMembers() {
    if (!endpoint) {
      elements.status.textContent = "Gmail endpoint is not configured.";
      return;
    }

    elements.refresh.disabled = true;
    elements.status.textContent = "Loading contacts...";

    try {
      const result = await post({ action: "listGroup" }, 45000);

      if (result.status !== "members") {
        elements.status.textContent = failureMessage(result, "No reply from Gmail. Try Refresh.");
        return;
      }

      groupName = result.group || groupName;
      members = result.members || [];
      renderMembers();
    } finally {
      elements.refresh.disabled = false;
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
        members = members.concat(result.member)
          .sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email, "en", { sensitivity: "base" }));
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
  elements.addForm.addEventListener("submit", addMember);

  loadMembers();
})();
