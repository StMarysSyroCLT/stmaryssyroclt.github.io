(function () {
  // Refuse to work inside another site's frame: a page could show the admin pages invisibly
  // and trick clicks onto them. Hidden content can't be clicked.
  if (window.top !== window.self) {
    document.documentElement.style.display = "none";
    return;
  }

  const config = window.churchAdminFirebase || { enabled: false };
  const authProvider = window.churchAdminAuthProvider;

  // After sign-in, go back to the admin page asked for, but only to an admin page here:
  // a link must not be able to send someone to another site after they sign in.
  // Pages are addressed without ".html" (GitHub Pages serves contacts.html at /admin/contacts).
  function getRedirectTarget() {
    const target = (new URLSearchParams(window.location.search).get("redirect") || "").replace(/\.html$/i, "");
    return /^[a-z0-9-]+$/i.test(target) && target.toLowerCase() !== "index"
      ? target
      : "new-announcement";
  }

  async function hasActiveSession() {
    if (config.enabled && authProvider?.getCurrentUser) {
      return Boolean(await authProvider.getCurrentUser());
    }

    return false;
  }

  function redirectToLogin() {
    const currentPage = window.location.pathname.split("/").pop().replace(/\.html$/i, "") || "new-announcement";
    window.location.replace(`./?redirect=${encodeURIComponent(currentPage)}`);
  }

  function showAuthMessage(message) {
    const messageNode = document.querySelector("[data-auth-message]");

    if (messageNode) {
      messageNode.textContent = message;
    }
  }

  async function signIn() {
    if (config.enabled) {
      if (!authProvider?.signIn) {
        throw new Error("Firebase Auth is not initialized yet.");
      }

      await authProvider.signIn();
      return;
    }

    throw new Error("Firebase Auth is required for admin sign in.");
  }

  async function signOut() {
    // The DL / Contacts page keeps the parish list in this browser for a day; don't leave it behind.
    try {
      window.localStorage.removeItem("churchAdminDlMembers");
      window.sessionStorage.removeItem("churchAdminDlMembers");
    } catch {
      // Storage blocked: nothing was saved.
    }

    if (config.enabled && authProvider?.signOut) {
      await authProvider.signOut();
    }

  }

  async function initLoginForm() {
    const form = document.querySelector("[data-login-form]");

    if (!form) {
      return;
    }

    if (await hasActiveSession()) {
      window.location.replace(getRedirectTarget());
      return;
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      showAuthMessage("");

      try {
        await signIn();
        window.location.replace(getRedirectTarget());
      } catch (error) {
        showAuthMessage(error.message || "Sign in failed.");
      }
    });
  }

  function initSignOutLinks() {
    document.querySelectorAll("[data-sign-out]").forEach((link) => {
      link.addEventListener("click", async (event) => {
        event.preventDefault();
        await signOut();
        window.location.replace(link.href);
      });
    });
  }

  async function guardProtectedPage() {
    if (!document.body.dataset.requiresAuth) {
      return;
    }

    if (!(await hasActiveSession())) {
      redirectToLogin();
    }
  }

  guardProtectedPage();
  initLoginForm();
  initSignOutLinks();
})();
