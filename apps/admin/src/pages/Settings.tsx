import {
  AI_HOST_QUIET_HOURS_RANGE,
  AI_QUOTA_RANGE,
  MODERATION_POLICY_RANGES,
  type AiQuotas,
  type AppSettings,
  type ModerationPolicy,
} from "@chatflow/shared";
import { useEffect, useState, type FormEvent } from "react";

import { adminApi } from "../api";
import { ListState, PageHeader, useAction } from "../components/ui";
import { useResource } from "../lib";

const FEATURES: { key: keyof AppSettings["features"]; label: string; hint: string }[] = [
  { key: "imageMessages", label: "Photo messages", hint: "Members can send photos in rooms." },
  { key: "aiTranslate", label: "Translate", hint: "Long-press a message to translate it into your own language." },
  { key: "aiCorrect", label: "Check before sending", hint: "A button in the message field corrects a draft and explains why." },
  { key: "aiExplain", label: "Explain a message", hint: "Grammar, vocabulary and idioms in a message, explained in your own language." },
];

type PolicyField = { key: keyof ModerationPolicy; label: string; unit: string };

/** The strike ladder, then spam and report limits. Ranges come from the shared MODERATION_POLICY_RANGES. */
const STRIKE_FIELDS: PolicyField[][] = [
  [
    { key: "muteAt", label: "Mute at", unit: "active strikes" },
    { key: "muteHours", label: "Mute for", unit: "hours" },
  ],
  [
    { key: "suspendAt", label: "Suspend at", unit: "active strikes" },
    { key: "suspendDays", label: "Suspend for", unit: "days" },
  ],
  [
    { key: "strikeLimit", label: "Suspend until reviewed at", unit: "active strikes" },
    { key: "strikeExpiryDays", label: "Strikes expire after", unit: "days" },
  ],
];

const LIMIT_FIELDS: PolicyField[][] = [
  [
    { key: "messagesPerWindow", label: "Messages allowed", unit: "per member" },
    { key: "rateWindowSeconds", label: "In a window of", unit: "seconds" },
  ],
  [
    { key: "hideAtReports", label: "Hide a message at", unit: "reports" },
    { key: "reportsPerHour", label: "Reports per member", unit: "per hour" },
  ],
  [{ key: "newAccountDays", label: "No links or photos for new accounts", unit: "days" }],
];

const QUOTA_FIELDS: { key: keyof AiQuotas; label: string }[] = [
  { key: "translate", label: "Translations" },
  { key: "explain", label: "Explanations" },
  { key: "correct", label: "Checks before sending" },
];

/** Problems the api would refuse, so they show before saving. */
function policyProblems(policy: ModerationPolicy, quotas: AiQuotas, quietHours: number) {
  const problems: string[] = [];
  for (const field of QUOTA_FIELDS) {
    const value = quotas[field.key];
    if (!Number.isInteger(value) || value < AI_QUOTA_RANGE[0] || value > AI_QUOTA_RANGE[1]) {
      problems.push(`${field.label} per day: use a whole number from ${AI_QUOTA_RANGE[0]} to ${AI_QUOTA_RANGE[1]}.`);
    }
  }
  if (!Number.isInteger(quietHours) || quietHours < AI_HOST_QUIET_HOURS_RANGE[0] || quietHours > AI_HOST_QUIET_HOURS_RANGE[1]) {
    problems.push(`AI host quiet hours: use a whole number from ${AI_HOST_QUIET_HOURS_RANGE[0]} to ${AI_HOST_QUIET_HOURS_RANGE[1]}.`);
  }
  for (const row of [...STRIKE_FIELDS, ...LIMIT_FIELDS]) {
    for (const field of row) {
      const [min, max] = MODERATION_POLICY_RANGES[field.key];
      const value = policy[field.key];
      if (!Number.isInteger(value) || value < min || value > max) {
        problems.push(`${field.label}: use a whole number from ${min} to ${max}.`);
      }
    }
  }
  if (!(policy.muteAt < policy.suspendAt && policy.suspendAt < policy.strikeLimit)) {
    problems.push("Strike steps must go up: mute, then suspend, then suspend until reviewed.");
  }
  return problems;
}

