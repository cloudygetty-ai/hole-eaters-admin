import { useState, useEffect, useCallback } from 'react'
import { supabase, getReports, updateReportStatus, banUser, unbanUser, deleteProfile, getAdminStats, getAdminLog, getAllProfiles, getBans, checkIsAdmin } from './lib/supabase'
import type { AdminLog, Profile, ReportReason, ReportStatus } from './lib/supabase'
type User = { id: string; email?: string }

// ─── Tokens ───────────────────────────────────────────────────────────────────
const C = {
  bg: '#08090d', surface: '#0f1018', surf2: '#161821', surf3: '#1d1f2b',
  border: 'rgba(255,255,255,0.06)', border2: 'rgba(255,255,255,0.12)',
  text: '#f0f0f5', dim: '#6b6d7d', muted: '#9497aa',
  accent: '#ff4d6d', green: '#22c55e', blue: '#4d79ff',
  amber: '#eab308', purple: '#a855f7', red: '#ef4444',
}
const FONT = "'DM Mono', monospace"
const SANS = "'DM Sans', system-ui, sans-serif"

const GCSS = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@300;400;500&family=DM+Sans:wght@400;600;700;800&display=swap');
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: ${C.bg}; color: ${C.text}; font-family: ${SANS}; -webkit-font-smoothing: antialiased; }
  button { cursor: pointer; border: none; background: none; color: inherit; font-family: inherit; }
  input, textarea, select { font-family: inherit; }
  ::-webkit-scrollbar { width: 4px; } ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: ${C.border2}; border-radius: 2px; }
  @keyframes fadeIn { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:none} }
  @keyframes spin { to{transform:rotate(360deg)} }
`

// ─── Primitives ───────────────────────────────────────────────────────────────
const pill = (color: string, bg?: string): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center',
  fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20,
  color, background: bg ?? `${color}22`, fontFamily: FONT, letterSpacing: 0.5,
})

function Badge({ label, color }: { label: string; color: string }) {
  return <span style={pill(color)}>{label}</span>
}

function Spinner() {
  return <div style={{ width: 20, height: 20, border: `2px solid ${C.border2}`, borderTopColor: C.accent, borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
}

function Avatar({ name, emoji, color, size = 36 }: { name: string; emoji?: string; color?: string; size?: number }) {
  return (
    <div style={{ width: size, height: size, borderRadius: '50%', background: `${color ?? C.accent}22`, border: `2px solid ${color ?? C.accent}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.4, flexShrink: 0 }}>
      {emoji ?? name?.[0]?.toUpperCase()}
    </div>
  )
}

function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 14, ...style }}>{children}</div>
}

function StatCard({ label, value, color, sub }: { label: string; value: string | number; color?: string; sub?: string }) {
  return (
    <Card style={{ padding: '20px 24px', flex: 1, minWidth: 140 }}>
      <div style={{ fontFamily: FONT, fontSize: 11, color: C.dim, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8 }}>{label}</div>
      <div style={{ fontSize: 32, fontWeight: 800, color: color ?? C.text, lineHeight: 1 }}>{value}</div>
      {sub && <div style={{ fontSize: 12, color: C.dim, marginTop: 6 }}>{sub}</div>}
    </Card>
  )
}

function Btn({ children, onClick, color, disabled, small }: { children: React.ReactNode; onClick?: () => void; color?: string; disabled?: boolean; small?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} style={{
      padding: small ? '6px 14px' : '9px 20px', borderRadius: 8,
      background: color ? `${color}22` : C.surf3, border: `1px solid ${color ? `${color}44` : C.border2}`,
      color: color ?? C.text, fontWeight: 700, fontSize: small ? 12 : 13,
      opacity: disabled ? 0.4 : 1, transition: 'all 0.15s',
    }}>{children}</button>
  )
}

const inputStyle: React.CSSProperties = {
  background: C.surf2, border: `1px solid ${C.border2}`, borderRadius: 10,
  padding: '10px 14px', color: C.text, fontSize: 14, outline: 'none', width: '100%',
}

// ─── Status colors ────────────────────────────────────────────────────────────
const statusColor: Record<ReportStatus, string> = {
  pending: C.amber, reviewed: C.blue, actioned: C.green, dismissed: C.dim,
}
const reasonLabel: Record<ReportReason, string> = {
  fake_profile: 'Fake Profile', harassment: 'Harassment', underage: 'Underage',
  spam: 'Spam', inappropriate_photo: 'Inappropriate Photo', other: 'Other',
}

