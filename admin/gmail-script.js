// Talks to the "v1.1 Admin Page Gmail" Apps Script (see admin/apps-script/) from any admin page.
(function () {
  // Posts the fields to the Apps Script in a hidden iframe. The script's reply page reports back
  // with postMessage; resolves with its reply ({ status, message, ... }), or status "unknown"
  // if nothing comes back.
  function postToGmailScript(endpoint, fields, timeoutMs) {
    return new Promise((resolve) => {
      const iframe = document.createElement("iframe");
      const form = document.createElement("form");
      let timer = null;

      function finish(result) {
        window.clearTimeout(timer);
        window.removeEventListener("message", onMessage);
        iframe.remove();
        resolve(result);
      }

      // Google serves the script's reply page in a frame nested inside our hidden frame, so the
      // reply comes from a descendant of it. Walking up .parent is allowed across origins.
      function isFromThisRequest(source) {
        let current = source;

        for (let depth = 0; current && depth < 5; depth += 1) {
          if (current === iframe.contentWindow) {
            return true;
          }

          if (current === current.parent) {
            return false;
          }

          current = current.parent;
        }

        return false;
      }

      function onMessage(event) {
        // Only this request's frame, so two requests at once can't pick up each other's reply.
        if (event.data?.source === "stmarys-gmail" && isFromThisRequest(event.source)) {
          finish({ ...event.data, message: event.data.message || "" });
        }
      }

      window.addEventListener("message", onMessage);
      timer = window.setTimeout(() => finish({ status: "unknown", message: "" }), timeoutMs);

      iframe.name = `gmail-script-${Date.now()}`;
      iframe.style.display = "none";
      document.body.appendChild(iframe);

      form.method = "POST";
      form.action = endpoint;
      form.target = iframe.name;
      form.style.display = "none";

      Object.entries(fields).forEach(([name, value]) => {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = name;
        input.value = value;
        form.appendChild(input);
      });

      document.body.appendChild(form);
      form.submit();
      form.remove();
    });
  }

  // Changes (send, draft, add/edit/remove contacts) need the script's session key. The script
  // only replies to the church site, so other websites can't get the key. Kept in memory only.
  const READ_ACTIONS = ["session", "groupCount", "listGroup"];
  let sessionKey = null;

  async function getSessionKey(endpoint) {
    const reply = await postToGmailScript(endpoint, { action: "session" }, 30000);

    if (reply.status === "session" && reply.token) {
      sessionKey = reply.token;
    }

    return reply;
  }

  async function post(endpoint, fields, timeoutMs) {
    if (READ_ACTIONS.includes(fields.action)) {
      return postToGmailScript(endpoint, fields, timeoutMs);
    }

    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (!sessionKey) {
        const reply = await getSessionKey(endpoint);

        if (!sessionKey) {
          // Not signed in as the secretary, no reply, etc.: report that instead.
          return reply;
        }
      }

      const result = await postToGmailScript(endpoint, { ...fields, token: sessionKey }, timeoutMs);

      if (result.status !== "badToken") {
        return result;
      }

      // The key expired (nothing was changed): get a new one and try once more.
      sessionKey = null;
    }

    return { status: "error", message: "Could not start a session with Gmail. Reload the page and try again." };
  }

  window.churchAdminGmailScript = { post };
})();
