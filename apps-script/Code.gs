/**
 * Google Apps Script project "v1.1 Admin Page Gmail" (church Google account).
 * Sends the weekly email for admin/preview-send.html, and lists, adds and removes people in
 * the DL-StMarysCLT contact group for admin/contacts.html.
 * This file is a reference copy; the live code runs in Apps Script. After editing it there,
 * redeploy with Deploy > Manage deployments > Edit > Version: New version so the URL in
 * admin/gmail-draft-config.js stays the same.
 *
 * Needs the Gmail API and People API advanced services (Services > + in the editor), and the
 * scopes listed in appsscript.json (see the reference copy next to this file).
 *
 * Security: replies go only to ALLOWED_ORIGINS, and every action that changes something needs
 * the session key from action=session (see below).
 *
 * Fields posted by the admin page:
 *   token               session key, required for everything except session/groupCount/listGroup
 *   action              "session", "draft" (default), "send", "groupCount", "listGroup",
 *                       "addMember" (name, email), "updateMember" (id, name, email)
 *                       or "removeMember" (id)
 *   includeContactGroup "yes" to Bcc everyone in CONTACT_GROUP_NAME (send only)
 *   to, bcc, subject, plainBody
 *   htmlBody            email with the schedule as an HTML table (used when there is no image)
 *   imageHtmlBody       email with <img src="cid:scheduleImage"> in place of the table
 *   scheduleImage       the schedule PNG, base64-encoded
 *   scheduleImageName   file name for that PNG
 */
const ALLOWED_USER = "secretary@stmarysyroclt.org";
const DRAFTS_URL = "https://mail.google.com/mail/u/5/#drafts";
const MAX_FIELD_LENGTH = 100000;
const MAX_IMAGE_BASE64_LENGTH = 10000000;
const SCHEDULE_IMAGE_CID = "scheduleImage";
// Google Contacts label (in the secretary account) whose members are Bcc'd on Send Email.
const CONTACT_GROUP_NAME = "DL-StMarysCLT";

// Security: the script only answers pages on these sites. Any website could post to this
// script while the secretary is signed in to Google; replies go only to these origins, so other
// sites can't read them. To test the admin pages locally (serve-local.py), add
// "http://localhost:8000" here and redeploy, then take it out again.
const ALLOWED_ORIGINS = [
  "https://stmarysyroclt.org",
  "https://www.stmarysyroclt.org",
  "https://stmaryssyroclt.github.io"
];
// Actions that only read. Everything else (send, draft, add/edit/remove contacts) changes
// something and must carry the session key, which only the allowed sites can read.
const READ_ACTIONS = ["session", "groupCount", "listGroup"];
const SESSION_KEY_NAME = "adminSessionKey";
const SESSION_KEY_SECONDS = 21600; // 6 hours, the longest Apps Script's cache keeps anything

// action=draft (default): create a Gmail draft to review.
// action=send: send the email straight away. Use this when the email has the schedule image:
// Gmail's own editor drops inline images from API-created drafts when Send is pressed there.
// action=groupCount: report how many addresses the contact group has, before sending.
// action=session: hand the admin page the session key it needs for any change.
function doPost(event) {
  const activeUser = Session.getActiveUser().getEmail();

  if (activeUser !== ALLOWED_USER) {
    return resultPage("unauthorized", "Unauthorized");
  }

  const requested = String(event.parameter.action || "draft");

  if (requested === "session") {
    return resultPage("session", "Ready.", { token: getSessionKey(true) });
  }

  if (READ_ACTIONS.indexOf(requested) === -1 && !isValidSessionKey(event.parameter.token)) {
    // Nothing was changed. The admin page gets a new key and tries again.
    return resultPage("badToken", "Session expired. Try again.");
  }

  const contactAction = handleContactAction(event.parameter);

  if (contactAction) {
    return contactAction;
  }

  if (event.parameter.action === "groupCount") {
    try {
      const count = getContactGroupEmails().length;
      return resultPage("count", `${CONTACT_GROUP_NAME}: ${count} addresses.`, { count, group: CONTACT_GROUP_NAME });
    } catch (error) {
      return resultPage("error", error.message);
    }
  }

  const action = event.parameter.action === "send" ? "send" : "draft";

  try {
    const draft = normalizeDraft(event.parameter);

    if (action === "send" && event.parameter.includeContactGroup === "yes") {
      draft.bcc = uniqueAddresses(draft.bcc.concat(getContactGroupEmails()));
    }

    const raw = buildRawMessage(draft);

    if (action === "send") {
      Gmail.Users.Messages.send({ raw }, "me");
      return resultPage("sent", "Email sent.");
    }

    Gmail.Users.Drafts.create({ message: { raw } }, "me");
    return resultPage("drafted", "Draft created.");
  } catch (error) {
    return resultPage("error", `Could not ${action === "send" ? "send the email" : "create the draft"}: ${error.message}`);
  }
}

