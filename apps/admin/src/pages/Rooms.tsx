import type { AdminRoom, RoomPrivacy } from "@chatflow/shared";
import { useState, type FormEvent } from "react";

import { adminApi } from "../api";
import { ListState, LoadMore, PageHeader, useAction } from "../components/ui";
import { formatDate, languagePair, usePaged } from "../lib";

export function Rooms() {
  const [search, setSearch] = useState("");
  const [state, setState] = useState("all");
  const [query, setQuery] = useState({ search: "", state: "all" });
  const [editing, setEditing] = useState<AdminRoom | null>(null);
  const list = usePaged((cursor) => adminApi.rooms(query.search, query.state, cursor), [query]);
  const { busy, run } = useAction();

  return (
    <>
      <PageHeader
        title="Rooms"
        description="Rename rooms, mark sponsored rooms, or close them. Closed rooms disappear from lists and become read-only for their members."
      />
      <form
        className="filters"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery({ search: search.trim(), state });
        }}
      >
        <label>
          Name or code
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label>
          Show
          <select value={state} onChange={(e) => setState(e.target.value)}>
            <option value="all">All rooms</option>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
          </select>
        </label>
        <button type="submit" className="button">
          Search
        </button>
      </form>

      <div className="split">
        <div className="table-wrap">
          <ListState loading={list.loading} error={list.error} empty={!list.items.length} emptyText="No rooms match." onRetry={list.reload} />
          {list.items.length ? (
            <table>
              <thead>
                <tr>
                  <th scope="col">Room</th>
                  <th scope="col">Languages</th>
                  <th scope="col" className="num">
                    Members
                  </th>
                  <th scope="col" className="num">
                    Messages
                  </th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.items.map((room) => (
                  <tr key={room.id} className={room.closedAt ? "inactive" : undefined}>
                    <td>
                      <strong dir="auto">{room.name}</strong>
                      {room.sponsor ? (
                        <div className="small">
                          Sponsored by <span dir="auto">{room.sponsor.name}</span>
                          <span className="muted">
                            {" "}
                            · {room.sponsorClicks} {room.sponsorClicks === 1 ? "tap" : "taps"}
                          </span>
                        </div>
                      ) : null}
                      <div className="muted small">
                        {room.privacy}, code {room.code}, created {formatDate(room.createdAt)}
                        {room.closedAt ? `. Closed ${formatDate(room.closedAt)}` : ""}
                      </div>
                    </td>
                    <td>{languagePair(room.baseLanguage, room.targetLanguage)}</td>
                    <td className="num">{room.members}</td>
                    <td className="num">{room.messageCount}</td>
                    <td>
                      <div className="row-actions">
                      <button type="button" className="button" onClick={() => setEditing(room)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className={`button${room.closedAt ? "" : " button-danger"}`}
                        disabled={!!busy}
                        onClick={() => {
                          if (!room.closedAt && !window.confirm(`Close “${room.name}”? Members can still read it, but nobody can post.`)) return;
                          run(room.id, () => adminApi.setRoomClosed(room.id, !room.closedAt), room.closedAt ? "Room reopened" : "Room closed", list.reload);
                        }}
                      >
                        {room.closedAt ? "Reopen" : "Close"}
                      </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
          <LoadMore hasMore={list.hasMore} loading={list.loading} onClick={list.loadMore} />
        </div>
        {editing ? (
          <RoomEditor
            key={editing.id}
            room={editing}
            onClose={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              list.reload();
            }}
          />
        ) : null}
      </div>
    </>
  );
}

function RoomEditor({ room, onClose, onSaved }: { room: AdminRoom; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(room.name);
  const [description, setDescription] = useState(room.description);
  const [privacy, setPrivacy] = useState<RoomPrivacy>(room.privacy);
  const [aiHostEnabled, setAiHostEnabled] = useState(room.aiHostEnabled ?? true);
  const [sponsored, setSponsored] = useState(!!room.sponsor);
  const [sponsorName, setSponsorName] = useState(room.sponsor?.name ?? "");
  const [sponsorUrl, setSponsorUrl] = useState(room.sponsor?.url ?? "");
  const { busy, run } = useAction();

  const save = (event: FormEvent) => {
    event.preventDefault();
    const sponsor = sponsored ? { name: sponsorName.trim(), url: sponsorUrl.trim() } : null;
    run("save", () => adminApi.updateRoom(room.id, { name, description, privacy, sponsor, aiHostEnabled }), "Room saved", onSaved);
  };

  return (
    <aside className="panel" aria-label="Edit room">
      <form onSubmit={save} className="form">
        <div className="panel-head">
          <h2>Edit room</h2>
          <button type="button" className="button" onClick={onClose}>
            Cancel
          </button>
        </div>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required dir="auto" />
        </label>
        <label>
          Description
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} rows={3} required dir="auto" />
        </label>
        <label>
          Who can join
          <select value={privacy} onChange={(e) => setPrivacy(e.target.value as RoomPrivacy)}>
            <option value="Public">Public: anyone can find it</option>
            <option value="Private">Private: code only</option>
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={aiHostEnabled} onChange={(e) => setAiHostEnabled(e.target.checked)} />
          <span>
            AI host may post here <span className="muted small">Only while the AI host is on in Settings.</span>
          </span>
        </label>
        <fieldset>
          <legend>Sponsor</legend>
          <label className="check">
            <input type="checkbox" checked={sponsored} onChange={(e) => setSponsored(e.target.checked)} />
            <span>
              Sponsored room{" "}
              <span className="muted small">Members see a “Sponsored” label with the partner’s name and link.</span>
            </span>
          </label>
          {sponsored ? (
            <>
              <label>
                Partner name
                <input value={sponsorName} onChange={(e) => setSponsorName(e.target.value)} maxLength={60} required dir="auto" />
              </label>
              <label>
                Partner link
                <input
                  type="url"
                  value={sponsorUrl}
                  onChange={(e) => setSponsorUrl(e.target.value)}
                  pattern="https://.*"
                  placeholder="https://"
                  required
                />
              </label>
              {room.sponsor ? (
                <p className="muted small">
                  {room.sponsorClicks} {room.sponsorClicks === 1 ? "tap" : "taps"} on the link so far (each member counts once an hour).
                </p>
              ) : null}
            </>
          ) : null}
        </fieldset>
        <button type="submit" className="button button-primary" disabled={!!busy}>
          Save room
        </button>
      </form>
    </aside>
  );
}
