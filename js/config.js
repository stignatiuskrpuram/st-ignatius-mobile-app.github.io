/* Deployment configuration — the only file that changes per deployment.
   apiBase: paste the Google Apps Script web-app URL here (it ends in /exec), between the quotes.
            While it is empty the app runs on the bundled data in /data and shows a "Preview" label.
   Everything else (church details, contacts, calendar, announcements) is managed in the admin portal. */
window.PC_CONFIG = {
  apiBase: "",
  appVersion: "1.6.1",
  timezone: "Asia/Kolkata",
  allowDateOverride: false
};
