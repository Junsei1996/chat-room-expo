import express from "express";
import fs from "fs";
import path from "path";
import { LEGAL } from "../config";
import { asyncHandler } from "../middleware/asyncHandler";
import { getModerationPolicy } from "../services/meta";

/** Public legal and support pages: /legal/privacy, /legal/terms, /legal/support. */
export const legalRouter = express.Router();

const LEGAL_DIR = path.resolve(__dirname, "..", "..", "legal");
const PAGES: Record<string, string> = { privacy: "Privacy Policy", terms: "Terms of Service", support: "Support" };

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

if (LEGAL.companyName.startsWith("[") || LEGAL.contactEmail.startsWith("[")) {
  console.warn("COMPANY_NAME / CONTACT_EMAIL are not set: the legal pages show placeholders.");
}

legalRouter.get("/:page", asyncHandler(async (req, res) => {
  const page = req.params.page;
  if (!PAGES[page]) return res.status(404).type("text/plain").send("Page not found");

  // The Terms quote the live strike limits, so they match what the app enforces.
  const policy = await getModerationPolicy();
  const fill = (template: string) =>
    template
      .replaceAll("{{MUTE_AT}}", String(policy.muteAt))
      .replaceAll("{{MUTE_HOURS}}", String(policy.muteHours))
      .replaceAll("{{SUSPEND_AT}}", String(policy.suspendAt))
      .replaceAll("{{SUSPEND_DAYS}}", String(policy.suspendDays))
      .replaceAll("{{STRIKE_LIMIT}}", String(policy.strikeLimit))
      .replaceAll("{{STRIKE_EXPIRY_DAYS}}", String(policy.strikeExpiryDays))
      .replaceAll("{{APP_NAME}}", escapeHtml(LEGAL.appName))
      .replaceAll("{{COMPANY_NAME}}", escapeHtml(LEGAL.companyName))
      .replaceAll("{{CONTACT_EMAIL}}", escapeHtml(LEGAL.contactEmail))
      .replaceAll("{{EFFECTIVE_DATE}}", escapeHtml(LEGAL.effectiveDate));

  const layout = fs.readFileSync(path.join(LEGAL_DIR, "_layout.html"), "utf8");
  const body = fs.readFileSync(path.join(LEGAL_DIR, `${page}.html`), "utf8");
  res.set("Cache-Control", "public, max-age=300");
  return res.type("html").send(fill(layout.replace("{{TITLE}}", PAGES[page]).replace("{{BODY}}", body)));
}));