// ─── Login ────────────────────────────────────────────────────────────────────
function Login({ onLogin }: { onLogin: (u: User) => void }) {
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async () => {
    setLoading(true); setErr('')
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: pass })
    if (error) { setErr(error.message); setLoading(false); return }
    if (data.user) onLogin(data.user)
    setLoading(false)
  }

  return (
    <div style={{ minHeight: '100vh', background: C.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <style>{GCSS}</style>
      <div style={{ width: '100%', maxWidth: 380 }}>
        <div style={{ marginBottom: 32 }}>
          <div style={{ fontFamily: FONT, fontSize: 11, color: C.accent, letterSpacing: 2, marginBottom: 8 }}>HOLE EATERS</div>
          <h1 style={{ fontSize: 28, fontWeight: 800 }}>Admin Dashboard</h1>
          <p style={{ color: C.muted, marginTop: 6, fontSize: 14 }}>Restricted access. Admins only.</p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input value={email} onChange={e => setEmail(e.target.value)} placeholder="Email" type="email" style={inputStyle} />
          <input value={pass} onChange={e => setPass(e.target.value)} placeholder="Password" type="password" style={inputStyle} onKeyDown={e => e.key === 'Enter' && submit()} />
          {err && <div style={{ color: C.red, fontSize: 13 }}>{err}</div>}
          <button onClick={submit} disabled={loading} style={{ padding: '13px', borderRadius: 10, background: C.accent, color: '#fff', fontWeight: 700, fontSize: 15, opacity: loading ? 0.7 : 1 }}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Overview Tab ─────────────────────────────────────────────────────────────
function OverviewTab({ stats }: { stats: Record<string, number> | null }) {
  if (!stats) return <div style={{ padding: 40, display: 'flex', justifyContent: 'center' }}><Spinner /></div>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, animation: 'fadeIn 0.3s ease' }}>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <StatCard label="Total Profiles" value={stats.total_profiles ?? 0} />
        <StatCard label="Online Now" value={stats.online_now ?? 0} color={C.green} />
        <StatCard label="New Today" value={stats.new_today ?? 0} color={C.blue} />
        <StatCard label="New This Week" value={stats.new_week ?? 0} color={C.purple} />
      </div>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <StatCard label="Total Matches" value={stats.total_matches ?? 0} color={C.accent} />
        <StatCard label="Total Messages" value={stats.total_messages ?? 0} />
        <StatCard label="Pending Reports" value={stats.pending_reports ?? 0} color={stats.pending_reports > 0 ? C.amber : C.dim} sub={stats.pending_reports > 0 ? 'Needs review' : 'All clear'} />
        <StatCard label="Active Bans" value={stats.active_bans ?? 0} color={C.red} />
      </div>
    </div>
  )
}

