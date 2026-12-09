/**
 * Google Apps Script project "v1.1 Admin Page Gmail" (church Google account).
 * Receives "Preview in Gmail" from admin/preview-send.html and creates a Gmail draft.
 * This file is a reference copy; the live code runs in Apps Script. After editing it there,
 * redeploy with Deploy > Manage deployments > Edit > Version: New version so the URL in
 * admin/gmail-draft-config.js stays the same.
 *
 * Fields posted by the admin page:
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

function doPost(event) {
  const activeUser = Session.getActiveUser().getEmail();

  if (activeUser !== ALLOWED_USER) {
    return HtmlService.createHtmlOutput("Unauthorized");
  }

  const draft = normalizeDraft(event.parameter);

  Gmail.Users.Drafts.create({
    message: {
      raw: buildRawMessage(draft)
    }
  }, "me");

  return HtmlService.createHtmlOutput(`
    <!doctype html>
    <html>
      <head>
        <meta charset="UTF-8">
      </head>
      <body>
        <p>Draft created.</p>
      </body>
    </html>
  `);
}

function normalizeDraft(params) {
  const to = cleanField(params.to);
  const bcc = cleanField(params.bcc || "");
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
  const htmlPart = [
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    draft.htmlBody
  ];

  // With an image: text | related(html + inline PNG). Without: text | html, as before.
  const richPart = draft.scheduleImage
    ? [
      `Content-Type: multipart/related; boundary="${relatedBoundary}"`,
      "",
      `--${relatedBoundary}`,
      ...htmlPart,
      "",
      `--${relatedBoundary}`,
      `Content-Type: image/png; name="${draft.scheduleImageName}"`,
      "Content-Transfer-Encoding: base64",
      `Content-ID: <${SCHEDULE_IMAGE_CID}>`,
      `Content-Disposition: inline; filename="${draft.scheduleImageName}"`,
      "",
      wrapBase64(draft.scheduleImage),
      "",
      `--${relatedBoundary}--`
    ]
    : htmlPart;

  const headers = [
    `To: ${draft.to}`,
    draft.bcc ? `Bcc: ${draft.bcc}` : "",
    `Subject: ${draft.subject}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${altBoundary}"`
  ].filter(Boolean).join("\r\n");
  const message = [
    headers,
    "",
    `--${altBoundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    draft.plainBody,
    "",
    `--${altBoundary}`,
    ...richPart,
    "",
    `--${altBoundary}--`
  ].join("\r\n");

  return Utilities.base64EncodeWebSafe(message).replace(/=+$/, "");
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
