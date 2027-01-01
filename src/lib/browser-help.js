// @ts-check
/** @file The steps for letting a site send notifications again, for the browser in hand. */

/** @param {string} [agent] */
export function blockedSteps(agent = navigator.userAgent) {
  const apple = /iPhone|iPad|iPod/.test(agent);
  if (apple) return "On iPhone or iPad: open the Settings app, then Notifications, then Zephyrly, and turn on Allow Notifications.";
  if (/Edg\//.test(agent)) return "In Edge: press the lock beside the address, then Permissions for this site, set Notifications to Allow, and reload.";
  if (/Firefox\//.test(agent)) return "In Firefox: press the icon at the left of the address, clear “Send notifications: Blocked”, and reload.";
  if (/SamsungBrowser\//.test(agent)) return "In Samsung Internet: open its menu, then Settings, Sites and downloads, Notifications, and allow this site.";
  if (/Chrome\/|CriOS\//.test(agent)) return "In Chrome: press the icon at the left of the address, then Site settings, set Notifications to Allow, and reload.";
  if (/Safari\//.test(agent)) return "In Safari: open the Safari menu, then Settings, Websites, Notifications, set this site to Allow, and reload.";
  return "Open your browser's settings for this site, set Notifications to Allow, and reload.";
}
