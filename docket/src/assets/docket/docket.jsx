import { useState, useEffect, useMemo, useRef } from 'react';
import { Menu, Search, Plus, Pencil, Trash2, LogOut } from 'lucide-react';

/* ============================================================
   DOCKET — a task ledger (React version)

   Learning note: auth here is a lightweight display-name gate
   persisted via window.storage, not real authentication. CRUD
   and "real-time" (instant local updates) work the same way a
   real app would, just backed by this storage API instead of a
   REST API + database. See the comment block at the bottom of
   this file for how each piece maps onto a real backend
   (Express/FastAPI + JWT + Postgres + WebSockets).
   ============================================================ */

const STATUS = {
  open:     { label: 'Open',        cls: 'stamp-open' },
  progress: { label: 'In Progress', cls: 'stamp-progress' },
  closed:   { label: 'Closed',      cls: 'stamp-closed' },
};

const FILTERS = [
  ['all', 'All entries'],
  ['open', 'Open'],
  ['progress', 'In Progress'],
  ['closed', 'Closed'],
  ['urgent', 'Urgent'],
];

function uid() {
  return 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
function pad4(n) {
  return String(n).padStart(4, '0');
}
function fmtDate(iso) {
  if (!iso) return null;
  const d = new Date(iso + 'T00:00:00');
  if (isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
function isOverdue(iso, status) {
  if (!iso || status === 'closed') return false;
  return new Date(iso + 'T23:59:59').getTime() < Date.now();
}

/* ---------------- styles (scoped via a single <style> block) ---------------- */
const CSS = `
.dk{ font-family:'Source Serif 4', Georgia, serif; color:#242A24; }
.dk-mono{ font-family:'IBM Plex Mono', monospace; }
.dk *{ box-sizing:border-box; }

.dk-auth-wrap{
  min-height:100vh; display:flex; align-items:center; justify-content:center;
  background: repeating-linear-gradient(#EDEFE6, #EDEFE6 27px, #B9C2AE 28px);
  padding:24px;
}
.dk-auth-card{
  width:100%; max-width:380px; background:#F5F6EF; border:1px solid #8FA083;
  border-radius:3px; box-shadow:0 2px 10px rgba(32,36,31,0.08); padding:36px 32px 32px; position:relative;
}
.dk-auth-card::before{
  content:""; position:absolute; top:14px; left:14px; right:14px; bottom:14px;
  border:1px dashed #B9C2AE; pointer-events:none;
}
.dk-eyebrow{ font-size:11px; letter-spacing:.14em; text-transform:uppercase; color:#5B6459; margin-bottom:6px; }
.dk-auth-title{ font-size:30px; font-weight:600; margin:0 0 4px; letter-spacing:-0.01em; }
.dk-auth-sub{ color:#5B6459; font-size:14.5px; margin:0 0 26px; line-height:1.5; }
.dk-field-label{ font-size:10.5px; letter-spacing:.1em; text-transform:uppercase; color:#5B6459; display:block; margin-bottom:6px; }
.dk-input{
  width:100%; padding:11px 12px; border:1px solid #8FA083; background:#fff; border-radius:2px;
  font-size:15px; color:#242A24; margin-bottom:18px; font-family:'Source Serif 4', Georgia, serif;
}
.dk-input:focus{ outline:2px solid #39586B; outline-offset:1px; }
.dk-btn-primary{
  width:100%; padding:12px; background:#242A24; color:#F5F6EF; border:none; border-radius:2px;
  font-size:12.5px; letter-spacing:.08em; text-transform:uppercase; font-weight:600; cursor:pointer;
}
.dk-btn-primary:hover{ background:#3a4137; }
.dk-auth-foot{ margin-top:16px; font-size:12.5px; color:#5B6459; text-align:center; }
.dk-auth-error{
  background:#A93B2E1A; color:#A93B2E; border:1px solid #A93B2E; border-radius:2px;
  padding:9px 11px; font-size:13px; margin-bottom:16px;
}

.dk-shell{ display:flex; min-height:100vh; background:#EDEFE6; }
.dk-spine{
  width:230px; flex-shrink:0; background:#20241F; color:#D9DCCF; display:flex; flex-direction:column; padding:22px 18px;
}
.dk-brand{ display:flex; align-items:baseline; gap:8px; margin-bottom:2px; }
.dk-brand-mark{ width:9px; height:9px; background:#A93B2E; flex-shrink:0; margin-bottom:1px; }
.dk-brand-name{ font-size:20px; font-weight:600; letter-spacing:-0.01em; color:#fff; }
.dk-brand-sub{ font-size:10px; letter-spacing:.14em; color:#8B9482; text-transform:uppercase; margin:0 0 30px; }
.dk-user{ font-size:11.5px; color:#9AA391; padding-bottom:16px; margin-bottom:16px; border-bottom:1px solid #3A4137; }
.dk-user b{ color:#D9DCCF; font-weight:600; display:block; font-size:13.5px; margin-bottom:2px; font-family:'Source Serif 4',serif; }
.dk-nav{ display:flex; flex-direction:column; gap:2px; margin-bottom:24px; }
.dk-link{
  display:flex; justify-content:space-between; align-items:center; padding:9px 10px; border-radius:2px;
  border:none; background:transparent; color:#B9C0AC; font-size:14px; text-align:left; cursor:pointer; width:100%;
  font-family:'Source Serif 4', Georgia, serif;
}
.dk-link .dk-count{ font-size:11px; color:#7C8571; }
.dk-link:hover{ background:#2B3128; }
.dk-link.active{ background:#323A2E; color:#fff; }
.dk-link.active .dk-count{ color:#D9DCCF; }
.dk-foot{ margin-top:auto; display:flex; flex-direction:column; gap:10px; }
.dk-stat{ font-size:11px; color:#7C8571; }
.dk-stat b{ color:#D9DCCF; font-size:15px; display:block; font-family:'Source Serif 4',serif; font-weight:600; }
.dk-signout{
  background:transparent; border:1px solid #3A4137; color:#9AA391; font-size:11px; letter-spacing:.06em;
  padding:8px; border-radius:2px; text-transform:uppercase; cursor:pointer; display:flex; align-items:center;
  justify-content:center; gap:6px;
}
.dk-signout:hover{ border-color:#6B7560; color:#fff; }

.dk-main{ flex:1; min-width:0; display:flex; flex-direction:column; }
.dk-topbar{ display:flex; align-items:center; gap:14px; padding:20px 30px; border-bottom:1px solid #8FA083; background:#F5F6EF; }
.dk-topbar-title{ font-size:22px; font-weight:600; margin:0; flex-shrink:0; }
.dk-search-wrap{ flex:1; max-width:340px; position:relative; }
.dk-search-wrap svg{ position:absolute; left:10px; top:50%; transform:translateY(-50%); color:#5B6459; }
.dk-search{
  width:100%; border:1px solid #8FA083; background:#fff; padding:8px 12px 8px 32px; border-radius:2px;
  font-size:14px; font-family:'Source Serif 4', Georgia, serif;
}
.dk-new-btn{
  margin-left:auto; background:#242A24; color:#F5F6EF; border:none; padding:10px 18px; border-radius:2px;
  font-size:12px; letter-spacing:.06em; text-transform:uppercase; font-weight:600; white-space:nowrap; cursor:pointer;
  display:flex; align-items:center; gap:6px;
}
.dk-new-btn:hover{ background:#3a4137; }
.dk-hamburger{ display:none; background:none; border:1px solid #8FA083; border-radius:2px; padding:8px 10px; cursor:pointer; }

.dk-sheet{
  flex:1; padding:10px 30px 40px; overflow-y:auto;
  background: repeating-linear-gradient(#EDEFE6 0, #EDEFE6 51px, #B9C2AE 52px);
}
.dk-sheet-inner{ max-width:920px; margin:0 auto; }

.dk-entry{ display:flex; gap:16px; align-items:flex-start; padding:14px 4px; border-bottom:1px solid #B9C2AE; min-height:52px; }
.dk-entry-num{ font-size:11px; color:#5B6459; width:52px; flex-shrink:0; padding-top:3px; }
.dk-entry-body{ flex:1; min-width:0; }
.dk-entry-title-row{ display:flex; align-items:baseline; gap:10px; flex-wrap:wrap; }
.dk-entry-title{ font-size:17px; font-weight:600; margin:0; }
.dk-entry-title.done{ text-decoration:line-through; color:#5B6459; }
.dk-entry-desc{ color:#5B6459; font-size:14px; margin:4px 0 0; line-height:1.45; }
.dk-entry-meta{ display:flex; gap:14px; margin-top:8px; flex-wrap:wrap; font-size:11px; color:#5B6459; align-items:center; }
.dk-entry-due.overdue{ color:#A93B2E; font-weight:600; }
.dk-entry-actions{ display:flex; gap:6px; flex-shrink:0; padding-top:2px; }
.dk-icon-btn{
  background:none; border:1px solid transparent; border-radius:2px; width:28px; height:28px; display:flex;
  align-items:center; justify-content:center; color:#5B6459; cursor:pointer;
}
.dk-icon-btn:hover{ border-color:#8FA083; color:#242A24; background:#fff; }

.dk-stamp{
  font-size:10.5px; font-weight:700; letter-spacing:.08em; text-transform:uppercase; padding:3px 9px;
  border-radius:2px; border:1.5px solid currentColor; display:inline-block; transform:rotate(-2deg); position:relative;
}
.stamp-urgent{ color:#A93B2E; background:#A93B2E1A; transform:rotate(2deg); }

.dk-status-select{
  font-size:11px; text-transform:uppercase; border:1px solid #8FA083; background:#fff; border-radius:2px;
  padding:3px 6px; color:#242A24; cursor:pointer;
}

.dk-empty{ text-align:center; padding:70px 20px; color:#5B6459; }
.dk-empty-mark{ font-size:22px; margin-bottom:10px; letter-spacing:.2em; }
.dk-empty h3{ font-size:19px; margin:0 0 6px; color:#242A24; }
.dk-empty p{ font-size:14px; margin:0 0 20px; }

.dk-modal-overlay{
  position:fixed; inset:0; background:rgba(32,36,31,0.45); display:flex; align-items:center; justify-content:center;
  z-index:50; padding:20px;
}
.dk-modal{ width:100%; max-width:480px; background:#F5F6EF; border-radius:3px; box-shadow:0 12px 40px rgba(0,0,0,0.25); padding:28px; max-height:90vh; overflow-y:auto; }
.dk-modal h2{ margin:0 0 20px; font-size:21px; }
.dk-form-row{ display:flex; gap:14px; }
.dk-form-row .dk-field{ flex:1; }
.dk-field{ margin-bottom:16px; }
textarea.dk-input{ resize:vertical; min-height:70px; }
.dk-priority-toggle{ display:flex; align-items:center; gap:8px; margin-bottom:20px; font-size:12px; color:#5B6459; }
.dk-modal-actions{ display:flex; gap:10px; margin-top:6px; }
.dk-btn-ghost{
  flex:1; padding:11px; background:transparent; color:#242A24; border:1px solid #8FA083; border-radius:2px;
  font-size:12px; text-transform:uppercase; letter-spacing:.06em; cursor:pointer;
}
.dk-btn-ghost:hover{ background:#e2e5da; }
.dk-btn-danger{
  background:transparent; color:#A93B2E; border:1px solid #A93B2E; padding:11px; border-radius:2px;
  font-size:12px; text-transform:uppercase; letter-spacing:.06em; cursor:pointer;
}
.dk-btn-danger:hover{ background:#A93B2E1A; }
.dk-modal .dk-btn-primary{ flex:2; }

.dk-toast{
  position:fixed; bottom:22px; left:50%; transform:translateX(-50%); background:#242A24; color:#fff;
  padding:10px 20px; border-radius:2px; font-size:12.5px; z-index:60; box-shadow:0 2px 10px rgba(32,36,31,0.08);
}
.dk-loading{ min-height:100vh; display:flex; align-items:center; justify-content:center; color:#5B6459; font-size:13px; background:#EDEFE6; }

@media (max-width: 820px){
  .dk-spine{ position:fixed; z-index:40; top:0; bottom:0; left:0; transform:translateX(-100%); transition:transform .2s ease; box-shadow:0 0 30px rgba(0,0,0,0.3); }
  .dk-spine.open{ transform:translateX(0); }
  .dk-hamburger{ display:flex; }
  .dk-topbar{ padding:16px 16px; }
  .dk-topbar-title{ display:none; }
  .dk-search-wrap{ max-width:none; }
  .dk-sheet{ padding:6px 14px 30px; }
  .dk-form-row{ flex-direction:column; gap:0; }
  .dk-scrim{ position:fixed; inset:0; background:rgba(0,0,0,0.35); z-index:35; }
}
`;

/* ---------------- storage helpers ---------------- */
async function loadPersisted() {
  let user = null, entries = [], counter = 0;
  try {
    const u = await window.storage.get('docket:user', false);
    if (u && u.value) user = JSON.parse(u.value);
  } catch { /* none yet */ }
  try {
    const d = await window.storage.get('docket:data', false);
    if (d && d.value) {
      const parsed = JSON.parse(d.value);
      entries = parsed.entries || [];
      counter = parsed.counter || 0;
    }
  } catch { /* none yet */ }
  return { user, entries, counter };
}
async function saveUser(user) {
  try { await window.storage.set('docket:user', JSON.stringify(user), false); } catch (e) { console.error(e); }
}
async function saveData(entries, counter) {
  try { await window.storage.set('docket:data', JSON.stringify({ entries, counter }), false); }
  catch (e) { console.error('save failed', e); }
}

/* ---------------- entry form (used inside modal) ---------------- */
function EntryForm({ initial, isEditing, onCancel, onDelete, onSubmit }) {
  const [title, setTitle] = useState(initial.title);
  const [desc, setDesc] = useState(initial.desc);
  const [due, setDue] = useState(initial.due);
  const [status, setStatus] = useState(initial.status);
  const [urgent, setUrgent] = useState(initial.urgent);

  function handleSubmit(ev) {
    ev.preventDefault();
    if (!title.trim()) return;
    onSubmit({ title, desc, due, status, urgent });
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="dk-field">
        <label className="dk-field-label dk-mono">Title</label>
        <input className="dk-input" type="text" placeholder="What needs doing?"
          value={title} onChange={e => setTitle(e.target.value)} required autoFocus />
      </div>
      <div className="dk-field">
        <label className="dk-field-label dk-mono">Notes</label>
        <textarea className="dk-input" placeholder="Any details worth noting…"
          value={desc} onChange={e => setDesc(e.target.value)} />
      </div>
      <div className="dk-form-row">
        <div className="dk-field">
          <label className="dk-field-label dk-mono">Due date</label>
          <input className="dk-input" type="date" value={due} onChange={e => setDue(e.target.value)} />
        </div>
        <div className="dk-field">
          <label className="dk-field-label dk-mono">Status</label>
          <select className="dk-input" value={status} onChange={e => setStatus(e.target.value)}>
            {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </div>
      </div>
      <label className="dk-priority-toggle dk-mono">
        <input type="checkbox" checked={urgent} onChange={e => setUrgent(e.target.checked)} />
        Mark as urgent
      </label>
      <div className="dk-modal-actions">
        {isEditing
          ? <button type="button" className="dk-btn-danger dk-mono" onClick={onDelete}>Delete</button>
          : <button type="button" className="dk-btn-ghost dk-mono" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="dk-btn-primary dk-mono">{isEditing ? 'Save changes' : 'Log entry'}</button>
      </div>
    </form>
  );
}

/* ---------------- main component ---------------- */
export default function DocketApp() {
  const [loaded, setLoaded] = useState(false);
  const [user, setUser] = useState(null);
  const [entries, setEntries] = useState([]);
  const [counter, setCounter] = useState(0);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(null); // null | {mode:'new'} | {mode:'edit', id}
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [authName, setAuthName] = useState('');
  const [authError, setAuthError] = useState('');
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);

  useEffect(() => {
    (async () => {
      const { user, entries, counter } = await loadPersisted();
      setUser(user);
      setEntries(entries);
      setCounter(counter);
      setLoaded(true);
    })();
  }, []);

  function fireToast(msg) {
    clearTimeout(toastTimer.current);
    setToast(msg);
    toastTimer.current = setTimeout(() => setToast(''), 2200);
  }

  async function handleSignIn(ev) {
    ev.preventDefault();
    const name = authName.trim();
    if (!name) { setAuthError('Enter a name to open your docket.'); return; }
    setAuthError('');
    const u = { name };
    setUser(u);
    await saveUser(u);
  }
  function handleSignOut() {
    setUser(null);
    setSidebarOpen(false);
  }

  async function addEntry(data) {
    const nextCounter = counter + 1;
    const entry = {
      id: uid(), num: nextCounter,
      title: data.title.trim(), desc: data.desc.trim(),
      due: data.due || '', status: data.status || 'open',
      urgent: !!data.urgent, createdAt: Date.now(),
    };
    const next = [entry, ...entries];
    setEntries(next);
    setCounter(nextCounter);
    setModal(null);
    await saveData(next, nextCounter);
    fireToast('Entry logged to the docket');
  }
  async function updateEntry(id, data) {
    const next = entries.map(e => e.id === id ? {
      ...e, title: data.title.trim(), desc: data.desc.trim(),
      due: data.due || '', status: data.status || 'open', urgent: !!data.urgent,
    } : e);
    setEntries(next);
    setModal(null);
    await saveData(next, counter);
    fireToast('Entry updated');
  }
  async function deleteEntry(id) {
    const next = entries.filter(e => e.id !== id);
    setEntries(next);
    setModal(null);
    await saveData(next, counter);
    fireToast('Entry struck from the docket');
  }
  async function setStatus(id, status) {
    const next = entries.map(e => e.id === id ? { ...e, status } : e);
    setEntries(next);
    await saveData(next, counter);
  }

  const filteredEntries = useMemo(() => {
    let list = entries;
    if (filter === 'urgent') list = list.filter(e => e.urgent && e.status !== 'closed');
    else if (filter !== 'all') list = list.filter(e => e.status === filter);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(e => e.title.toLowerCase().includes(q) || e.desc.toLowerCase().includes(q));
    }
    return [...list].sort((a, b) => {
      const ao = isOverdue(a.due, a.status), bo = isOverdue(b.due, b.status);
      if (ao !== bo) return ao ? -1 : 1;
      return b.createdAt - a.createdAt;
    });
  }, [entries, filter, search]);

  const counts = useMemo(() => {
    const c = { all: entries.length, open: 0, progress: 0, closed: 0, urgent: 0 };
    entries.forEach(e => {
      c[e.status] = (c[e.status] || 0) + 1;
      if (e.urgent && e.status !== 'closed') c.urgent++;
    });
    return c;
  }, [entries]);

  if (!loaded) {
    return (
      <div className="dk">
        <style>{CSS}</style>
        <div className="dk-loading dk-mono">Opening the docket…</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="dk">
        <style>{CSS}</style>
        <div className="dk-auth-wrap">
          <div className="dk-auth-card">
            <div className="dk-eyebrow dk-mono">Docket · v1</div>
            <h1 className="dk-auth-title">Open your docket</h1>
            <p className="dk-auth-sub">A running ledger of the work on your plate. Enter a name to sign in — new here just means we start you a fresh page.</p>
            {authError && <div className="dk-auth-error dk-mono">{authError}</div>}
            <form onSubmit={handleSignIn}>
              <label className="dk-field-label dk-mono">Your name</label>
              <input className="dk-input" type="text" placeholder="e.g. Priya Shah"
                value={authName} onChange={e => setAuthName(e.target.value)} autoFocus />
              <button className="dk-btn-primary dk-mono" type="submit">Sign in to docket</button>
            </form>
            <div className="dk-auth-foot">No password needed — this is a personal, local demo ledger.</div>
          </div>
        </div>
      </div>
    );
  }

  const isFiltered = filter !== 'all' || search.trim();
  const editingEntry = modal?.mode === 'edit' ? entries.find(e => e.id === modal.id) : null;

  return (
    <div className="dk">
      <style>{CSS}</style>
      <div className="dk-shell">
        {sidebarOpen && <div className="dk-scrim" onClick={() => setSidebarOpen(false)} />}
        <aside className={`dk-spine ${sidebarOpen ? 'open' : ''}`}>
          <div className="dk-brand"><span className="dk-brand-mark" /><span className="dk-brand-name">Docket</span></div>
          <div className="dk-brand-sub dk-mono">Task ledger</div>
          <div className="dk-user dk-mono">
            <b>{user.name}</b>
            Signed in · {counts.all} {counts.all === 1 ? 'entry' : 'entries'} total
          </div>
          <nav className="dk-nav">
            {FILTERS.map(([key, label]) => (
              <button key={key} className={`dk-link ${filter === key ? 'active' : ''}`}
                onClick={() => { setFilter(key); setSidebarOpen(false); }}>
                <span>{label}</span><span className="dk-count dk-mono">{counts[key]}</span>
              </button>
            ))}
          </nav>
          <div className="dk-foot">
            <div className="dk-stat dk-mono">Open + active<b>{counts.open + counts.progress}</b></div>
            <button className="dk-signout dk-mono" onClick={handleSignOut}><LogOut size={13} />Sign out</button>
          </div>
        </aside>

        <div className="dk-main">
          <div className="dk-topbar">
            <button className="dk-hamburger" onClick={() => setSidebarOpen(true)}><Menu size={18} /></button>
            <h1 className="dk-topbar-title">{FILTERS.find(f => f[0] === filter)[1]}</h1>
            <div className="dk-search-wrap">
              <Search size={15} />
              <input className="dk-search" type="text" placeholder="Search entries…"
                value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <button className="dk-new-btn dk-mono" onClick={() => setModal({ mode: 'new' })}>
              <Plus size={14} /> New entry
            </button>
          </div>

          <div className="dk-sheet">
            <div className="dk-sheet-inner">
              {filteredEntries.length === 0 ? (
                <div className="dk-empty">
                  <div className="dk-empty-mark dk-mono">— · —</div>
                  <h3>{isFiltered ? 'Nothing matches here' : 'The docket is clear'}</h3>
                  <p>{isFiltered ? 'Try a different filter or search term.' : 'Log your first entry to start tracking it.'}</p>
                  {!isFiltered && (
                    <button className="dk-new-btn dk-mono" style={{ margin: '0 auto' }} onClick={() => setModal({ mode: 'new' })}>
                      <Plus size={14} /> New entry
                    </button>
                  )}
                </div>
              ) : filteredEntries.map(e => {
                const overdue = isOverdue(e.due, e.status);
                const due = fmtDate(e.due);
                return (
                  <div className="dk-entry" key={e.id}>
                    <div className="dk-entry-num dk-mono">No. {pad4(e.num)}</div>
                    <div className="dk-entry-body">
                      <div className="dk-entry-title-row">
                        <h3 className={`dk-entry-title ${e.status === 'closed' ? 'done' : ''}`}>{e.title}</h3>
                        {e.urgent && e.status !== 'closed' && <span className="dk-stamp stamp-urgent dk-mono">Urgent</span>}
                      </div>
                      {e.desc && <p className="dk-entry-desc">{e.desc}</p>}
                      <div className="dk-entry-meta dk-mono">
                        <select className="dk-status-select" value={e.status} onChange={ev => setStatus(e.id, ev.target.value)}>
                          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                        </select>
                        {due
                          ? <span className={`dk-entry-due ${overdue ? 'overdue' : ''}`}>{overdue ? 'Overdue — ' : 'Due '}{due}</span>
                          : <span>No due date</span>}
                      </div>
                    </div>
                    <div className="dk-entry-actions">
                      <button className="dk-icon-btn" title="Edit" onClick={() => setModal({ mode: 'edit', id: e.id })}><Pencil size={14} /></button>
                      <button className="dk-icon-btn" title="Delete" onClick={() => {
                        if (window.confirm("Remove this entry from the docket? This can't be undone.")) deleteEntry(e.id);
                      }}><Trash2 size={14} /></button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {modal && (
        <div className="dk-modal-overlay" onMouseDown={ev => { if (ev.target === ev.currentTarget) setModal(null); }}>
          <div className="dk-modal">
            <h2>{editingEntry ? `Edit entry No. ${pad4(editingEntry.num)}` : 'New docket entry'}</h2>
            <EntryForm
              key={modal.mode === 'edit' ? modal.id : 'new'}
              initial={editingEntry || { title: '', desc: '', due: '', status: 'open', urgent: false }}
              isEditing={!!editingEntry}
              onCancel={() => setModal(null)}
              onDelete={() => {
                if (window.confirm("Remove this entry from the docket? This can't be undone.")) deleteEntry(editingEntry.id);
              }}
              onSubmit={data => editingEntry ? updateEntry(editingEntry.id, data) : addEntry(data)}
            />
          </div>
        </div>
      )}

      {toast && <div className="dk-toast dk-mono">{toast}</div>}
    </div>
  );
}

/* ============================================================
   NOTE — mapping this demo to a real full-stack app:

   • Auth:      replace handleSignIn()/saveUser() with calls to
                POST /api/auth/signup and /api/auth/login, storing
                a JWT and sending it as a Bearer token thereafter.
   • CRUD:      replace saveData()/loadPersisted() with
                GET/POST/PATCH/DELETE /api/tasks calls against a
                database (Postgres/Mongo) instead of window.storage.
   • Real-time: open a WebSocket (or Socket.IO) after login and
                broadcast an event on every create/update/delete so
                other open tabs/devices patch state instead of
                polling — the setEntries()/setStatus() calls here
                are exactly where that patch would land.
   • Responsive: the CSS already collapses the sidebar into a
                slide-out drawer under 820px.
   ============================================================ */
