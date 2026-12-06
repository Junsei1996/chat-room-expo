import { LANGUAGES, isLanguageCode, type AdInput, type AdminAd, type AdPlacement, type LanguageCode } from "@chatflow/shared";
import { useState, type FormEvent } from "react";

import { adminApi } from "../api";
import { ListState, PageHeader, useAction } from "../components/ui";
import { formatDate, useResource } from "../lib";

const PLACEMENTS: Record<AdPlacement, string> = {
  "rooms-banner": "Banner on the Rooms tab",
  "launch-dialog": "Dialog when the app opens",
};

/** Where an ad is in its life, from its dates and switch. */
function adState(ad: AdminAd) {
  const now = Date.now();
  if (!ad.active) return "Paused";
  if (new Date(ad.startsAt).getTime() > now) return "Scheduled";
  if (new Date(ad.endsAt).getTime() < now) return "Ended";
  return "Live";
}

function clickRate(ad: AdminAd) {
  return ad.stats.impressions ? `${((ad.stats.clicks / ad.stats.impressions) * 100).toFixed(1)}%` : "–";
}

export function Ads({ adsOn }: { adsOn: boolean | null }) {
  const list = useResource(() => adminApi.ads(), []);
  const [editing, setEditing] = useState<AdminAd | "new" | null>(null);
  const { busy, run } = useAction();

  return (
    <>
      <PageHeader
        title="Ads"
        description="Ads you sell directly. Members only see ads that are live and target one of their languages."
        actions={
          <button type="button" className="button button-primary" onClick={() => setEditing("new")}>
            New ad
          </button>
        }
      />
      {adsOn === false ? (
        <div className="notice">
          <p>
            Ads are switched off for everyone, so none of these are showing. Turn them on in <a href="#/settings">Settings</a>.
          </p>
        </div>
      ) : null}

      {editing ? (
        <AdForm
          key={editing === "new" ? "new" : editing.id}
          ad={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            list.reload();
          }}
        />
      ) : null}

        <div className="table-wrap">
          <ListState loading={list.loading} error={list.error} empty={!list.data?.length} emptyText="No ads yet. Create one to sell your first spot." onRetry={list.reload} />
          {list.data?.length ? (
            <table>
              <thead>
                <tr>
                  <th scope="col">Ad</th>
                  <th scope="col">Runs</th>
                  <th scope="col">State</th>
                  <th scope="col" className="num">
                    Views
                  </th>
                  <th scope="col" className="num">
                    Taps
                  </th>
                  <th scope="col" className="num">
                    Tap rate
                  </th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((ad) => (
                  <tr key={ad.id} className={ad.active ? undefined : "inactive"}>
                    <td>
                      <strong>{ad.title}</strong>
                      <div className="muted small">
                        {ad.advertiser}. {PLACEMENTS[ad.placement]}.
                      </div>
                    </td>
                    <td className="small nowrap">
                      {formatDate(ad.startsAt)}
                      <br />
                      to {formatDate(ad.endsAt)}
                    </td>
                    <td>
                      <span className={`badge badge-${adState(ad).toLowerCase()}`}>{adState(ad)}</span>
                    </td>
                    <td className="num">{ad.stats.impressions}</td>
                    <td className="num">{ad.stats.clicks}</td>
                    <td className="num">{clickRate(ad)}</td>
                    <td>
                      <div className="row-actions">
                      <button type="button" className="button" onClick={() => setEditing(ad)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className="button"
                        disabled={!!busy}
                        onClick={() => run(ad.id, () => adminApi.updateAd(ad.id, { active: !ad.active }), ad.active ? "Ad paused" : "Ad resumed", list.reload)}
                      >
                        {ad.active ? "Pause" : "Resume"}
                      </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </div>
    </>
  );
}

/** `datetime-local` wants local time without a zone. */
function toLocalInput(iso: string) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function blankAd(): AdInput {
  const start = new Date();
  const end = new Date(Date.now() + 30 * 86400_000);
  return {
    placement: "rooms-banner",
    advertiser: "",
    title: "",
    body: null,
    imageUrl: "",
    ctaText: "",
    clickUrl: "",
    targetLanguages: [],
    startsAt: start.toISOString(),
    endsAt: end.toISOString(),
    priority: 0,
    maxImpressionsPerDayPerUser: null,
    active: true,
  };
}

/** The editable fields of an existing ad. */
function toInput(ad: AdminAd): AdInput {
  return {
    placement: ad.placement,
    advertiser: ad.advertiser,
    title: ad.title,
    body: ad.body,
    imageUrl: ad.imageUrl,
    ctaText: ad.ctaText,
    clickUrl: ad.clickUrl,
    targetLanguages: ad.targetLanguages.filter(isLanguageCode),
    startsAt: ad.startsAt,
    endsAt: ad.endsAt,
    priority: ad.priority,
    maxImpressionsPerDayPerUser: ad.maxImpressionsPerDayPerUser,
    active: ad.active,
  };
}

function AdForm({ ad, onClose, onSaved }: { ad: AdminAd | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<AdInput>(() => (ad ? toInput(ad) : blankAd()));
  const { busy, run } = useAction();
  const set = <K extends keyof AdInput>(key: K, value: AdInput[K]) => setForm((current) => ({ ...current, [key]: value }));

  const toggleLanguage = (code: LanguageCode) =>
    set(
      "targetLanguages",
      form.targetLanguages.includes(code) ? form.targetLanguages.filter((item) => item !== code) : [...form.targetLanguages, code],
    );

  const save = (event: FormEvent) => {
    event.preventDefault();
    const input = { ...form, body: form.body?.trim() || null };
    run("save", () => (ad ? adminApi.updateAd(ad.id, input) : adminApi.createAd(input)), ad ? "Ad saved" : "Ad created", onSaved);
  };

  return (
    <section className="panel panel-wide" aria-label={ad ? "Edit ad" : "New ad"}>
      <form onSubmit={save} className="form">
        <div className="panel-head">
          <h2>{ad ? "Edit ad" : "New ad"}</h2>
          <button type="button" className="button" onClick={onClose}>
            Cancel
          </button>
        </div>
        <label>
          Where it shows
          <select value={form.placement} onChange={(e) => set("placement", e.target.value as AdPlacement)}>
            {Object.entries(PLACEMENTS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Advertiser
          <input value={form.advertiser} onChange={(e) => set("advertiser", e.target.value)} maxLength={80} required />
        </label>
        <label>
          Title
          <input value={form.title} onChange={(e) => set("title", e.target.value)} maxLength={80} required />
        </label>
        <label>
          Text (optional)
          <textarea value={form.body ?? ""} onChange={(e) => set("body", e.target.value)} maxLength={200} rows={2} />
        </label>
        <label>
          Image URL (https)
          <input type="url" value={form.imageUrl} onChange={(e) => set("imageUrl", e.target.value)} pattern="https://.*" required />
        </label>
        {form.imageUrl.startsWith("https://") ? <img className="ad-preview" src={form.imageUrl} alt="Ad image preview" /> : null}
        <div className="form-row">
          <label>
            Button text
            <input value={form.ctaText} onChange={(e) => set("ctaText", e.target.value)} maxLength={30} required />
          </label>
          <label>
            Link (https)
            <input type="url" value={form.clickUrl} onChange={(e) => set("clickUrl", e.target.value)} pattern="https://.*" required />
          </label>
        </div>
        <div className="form-row">
          <label>
            Starts
            <input
              type="datetime-local"
              value={toLocalInput(form.startsAt)}
              onChange={(e) => e.target.value && set("startsAt", new Date(e.target.value).toISOString())}
              required
            />
          </label>
          <label>
            Ends
            <input
              type="datetime-local"
              value={toLocalInput(form.endsAt)}
              onChange={(e) => e.target.value && set("endsAt", new Date(e.target.value).toISOString())}
              required
            />
          </label>
        </div>
        <div className="form-row">
          <label>
            Priority (0–100, higher wins)
            <input type="number" min={0} max={100} value={form.priority} onChange={(e) => set("priority", Number(e.target.value))} />
          </label>
          {form.placement === "launch-dialog" ? (
            <label>
              Max views per member per day
              <input
                type="number"
                min={1}
                max={20}
                value={form.maxImpressionsPerDayPerUser ?? ""}
                placeholder="Once per launch"
                onChange={(e) => set("maxImpressionsPerDayPerUser", e.target.value ? Number(e.target.value) : null)}
              />
            </label>
          ) : null}
        </div>
        <fieldset>
          <legend>Show to members who speak or learn (none selected means everyone)</legend>
          <div className="checks">
            {LANGUAGES.map((language) => (
              <label key={language.code} className="check">
                <input
                  type="checkbox"
                  checked={form.targetLanguages.includes(language.code)}
                  onChange={() => toggleLanguage(language.code)}
                />
                {language.name}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="check">
          <input type="checkbox" checked={form.active} onChange={(e) => set("active", e.target.checked)} />
          Active (uncheck to pause)
        </label>
        <button type="submit" className="button button-primary" disabled={!!busy}>
          {ad ? "Save ad" : "Create ad"}
        </button>
      </form>
    </section>
  );
}