// ─── Reports Tab ──────────────────────────────────────────────────────────────
function ReportsTab({ adminId }: { adminId: string }) {
  const [reports, setReports] = useState<any[]>([])
  const [filter, setFilter] = useState<ReportStatus | 'all'>('pending')
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<any | null>(null)
  const [actionNote, setActionNote] = useState('')
  const [processing, setProcessing] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const { data } = await getReports(filter === 'all' ? undefined : filter)
    setReports(data ?? [])
    setLoading(false)
  }, [filter])

  useEffect(() => { load() }, [load])

  const act = async (status: ReportStatus, banDays?: number) => {
    if (!selected) return
    setProcessing(true)
    await updateReportStatus(selected.id, status, adminId, actionNote || undefined)
    if (banDays !== undefined) {
      const expires = banDays === 0 ? undefined : new Date(Date.now() + banDays * 86400000).toISOString()
      await banUser(selected.reported_id, adminId, actionNote || selected.reason, expires)
    }
    setSelected(null); setActionNote(''); load()
    setProcessing(false)
  }

  return (
    <div style={{ display: 'flex', gap: 20, height: '100%', animation: 'fadeIn 0.3s ease' }}>
      {/* List */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {(['all', 'pending', 'reviewed', 'actioned', 'dismissed'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)} style={{ padding: '6px 14px', borderRadius: 20, fontFamily: FONT, fontSize: 12, fontWeight: 700, background: filter === f ? `${C.accent}22` : C.surf2, border: `1px solid ${filter === f ? C.accent : C.border}`, color: filter === f ? C.accent : C.dim, textTransform: 'capitalize' }}>
              {f}
            </button>
          ))}
        </div>
        {loading ? <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><Spinner /></div> :
          reports.length === 0 ? <div style={{ textAlign: 'center', color: C.dim, padding: 60, fontSize: 14 }}>No reports {filter !== 'all' ? `with status "${filter}"` : ''}</div> :
          reports.map(r => (
            <Card key={r.id} style={{ padding: '14px 16px', cursor: 'pointer', border: `1px solid ${selected?.id === r.id ? C.accent : C.border}`, transition: 'border-color 0.15s' }}>
              <div onClick={() => setSelected(selected?.id === r.id ? null : r)} style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <Avatar name={r.reported?.name ?? '?'} emoji={r.reported?.emoji} color={r.reported?.color} />
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                    <span style={{ fontWeight: 700 }}>{r.reported?.name ?? 'Unknown'}</span>
                    <Badge label={reasonLabel[r.reason as ReportReason] ?? r.reason} color={C.amber} />
                    <Badge label={r.status} color={statusColor[r.status as ReportStatus]} />
                  </div>
                  <div style={{ fontSize: 12, color: C.dim }}>
                    Reported by {r.reporter?.name ?? 'Anonymous'} · {new Date(r.created_at).toLocaleDateString()}
                  </div>
                  {r.details && <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>"{r.details}"</div>}
                </div>
              </div>
            </Card>
          ))
        }
      </div>

      {/* Detail pane */}
      {selected && (
        <Card style={{ width: 320, flexShrink: 0, padding: 20, display: 'flex', flexDirection: 'column', gap: 16, alignSelf: 'flex-start', position: 'sticky', top: 0 }}>
          <div style={{ fontFamily: FONT, fontSize: 11, color: C.dim, letterSpacing: 1 }}>ACTION PANEL</div>

          {/* Reported user */}
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '12px', background: C.surf2, borderRadius: 10 }}>
            <Avatar name={selected.reported?.name} emoji={selected.reported?.emoji} color={selected.reported?.color} size={44} />
            <div>
              <div style={{ fontWeight: 700 }}>{selected.reported?.name}</div>
              <div style={{ fontSize: 12, color: C.muted }}>{selected.reported?.role} · {selected.reported?.age}</div>
              <div style={{ fontSize: 11, color: C.dim, marginTop: 2 }}>{selected.reported?.bio}</div>
            </div>
          </div>

          {selected.reported?.tags?.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {selected.reported.tags.map((t: any) => <span key={t} style={{ fontSize: 11, color: C.dim, background: C.surf3, padding: '2px 8px', borderRadius: 10, fontFamily: FONT }}>{t}</span>)}
            </div>
          )}

          <div>
            <div style={{ fontSize: 12, color: C.dim, marginBottom: 6 }}>Action note</div>
            <textarea value={actionNote} onChange={e => setActionNote(e.target.value)} placeholder="Reason / note (optional)" rows={3} style={{ ...inputStyle, resize: 'none', fontSize: 13 }} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 12, color: C.dim, fontFamily: FONT, letterSpacing: 1 }}>VERDICT</div>
            <Btn onClick={() => act('dismissed')} disabled={processing} color={C.dim} small>✓ Dismiss</Btn>
            <Btn onClick={() => act('actioned')} disabled={processing} color={C.blue} small>📋 Mark Actioned</Btn>
            <Btn onClick={() => act('actioned', 7)} disabled={processing} color={C.amber} small>⏱ Ban 7 days</Btn>
            <Btn onClick={() => act('actioned', 30)} disabled={processing} color={C.amber} small>🔒 Ban 30 days</Btn>
            <Btn onClick={() => act('actioned', 0)} disabled={processing} color={C.red} small>🚫 Permanent Ban</Btn>
          </div>
        </Card>
      )}
    </div>
  )
}

