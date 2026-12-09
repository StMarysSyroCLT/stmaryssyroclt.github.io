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

  window.churchAdminGmailScript = { post: postToGmailScript };
})();
