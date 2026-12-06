#!/usr/bin/env node
// @ts-check
/**
 * Who is admin, and making someone one. An admin sees Settings → Server
 * (backups, speed). Run on the server, never exposed on the web:
 *
 *   docker compose exec taskflow node backend/scripts/make-admin.js                     everyone, with their role
 *   docker compose exec taskflow node backend/scripts/make-admin.js you@example.com     make that account admin
 *   docker compose exec taskflow node backend/scripts/make-admin.js --undo you@example.com   a regular user again
 *
 * The first account made by signing up is admin by itself; accounts that
 * came in by import are not, so a server filled by import has none until
 * this is run. It takes effect at once: no need to sign in again.
 */
import { backendConfig } from "../config.js";
import { createDatabase } from "../db.js";
import { listAdmins, setUserRole } from "../store.js";

const args = process.argv.slice(2);
const undo = args.includes("--undo");
const email = args.find((arg) => !arg.startsWith("--"));
const db = createDatabase(backendConfig);
const appId = backendConfig.appId;

try {
  if (!email) {
    const people = /** @type {{ email: string, role: string }[]} */ (
      db.prepare("SELECT email, role FROM users WHERE app_id = ? ORDER BY created_date").all(appId)
    );
    for (const person of people) console.log(`${person.role === "admin" ? "admin" : "     "}  ${person.email}`);
    if (people.length === 0) console.log("No accounts yet. The first person to sign up becomes admin.");
    else if (listAdmins(db, appId).length === 0) console.log("Nobody is admin. Make one: node backend/scripts/make-admin.js you@example.com");
  } else {
    const changed = setUserRole(db, { appId, email, role: undo ? "user" : "admin" });
    if (!changed) {
      console.error(`No account with the email "${email}". Run this with no email to see them all.`);
      process.exitCode = 1;
    } else if (changed.was === changed.role) {
      console.log(`${changed.email} was already ${changed.role === "admin" ? "an admin" : "a regular user"}.`);
    } else {
      console.log(
        changed.role === "admin"
          ? `${changed.email} is now an admin: Settings → Server shows for them at once.`
          : `${changed.email} is a regular user again.`
      );
      if (changed.role === "user" && listAdmins(db, appId).length === 0) console.log("Nobody is admin now.");
    }
  }
} finally {
  db.close();
}