// ─── Users Tab ────────────────────────────────────────────────────────────────
function UsersTab({ adminId }: { adminId: string }) {
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [bans, setBans] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Profile | null>(null)
  const [processing, setProcessing] = useState(false)
  const [banReason, setBanReason] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    Promise.all([getAllProfiles(), getBans()]).then(([p, b]) => {
      setProfiles((p.data ?? []) as Profile[])
      setBans(b.data ?? [])
      setLoading(false)
    })
  }, [])

  const bannedIds = new Set(bans.map((b: any) => b.user_id))
  const filtered = profiles.filter(p => !search || p.name?.toLowerCase().includes(search.toLowerCase()) || p.role?.toLowerCase().includes(search.toLowerCase()))

  const handleBan = async (permanent = false) => {
    if (!selected) return
    setProcessing(true)
    const expires = permanent ? undefined : new Date(Date.now() + 7 * 86400000).toISOString()
    await banUser(selected.id, adminId, banReason || 'Admin action', expires)
    setBans(prev => [...prev, { user_id: selected.id }])
    setProcessing(false)
  }

  const handleUnban = async () => {
    if (!selected) return
    setProcessing(true)
    await unbanUser(selected.id, adminId)
    setBans(prev => prev.filter(b => b.user_id !== selected.id))
    setProcessing(false)
  }

  const handleDelete = async () => {
    if (!selected) return
    setProcessing(true)
    await deleteProfile(selected.id, adminId)
    setProfiles(prev => prev.filter(p => p.id !== selected.id))
    setSelected(null); setConfirmDelete(false)
    setProcessing(false)
  }

  return (
    <div style={{ display: 'flex', gap: 20, animation: 'fadeIn 0.3s ease' }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name or role..." style={inputStyle} />
        {loading
          ? <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><Spinner /></div>
          : filtered.length === 0
            ? <div style={{ textAlign: 'center', color: C.dim, padding: 60, fontSize: 14 }}>No users found.</div>
            : filtered.map((p: any) => {
            const isBanned = bannedIds.has(p.id)
            return (
              <Card key={p.id} style={{ padding: '12px 16px', cursor: 'pointer', border: `1px solid ${selected?.id === p.id ? C.accent : C.border}`, transition: 'border-color 0.15s' }}>
                <div onClick={() => setSelected(selected?.id === p.id ? null : p)} style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  <Avatar name={p.name} emoji={p.emoji} color={p.color} />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontWeight: 700 }}>{p.name}</span>
                      <span style={{ color: C.muted, fontSize: 13 }}>{p.age}</span>
                      <Badge label={p.role} color={p.color} />
                      {isBanned && <Badge label="BANNED" color={C.red} />}
                      {p.online && <Badge label="Online" color={C.green} />}
                    </div>
                    <div style={{ fontSize: 12, color: C.dim, marginTop: 2 }}>{p.bio || 'No bio'}</div>
                  </div>
                  <div style={{ fontFamily: FONT, fontSize: 11, color: C.dim }}>{new Date((p as any).created_at).toLocaleDateString()}</div>
                </div>
              </Card>
            )
          })
        }
      </div>

      {selected && (
        <Card style={{ width: 300, flexShrink: 0, padding: 20, display: 'flex', flexDirection: 'column', gap: 14, alignSelf: 'flex-start', position: 'sticky', top: 0 }}>
          <div style={{ fontFamily: FONT, fontSize: 11, color: C.dim, letterSpacing: 1 }}>USER DETAIL</div>
          <div style={{ textAlign: 'center' }}>
            <Avatar name={selected.name} emoji={selected.emoji} color={selected.color} size={56} />
            <div style={{ fontWeight: 800, fontSize: 18, marginTop: 10 }}>{selected.name}</div>
            <div style={{ color: C.muted, fontSize: 13 }}>{selected.role} · {selected.age}</div>
          </div>
          {selected.tags?.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
              {selected.tags.map(t => <span key={t} style={{ fontSize: 11, color: C.dim, background: C.surf3, padding: '2px 8px', borderRadius: 10, fontFamily: FONT }}>{t}</span>)}
            </div>
          )}
          <input value={banReason} onChange={e => setBanReason(e.target.value)} placeholder="Ban reason..." style={{ ...inputStyle, fontSize: 13 }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {bannedIds.has(selected.id) ? (
              <Btn onClick={handleUnban} disabled={processing} color={C.green} small>✓ Unban User</Btn>
            ) : (
              <>
                <Btn onClick={() => handleBan(false)} disabled={processing} color={C.amber} small>⏱ Ban 7 Days</Btn>
                <Btn onClick={() => handleBan(true)} disabled={processing} color={C.red} small>🚫 Permanent Ban</Btn>
              </>
            )}
            {!confirmDelete ? (
              <Btn onClick={() => setConfirmDelete(true)} color={C.red} small>🗑 Delete Profile</Btn>
            ) : (
              <div style={{ display: 'flex', gap: 8 }}>
                <Btn onClick={handleDelete} disabled={processing} color={C.red} small>Confirm Delete</Btn>
                <Btn onClick={() => setConfirmDelete(false)} small>Cancel</Btn>
              </div>
            )}
          </div>
        </Card>
      )}
    </div>
  )
}