// Opening the web app link in a browser tab runs this. Google asks for any permissions the
// script still needs (it can't ask inside the admin page's hidden frame), then this page
// shows whether the contact group can be read.
function doGet() {
  const activeUser = Session.getActiveUser().getEmail();
  const escape = (value) => String(value).replace(/[<>&"]/g, "");
  let message;

  if (activeUser !== ALLOWED_USER) {
    message = `Signed in as ${escape(activeUser || "an unknown account")}. This tool only works for ${ALLOWED_USER}.`;
  } else {
    try {
      message = `Permissions OK. ${CONTACT_GROUP_NAME}: ${getContactGroupEmails().length} addresses.`;
    } catch (error) {
      message = `Error: ${escape(error.message)}`;
    }
  }

  return HtmlService.createHtmlOutput(`<p style="font:16px Arial,sans-serif;padding:24px;">${message}</p>`);
}

// A random key kept in the secretary's own script cache. Pages on ALLOWED_ORIGINS get it with
// action=session; other sites can ask too but never see the reply.
function getSessionKey(create) {
  const cache = CacheService.getUserCache();
  let key = cache.get(SESSION_KEY_NAME);

  if (!key && create) {
    key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "");
  }

  if (key) {
    cache.put(SESSION_KEY_NAME, key, SESSION_KEY_SECONDS);
  }

  return key;
}

function isValidSessionKey(value) {
  const key = getSessionKey(false);
  return Boolean(key && typeof value === "string" && value === key);
}

// Shows the message and tells the admin page (which posted the form) how it went.
// ALLOWALL lets this page load inside the admin page's hidden frame; Google blocks that by default.
// The reply is posted only to ALLOWED_ORIGINS: the browser drops it for any other site.
function resultPage(status, message, extra) {
  const payload = JSON.stringify(Object.assign({ source: "stmarys-gmail", status, message }, extra || {}));
  const origins = JSON.stringify(ALLOWED_ORIGINS);

  return HtmlService.createHtmlOutput(`
    <!doctype html>
    <html>
      <head>
        <meta charset="UTF-8">
      </head>
      <body>
        <p>${message.replace(/[<>&]/g, "")}</p>
        <script>
          ${origins}.forEach(function (origin) {
            window.top.postMessage(${payload.replace(/</g, "\\u003c")}, origin);
          });
        </script>
      </body>
    </html>
  `).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function normalizeDraft(params) {
  const to = cleanField(params.to);
  const bcc = uniqueAddresses(splitAddresses(cleanField(params.bcc || "")));
  const subject = cleanField(params.subject);
  const plainBody = cleanField(params.plainBody);
  const scheduleImage = cleanImage(params.scheduleImage);
  const imageHtmlBody = String(params.imageHtmlBody || "").slice(0, MAX_FIELD_LENGTH);
  const useImage = Boolean(scheduleImage && imageHtmlBody);
  const htmlBody = useImage
    ? imageHtmlBody
    : String(params.htmlBody || "").slice(0, MAX_FIELD_LENGTH);

  if (!to || !subject || !plainBody || !htmlBody) {
    throw new Error("Missing required draft fields.");
  }

  if (!/^Weekly Schedule \(/.test(subject)) {
    throw new Error("Invalid subject.");
  }

  return {
    to,
    bcc,
    subject,
    plainBody,
    htmlBody,
    scheduleImage: useImage ? scheduleImage : "",
    scheduleImageName: cleanFileName(params.scheduleImageName)
  };
}

function buildRawMessage(draft) {
  const altBoundary = `stmarys_alt_${Date.now()}`;
  const relatedBoundary = `stmarys_rel_${Date.now()}`;
  const headers = [
    `To: ${draft.to}`,
    draft.bcc.length ? `Bcc: ${draft.bcc.join(",\r\n ")}` : "",
    `Subject: ${draft.subject}`,
    "MIME-Version: 1.0"
  ].filter(Boolean);
  let htmlBody = draft.htmlBody;
  let imageId = "";

  if (draft.scheduleImage) {
    // Same ID style and X-Attachment-Id header Gmail uses for its own inline images.
    // (Gmail's editor still drops the image if the draft is sent from Gmail; use action=send.)
    imageId = `ii_${Utilities.getUuid().replace(/-/g, "").slice(0, 16)}`;
    htmlBody = htmlBody.split(`cid:${SCHEDULE_IMAGE_CID}`).join(`cid:${imageId}`);
  }

  const alternativePart = [
    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
    "",
    `--${altBoundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    draft.plainBody,
    "",
    `--${altBoundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    htmlBody,
    "",
    `--${altBoundary}--`
  ];

  // With an image (same layout Gmail uses): related(alternative(text, html), PNG).
  // Without: alternative(text, html), as before.
  const body = imageId
    ? [
      `Content-Type: multipart/related; boundary="${relatedBoundary}"`,
      "",
      `--${relatedBoundary}`,
      ...alternativePart,
      "",
      `--${relatedBoundary}`,
      `Content-Type: image/png; name="${draft.scheduleImageName}"`,
      `Content-Disposition: inline; filename="${draft.scheduleImageName}"`,
      "Content-Transfer-Encoding: base64",
      `Content-ID: <${imageId}>`,
      `X-Attachment-Id: ${imageId}`,
      "",
      wrapBase64(draft.scheduleImage),
      "",
      `--${relatedBoundary}--`
    ]
    : alternativePart;

  const message = [
    headers.join("\r\n"),
    ...body
  ].join("\r\n");

  return Utilities.base64EncodeWebSafe(message).replace(/=+$/, "");
}

// Email addresses of everyone in the CONTACT_GROUP_NAME contact label, via the People API.
// DL / Contacts page: list, add, edit and remove people in the contact group. Returns null for
// other actions. Removing only takes someone off the label: the contact stays in Google Contacts.
// Editing changes the contact itself, so the new name and email show everywhere in Google Contacts.
function handleContactAction(params) {
  const action = params.action;

  if (["listGroup", "addMember", "updateMember", "removeMember"].indexOf(action) === -1) {
    return null;
  }

  try {
    const group = getContactGroup();

    if (action === "listGroup") {
      const members = getContactGroupMembers(group);
      return resultPage("members", `${CONTACT_GROUP_NAME}: ${members.length} people.`, { group: CONTACT_GROUP_NAME, members });
    }

    if (action === "addMember") {
      const email = String(params.email || "").trim();
      const name = cleanField(params.name || "").slice(0, 200);

      if (uniqueAddresses([email]).length !== 1) {
        throw new Error("That email address doesn't look right.");
      }

      const members = getContactGroupMembers(group);

      if (members.some((member) => member.email.toLowerCase() === email.toLowerCase())) {
        throw new Error(`${email} is already in ${CONTACT_GROUP_NAME}.`);
      }

      const existing = findContactByEmail(email);
      let member;

      if (existing) {
        People.ContactGroups.Members.modify({ resourceNamesToAdd: [existing.resourceName] }, group.resourceName);
        member = toMember(existing);
      } else {
        const created = People.People.createContact({
          names: name ? [{ unstructuredName: name }] : [],
          emailAddresses: [{ value: email }],
          memberships: [{ contactGroupMembership: { contactGroupResourceName: group.resourceName } }]
        });
        member = toMember(created);
      }

      return resultPage("added", `Added ${member.email} to ${CONTACT_GROUP_NAME}.`, { member });
    }

    // updateMember and removeMember: only people currently in the group.
    const id = String(params.id || "");
    const memberIds = People.ContactGroups.get(group.resourceName, { maxMembers: 5000 }).memberResourceNames || [];

    if (memberIds.indexOf(id) === -1) {
      throw new Error(`That person is no longer in ${CONTACT_GROUP_NAME}.`);
    }

    if (action === "updateMember") {
      const member = updateMember(group, id, cleanField(params.name || "").slice(0, 200), String(params.email || "").trim());
      return resultPage("updated", `Saved ${member.email}.`, { member });
    }

    People.ContactGroups.Members.modify({ resourceNamesToRemove: [id] }, group.resourceName);
    return resultPage("removed", `Removed from ${CONTACT_GROUP_NAME}.`, { id });
  } catch (error) {
    return resultPage("error", error.message);
  }
}

// Changes the contact's name and its primary email (other addresses are kept).
function updateMember(group, id, name, email) {
  if (uniqueAddresses([email]).length !== 1) {
    throw new Error("That email address doesn't look right.");
  }

  const duplicate = getContactGroupMembers(group)
    .find((member) => member.id !== id && member.email.toLowerCase() === email.toLowerCase());

  if (duplicate) {
    throw new Error(`${email} is already in ${CONTACT_GROUP_NAME}${duplicate.name ? ` (${duplicate.name})` : ""}.`);
  }

  const person = People.People.get(id, { personFields: "names,emailAddresses" });
  const addresses = person.emailAddresses || [];
  const primaryIndex = Math.max(0, addresses.findIndex((address) => address.metadata?.primary));
  // The edited address goes first, which makes it the main one; the others are kept after it.
  const emailAddresses = [{ value: email, type: addresses[primaryIndex]?.type }]
    .concat(addresses
      .filter((address, index) => index !== primaryIndex && address.value.toLowerCase() !== email.toLowerCase())
      .map((address) => ({ value: address.value, type: address.type })));

  const updated = People.People.updateContact({
    etag: person.etag,
    names: name ? [{ unstructuredName: name }] : [],
    emailAddresses
  }, id, { updatePersonFields: "names,emailAddresses", personFields: "names,emailAddresses" });

  // Report the values just saved: Google can take a moment to fill in display names.
  return { id: updated.resourceName || id, name, email };
}

function getContactGroup() {
  let groups = [];
  let pageToken;

  do {
    const page = People.ContactGroups.list({ pageSize: 1000, pageToken });
    groups = groups.concat(page.contactGroups || []);
    pageToken = page.nextPageToken;
  } while (pageToken);

  const group = groups.find((item) => item.name === CONTACT_GROUP_NAME || item.formattedName === CONTACT_GROUP_NAME);

  if (!group) {
    throw new Error(`Contact group "${CONTACT_GROUP_NAME}" was not found in ${ALLOWED_USER}'s Google Contacts.`);
  }

  return group;
}

// Everyone in the group with an email address: [{ id, name, email }], sorted by name.
function getContactGroupMembers(group) {
  const memberIds = People.ContactGroups.get((group || getContactGroup()).resourceName, { maxMembers: 5000 }).memberResourceNames || [];
  const members = [];

  // getBatchGet takes at most 200 contacts per call.
  for (let start = 0; start < memberIds.length; start += 200) {
    const batch = People.People.getBatchGet({
      resourceNames: memberIds.slice(start, start + 200),
      personFields: "names,emailAddresses"
    });

    (batch.responses || []).forEach((response) => {
      if (response.person) {
        const member = toMember(response.person);

        if (member.email) {
          members.push(member);
        }
      }
    });
  }

  return members.sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email, "en", { sensitivity: "base" }));
}

function toMember(person) {
  const addresses = person.emailAddresses || [];
  const primary = addresses.find((address) => address.metadata?.primary) || addresses[0];
  const names = person.names || [];
  const name = (names.find((item) => item.metadata?.primary) || names[0])?.displayName
    || names[0]?.unstructuredName || "";

  return { id: person.resourceName, name, email: primary?.value || "" };
}

// An existing contact with exactly this email, so adding someone doesn't create a duplicate.
function findContactByEmail(email) {
  // Google's contact search needs a warm-up request before it returns fresh results.
  People.People.searchContacts({ query: "", readMask: "emailAddresses" });

  const results = People.People.searchContacts({ query: email, readMask: "names,emailAddresses", pageSize: 30 }).results || [];
  const match = results.find((result) => (result.person?.emailAddresses || [])
    .some((address) => String(address.value).toLowerCase() === email.toLowerCase()));

  return match ? match.person : null;
}

function getContactGroupEmails() {
  return uniqueAddresses(getContactGroupMembers().map((member) => member.email));
}

// Run once from the editor (select testContactGroup > Run) to grant contacts access and
// check the group: the log shows how many addresses it found.
function testContactGroup() {
  Logger.log(`${CONTACT_GROUP_NAME}: ${getContactGroupEmails().length} addresses`);
}

function splitAddresses(value) {
  return String(value || "").split(/[,;\s]+/).filter(Boolean);
}

// Valid-looking addresses only, without duplicates (case-insensitive), in their original order.
function uniqueAddresses(addresses) {
  const seen = {};

  return addresses
    .map((address) => String(address).trim())
    .filter((address) => /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(address))
    .filter((address) => {
      const key = address.toLowerCase();

      if (seen[key]) {
        return false;
      }

      seen[key] = true;
      return true;
    });
}

function cleanField(value) {
  return String(value || "").trim().slice(0, MAX_FIELD_LENGTH);
}

// Returns the PNG as base64, or "" if it is missing, too large or not a PNG.
function cleanImage(value) {
  const base64 = String(value || "").replace(/\s+/g, "");

  if (!base64 || base64.length > MAX_IMAGE_BASE64_LENGTH || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    return "";
  }

  // Every PNG file starts with these bytes once decoded.
  return base64.indexOf("iVBORw0KGgo") === 0 ? base64 : "";
}

function cleanFileName(value) {
  const name = String(value || "").replace(/[^\w\s().-]/g, "").replace(/\s+/g, " ").trim();

  return name || "Weekly Schedule.png";
}

function wrapBase64(base64) {
  return base64.match(/.{1,76}/g).join("\r\n");
}