/** Everything served to the app by /api/meta. Apps pick changes up on their next launch or return to the foreground. */
export function Settings({ onSaved }: { onSaved: () => void }) {
  const loaded = useResource(() => adminApi.settings(), []);
  const [form, setForm] = useState<AppSettings | null>(null);
  const { busy, run } = useAction();

  useEffect(() => {
    if (loaded.data) setForm(loaded.data);
  }, [loaded.data]);

  if (!form) {
    return (
      <>
        <PageHeader title="Settings" />
        <ListState loading={loaded.loading} error={loaded.error} empty emptyText="" onRetry={loaded.reload} />
      </>
    );
  }

  const policy = form.moderationPolicy;
  const problems = policyProblems(policy, form.aiQuotas, form.aiHost.quietHours);
  const toNumber = (value: string) => (value === "" ? Number.NaN : Number(value));
  const setPolicy = (key: keyof ModerationPolicy, value: string) =>
    setForm({ ...form, moderationPolicy: { ...policy, [key]: value === "" ? Number.NaN : Number(value) } });

  const policyRows = (rows: PolicyField[][]) =>
    rows.map((row) => (
      <div key={row[0].key} className="form-row">
        {row.map((field) => {
          const [min, max] = MODERATION_POLICY_RANGES[field.key];
          return (
            <label key={field.key}>
              {field.label}
              <span className="unit-input">
                <input
                  type="number"
                  min={min}
                  max={max}
                  step={1}
                  value={Number.isNaN(policy[field.key]) ? "" : policy[field.key]}
                  onChange={(e) => setPolicy(field.key, e.target.value)}
                  required
                />
                <span className="muted small">{field.unit}</span>
              </span>
            </label>
          );
        })}
      </div>
    ));

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (problems.length) return;
    if (form.maintenance.enabled && !window.confirm("Turn on maintenance? Every member sees the maintenance screen until you turn it off.")) return;
    run("save", () => adminApi.saveSettings(form), "Settings saved. Apps update on their next launch.", () => {
      loaded.reload();
      onSaved();
    });
  };

  return (
    <>
      <PageHeader title="Settings" description="Apps pick these up when they next open or come back to the foreground." />
      <form className="form settings" onSubmit={save}>
        <fieldset>
          <legend>Ads</legend>
          <label className="check">
            <input type="checkbox" checked={form.showAds} onChange={(e) => setForm({ ...form, showAds: e.target.checked })} />
            Show ads (switch off to hide every ad at once)
          </label>
        </fieldset>

        <fieldset>
          <legend>Maintenance</legend>
          <label className="check">
            <input
              type="checkbox"
              checked={form.maintenance.enabled}
              onChange={(e) => setForm({ ...form, maintenance: { ...form.maintenance, enabled: e.target.checked } })}
            />
            Show the maintenance screen instead of the app
          </label>
          <label>
            Message (optional, replaces the default text)
            <input
              value={form.maintenance.message ?? ""}
              onChange={(e) => setForm({ ...form, maintenance: { ...form.maintenance, message: e.target.value || null } })}
              maxLength={200}
            />
          </label>
        </fieldset>

        <fieldset>
          <legend>App version</legend>
          <label>
            Minimum version (older apps must update)
            <input
              value={form.minSupportedVersion}
              onChange={(e) => setForm({ ...form, minSupportedVersion: e.target.value })}
              pattern="\d+(\.\d+){0,2}"
              required
            />
          </label>
          <div className="form-row">
            <label>
              App Store link
              <input
                type="url"
                value={form.updateUrl.ios ?? ""}
                pattern="https://.*"
                onChange={(e) => setForm({ ...form, updateUrl: { ...form.updateUrl, ios: e.target.value || null } })}
              />
            </label>
            <label>
              Google Play link
              <input
                type="url"
                value={form.updateUrl.android ?? ""}
                pattern="https://.*"
                onChange={(e) => setForm({ ...form, updateUrl: { ...form.updateUrl, android: e.target.value || null } })}
              />
            </label>
          </div>
        </fieldset>

        <fieldset>
          <legend>Features</legend>
          {FEATURES.map((feature) => (
            <label key={feature.key} className="check">
              <input
                type="checkbox"
                checked={form.features[feature.key]}
                onChange={(e) => setForm({ ...form, features: { ...form.features, [feature.key]: e.target.checked } })}
              />
              <span>
                {feature.label} <span className="muted small">{feature.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <fieldset>
          <legend>AI limits per member per day</legend>
          <p className="muted small">
            Only requests that call the AI count. A translation or explanation someone already asked for comes from the
            cache and is free. Set 0 to stop new requests without switching the feature off.
          </p>
          <div className="form-row">
            {QUOTA_FIELDS.map((field) => (
              <label key={field.key}>
                {field.label}
                <span className="unit-input">
                  <input
                    type="number"
                    min={AI_QUOTA_RANGE[0]}
                    max={AI_QUOTA_RANGE[1]}
                    step={1}
                    value={Number.isNaN(form.aiQuotas[field.key]) ? "" : form.aiQuotas[field.key]}
                    onChange={(e) =>
                      setForm({ ...form, aiQuotas: { ...form.aiQuotas, [field.key]: toNumber(e.target.value) } })
                    }
                    required
                  />
                  <span className="muted small">per day</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>AI host</legend>
          <label className="check">
            <input
              type="checkbox"
              checked={form.aiHost.enabled}
              onChange={(e) => setForm({ ...form, aiHost: { ...form.aiHost, enabled: e.target.checked } })}
            />
            <span>
              Post conversation starters in quiet rooms{" "}
              <span className="muted small">
                As “ChatFlow host”, labeled as AI. At most once a day per room, only in rooms someone used in the last 14
                days. Switch it off for single rooms on the Rooms page.
              </span>
            </span>
          </label>
          <label>
            Room counts as quiet after
            <span className="unit-input">
              <input
                type="number"
                min={AI_HOST_QUIET_HOURS_RANGE[0]}
                max={AI_HOST_QUIET_HOURS_RANGE[1]}
                step={1}
                value={Number.isNaN(form.aiHost.quietHours) ? "" : form.aiHost.quietHours}
                onChange={(e) => setForm({ ...form, aiHost: { ...form.aiHost, quietHours: toNumber(e.target.value) } })}
                required
              />
              <span className="muted small">hours without messages</span>
            </span>
          </label>
        </fieldset>

        <fieldset>
          <legend>Strikes</legend>
          <p className="muted small">
            Each blocked message or upheld report adds a strike. Penalties apply when a member's active (unexpired,
            unrevoked) strikes reach each step. Changes apply to the next strike; current mutes and suspensions keep
            their end time.
          </p>
          {policyRows(STRIKE_FIELDS)}
        </fieldset>

        <fieldset>
          <legend>Spam and reports</legend>
          {policyRows(LIMIT_FIELDS)}
          <p className="muted small">
            Reports from members whose reports are mostly dismissed count for half, or not at all, toward hiding a
            message. Their reports still reach the Reports queue.
          </p>
        </fieldset>

        {problems.length ? (
          <ul className="form-error" role="alert">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        ) : null}

        <button type="submit" className="button button-primary" disabled={!!busy || problems.length > 0}>
          Save settings
        </button>
      </form>
    </>
  );
}