// ─── Bans Tab ─────────────────────────────────────────────────────────────────
function BansTab({ adminId }: { adminId: string }) {
  const [bans, setBans] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getBans().then(({ data }) => { setBans(data ?? []); setLoading(false) })
  }, [])

  const handleUnban = async (userId: string) => {
    await unbanUser(userId, adminId)
    setBans(prev => prev.filter(b => b.user_id !== userId))
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, animation: 'fadeIn 0.3s ease' }}>
      {loading ? <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><Spinner /></div> :
        bans.length === 0 ? <div style={{ textAlign: 'center', color: C.dim, padding: 60, fontSize: 14 }}>No active bans.</div> :
        bans.map((b: any) => (
          <Card key={b.id} style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 14 }}>
            <Avatar name={b.profile?.name ?? '?'} emoji={b.profile?.emoji} color={b.profile?.color} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700 }}>{b.profile?.name ?? b.user_id}</div>
              <div style={{ fontSize: 12, color: C.dim, marginTop: 2 }}>
                {b.reason ?? 'No reason'} · Banned {new Date(b.created_at).toLocaleDateString()}
                {b.expires_at && ` · Expires ${new Date(b.expires_at).toLocaleDateString()}`}
                {!b.expires_at && ' · Permanent'}
              </div>
            </div>
            <Btn onClick={() => handleUnban(b.user_id)} color={C.green} small>Unban</Btn>
          </Card>
        ))
      }
    </div>
  )
}

// ─── Audit Log Tab ────────────────────────────────────────────────────────────
function AuditTab() {
  const [logs, setLogs] = useState<AdminLog[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getAdminLog().then(({ data }: any) => { setLogs((data ?? []) as AdminLog[]); setLoading(false) })
  }, [])

  const actionColor: Record<string, string> = {
    ban_user: C.red, unban_user: C.green, delete_profile: C.red,
    mark_actioned: C.blue, dismiss_report: C.dim,
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, animation: 'fadeIn 0.3s ease' }}>
      {loading ? <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><Spinner /></div> :
        logs.length === 0 ? <div style={{ textAlign: 'center', color: C.dim, padding: 60, fontSize: 14 }}>No actions logged yet.</div> :
        logs.map(log => (
          <Card key={log.id} style={{ padding: '12px 16px', display: 'flex', gap: 14, alignItems: 'center' }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: actionColor[log.action] ?? C.dim, flexShrink: 0 }} />
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <Badge label={log.action.replace(/_/g, ' ')} color={actionColor[log.action] ?? C.dim} />
                {log.target_type && <span style={{ fontSize: 12, color: C.dim }}>{log.target_type}: {log.target_id?.slice(0, 8)}…</span>}
              </div>
              {log.metadata && Object.keys(log.metadata).length > 0 && (
                <div style={{ fontSize: 12, color: C.dim, marginTop: 3, fontFamily: FONT }}>{JSON.stringify(log.metadata)}</div>
              )}
            </div>
            <div style={{ fontFamily: FONT, fontSize: 11, color: C.dim, flexShrink: 0 }}>
              {new Date(log.created_at).toLocaleString()}
            </div>
          </Card>
        ))
      }
    </div>
  )
}

// ─── Root ─────────────────────────────────────────────────────────────────────
type Tab = 'overview' | 'reports' | 'users' | 'bans' | 'audit'

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'overview', label: 'Overview', icon: '📊' },
  { id: 'reports', label: 'Reports', icon: '🚨' },
  { id: 'users', label: 'Users', icon: '👥' },
  { id: 'bans', label: 'Bans', icon: '🚫' },
  { id: 'audit', label: 'Audit Log', icon: '📋' },
]

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [tab, setTab] = useState<Tab>('overview')
  const [stats, setStats] = useState<Record<string, number> | null>(null)
  const [loading, setLoading] = useState(true)
  const [pendingCount, setPendingCount] = useState(0)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }: any) => {
      setUser(data?.session?.user ?? null)
      setLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e: any, session: any) => setUser(session?.user ?? null))
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!user) return
    checkIsAdmin().then(({ data }) => setIsAdmin(!!data))
    getAdminStats().then(({ data }) => {
      if (data) { setStats(data as Record<string, number>); setPendingCount((data as any).pending_reports ?? 0) }
    })

    // Realtime stats refresh
    const ch = supabase.channel('admin_stats')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reports' }, () => {
        getAdminStats().then(({ data }) => { if (data) { setStats(data as Record<string, number>); setPendingCount((data as any).pending_reports ?? 0) } })
      })
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [user])

  if (loading) return (
    <div style={{ minHeight: '100vh', background: C.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <style>{GCSS}</style>
      <Spinner />
    </div>
  )

  if (!user) return <Login onLogin={setUser} />

  if (!isAdmin) return (
    <div style={{ minHeight: '100vh', background: C.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 16 }}>
      <style>{GCSS}</style>
      <div style={{ fontSize: 48 }}>🚫</div>
      <div style={{ fontWeight: 700, fontSize: 20 }}>Not authorized</div>
      <div style={{ color: C.muted, fontSize: 14 }}>Your account doesn't have admin access.</div>
      <Btn onClick={() => supabase.auth.signOut().then(() => setUser(null))} color={C.dim} small>Sign Out</Btn>
    </div>
  )

  return (
    <div style={{ minHeight: '100vh', background: C.bg, display: 'flex' }}>
      <style>{GCSS}</style>

      {/* Sidebar */}
      <aside style={{ width: 220, background: C.surface, borderRight: `1px solid ${C.border}`, display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
        <div style={{ padding: '24px 20px 20px' }}>
          <div style={{ fontFamily: FONT, fontSize: 10, color: C.accent, letterSpacing: 2, marginBottom: 4 }}>THE HOLE EATERS</div>
          <div style={{ fontWeight: 800, fontSize: 16 }}>Admin Dashboard</div>
        </div>
        <nav style={{ flex: 1, padding: '0 12px' }}>
          {TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{
              width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px',
              borderRadius: 10, marginBottom: 4, fontWeight: tab === t.id ? 700 : 400,
              background: tab === t.id ? `${C.accent}18` : 'none',
              color: tab === t.id ? C.accent : C.muted,
              fontSize: 14, textAlign: 'left', transition: 'all 0.15s',
              border: `1px solid ${tab === t.id ? `${C.accent}33` : 'transparent'}`,
            }}>
              <span>{t.icon}</span>
              <span style={{ flex: 1 }}>{t.label}</span>
              {t.id === 'reports' && pendingCount > 0 && (
                <span style={{ background: C.amber, color: '#000', fontSize: 11, fontWeight: 800, padding: '2px 7px', borderRadius: 20, fontFamily: FONT }}>
                  {pendingCount}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div style={{ padding: '16px 20px', borderTop: `1px solid ${C.border}` }}>
          <div style={{ fontSize: 12, color: C.dim, marginBottom: 8, fontFamily: FONT, overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.email}</div>
          <Btn onClick={() => supabase.auth.signOut().then(() => setUser(null))} color={C.dim} small>Sign Out</Btn>
        </div>
      </aside>

      {/* Main */}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Topbar */}
        <div style={{ padding: '20px 28px', borderBottom: `1px solid ${C.border}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 800 }}>{TABS.find(t => t.id === tab)?.label}</h1>
            {tab === 'overview' && stats && <div style={{ fontSize: 13, color: C.dim, marginTop: 2 }}>{stats.online_now} users online now</div>}
          </div>
          {tab === 'overview' && (
            <button onClick={() => getAdminStats().then(({ data }) => { if (data) setStats(data as Record<string, number>) })} style={{ fontSize: 18, color: C.dim }}>↻</button>
          )}
        </div>

        {/* Content */}
        <div style={{ flex: 1, overflow: 'auto', padding: '24px 28px' }}>
          {tab === 'overview' && <OverviewTab stats={stats} />}
          {tab === 'reports' && <ReportsTab adminId={user.id} />}
          {tab === 'users' && <UsersTab adminId={user.id} />}
          {tab === 'bans' && <BansTab adminId={user.id} />}
          {tab === 'audit' && <AuditTab />}
        </div>
      </main>
    </div>
  )
}
