import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabaseClient'
import {
  Briefcase,
  Music,
  Palette,
  Users,
  Ticket,
  RefreshCw,
  Search,
  CheckCircle2,
} from 'lucide-react'

const COMMITTEE_KEYWORDS = [
  'logistics',
  'stage decor',
  'entrance decor',
  'stalls',
  'hospitality',
  'discipline',
  'hut decor',
  'bommalu koluvu',
  'boundary decor',
  'photo booths',
]

const STATUS_OPTIONS = ['applied', 'shortlisted', 'selected', 'waitlisted', 'rejected']

function cleanRoleTitle(roleName = '') {
  const cleaned =
    String(roleName)
      .replace(/^\s*(?:[A-Z]{2,6}(?:_[A-Z0-9]+)*)\s*[·•\-–—:]+\s*/i, '')
      .trim() || roleName

  if (/boundary\s*decor/i.test(cleaned)) return 'Bommalu Koluvu'
  if (/fashion\s*show/i.test(cleaned)) return 'Traditional Walk'
  return cleaned
}

function getRoleTrackFromName(roleName = '') {
  const title = cleanRoleTitle(roleName).toLowerCase()
  if (/(rangoli|traditional\s*walk|fashion\s*show|dramatics|drama|skit|dance|music|kolattam)/.test(title)) {
    return 'perform'
  }
  const isCommittee = COMMITTEE_KEYWORDS.some(k => title.includes(k))
  return isCommittee ? 'committee' : 'perform'
}

function getAppTrack(app) {
  return getRoleTrackFromName(app?.volunteer_roles?.role_name || '')
}

function summarizeRoles(roles) {
  return roles.reduce(
    (acc, r) => {
      const total = Number(r.total_seats) || 0
      const filled = Number(r.filled_seats) || 0
      const left = Math.max(0, total - filled)
      acc.total += total
      acc.filled += filled
      acc.left += left
      return acc
    },
    { total: 0, filled: 0, left: 0 }
  )
}

export default function AdminPanel({ currentProfile, onDataChanged, rangoliCapacity = null }) {
  const [adminTrack, setAdminTrack] = useState('committee') // 'committee' | 'perform' | 'rangoli'
  const [applications, setApplications] = useState([])
  const [roles, setRoles] = useState([])
  const [rangoliSlots, setRangoliSlots] = useState([])
  const [searchQuery, setSearchQuery] = useState('')
  const [modeFilter, setModeFilter] = useState('all') // 'all' | 'solo' | 'team'
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')
  const [updatingId, setUpdatingId] = useState('')

  async function fetchAdminData() {
    setLoading(true)
    setErrorMsg('')

    const [appsRes, rolesRes, slotsRes] = await Promise.all([
      supabase
        .from('applications')
        .select('*, profiles(full_name, roll_no, phone, branch, year, campus), volunteer_roles(role_name, events(title, event_date))')
        .order('applied_at', { ascending: false }),
      supabase
        .from('volunteer_roles')
        .select('id, role_name, total_seats, filled_seats, event_id'),
      supabase
        .from('rangoli_slots')
        .select('*')
        .order('created_at', { ascending: false }),
    ])

    if (appsRes.error) {
      setErrorMsg(appsRes.error.message)
    } else {
      setApplications(appsRes.data || [])
    }

    if (!rolesRes.error) {
      setRoles(rolesRes.data || [])
    }

    if (slotsRes.error) {
      setErrorMsg(prev => (prev ? `${prev} • ${slotsRes.error.message}` : slotsRes.error.message))
    } else {
      setRangoliSlots(slotsRes.data || [])
    }

    setLoading(false)
  }

  useEffect(() => {
    fetchAdminData()
  }, [])

  const committeeApps = useMemo(
    () => applications.filter(app => getAppTrack(app) === 'committee'),
    [applications]
  )

  const performApps = useMemo(
    () => applications.filter(app => getAppTrack(app) === 'perform'),
    [applications]
  )

  const committeeRoles = useMemo(
    () => roles.filter(r => getRoleTrackFromName(r.role_name) === 'committee'),
    [roles]
  )

  const performRoles = useMemo(
    () => roles.filter(r => getRoleTrackFromName(r.role_name) === 'perform'),
    [roles]
  )

  const committeeSeatStats = useMemo(() => summarizeRoles(committeeRoles), [committeeRoles])
  const performSeatStats = useMemo(() => summarizeRoles(performRoles), [performRoles])

  const rangoliStats = useMemo(() => {
    const soloCount = rangoliSlots.filter(s => s.registration_mode === 'solo').length
    const teamCount = rangoliSlots.filter(s => s.registration_mode === 'team').length
    const totalSlots = rangoliSlots.length
    const totalParticipants = rangoliSlots.reduce((sum, s) => {
      const mates = Array.isArray(s.team_members) ? s.team_members.length : 0
      return sum + 1 + mates
    }, 0)
    const cap = Number(rangoliCapacity)
    const hasCap = Number.isFinite(cap) && cap > 0
    const left = hasCap ? Math.max(0, cap - totalSlots) : null
    return { soloCount, teamCount, totalSlots, totalParticipants, hasCap, cap, left }
  }, [rangoliSlots, rangoliCapacity])

  const roleBreakdown = useMemo(() => {
    const targetRoles = adminTrack === 'committee' ? committeeRoles : performRoles
    const countsByRoleId = applications.reduce((acc, app) => {
      acc[app.role_id] = (acc[app.role_id] || 0) + 1
      return acc
    }, {})

    return targetRoles.map(role => {
      const total = Number(role.total_seats) || 0
      const filled = Number(role.filled_seats) || 0
      const left = Math.max(0, total - filled)
      return {
        ...role,
        title: cleanRoleTitle(role.role_name),
        total,
        filled,
        left,
        appsCount: countsByRoleId[role.id] || 0,
      }
    })
  }, [adminTrack, committeeRoles, performRoles, applications])

  const filteredApps = useMemo(() => {
    const base = adminTrack === 'committee' ? committeeApps : performApps
    const q = searchQuery.trim().toLowerCase()
    if (!q) return base
    return base.filter(app => {
      const name = (app.profiles?.full_name || '').toLowerCase()
      const roll = (app.profiles?.roll_no || '').toLowerCase()
      const role = cleanRoleTitle(app.volunteer_roles?.role_name || '').toLowerCase()
      return name.includes(q) || roll.includes(q) || role.includes(q)
    })
  }, [adminTrack, committeeApps, performApps, searchQuery])

  const filteredRangoliSlots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return rangoliSlots.filter(slot => {
      if (modeFilter !== 'all' && slot.registration_mode !== modeFilter) return false
      if (!q) return true
      const membersMatch = Array.isArray(slot.team_members)
        ? slot.team_members.some(
            m =>
              String(m.full_name || '').toLowerCase().includes(q) ||
              String(m.roll_no || '').toLowerCase().includes(q) ||
              String(m.branch || '').toLowerCase().includes(q)
          )
        : false
      return (
        String(slot.slot_id || '').toLowerCase().includes(q) ||
        String(slot.lead_name || '').toLowerCase().includes(q) ||
        String(slot.lead_roll_no || '').toLowerCase().includes(q) ||
        String(slot.team_name || '').toLowerCase().includes(q) ||
        membersMatch
      )
    })
  }, [rangoliSlots, modeFilter, searchQuery])

  async function handleStatusChange(appId, nextStatus) {
    setUpdatingId(appId)
    const { error } = await supabase
      .from('applications')
      .update({ status: nextStatus })
      .eq('id', appId)

    setUpdatingId('')
    if (!error) {
      setApplications(prev =>
        prev.map(a => (a.id === appId ? { ...a, status: nextStatus } : a))
      )
      onDataChanged?.()
    }
  }

  return (
    <div className="space-y-6">
      {/* Unchanged Command Center Banner */}
      <div className="bg-linear-to-r from-[#0B1A5C] to-[#2F5BFF] text-white rounded-3xl px-6 py-5 shadow-[0_10px_25px_rgba(11,26,92,0.16)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono-tag text-[11px] uppercase tracking-wider text-[#D4F53C] font-bold">
            Coordinator Control • {currentProfile?.full_name}
          </p>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight mt-0.5">
            Admin Panel — Sankranthi Sambaralu 2027
          </h1>
        </div>
        <button
          type="button"
          onClick={fetchAdminData}
          className="px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* 3-Card Admin Selector (Matches Student View) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => setAdminTrack('committee')}
          className={`text-left rounded-3xl p-5 border-2 transition cursor-pointer flex items-center gap-4 ${
            adminTrack === 'committee'
              ? 'bg-[#0B1A5C] text-white border-[#0B1A5C] shadow-lg'
              : 'bg-white text-[#0B0F14] border-[#0B1A5C]/12 hover:border-[#2F5BFF]'
          }`}
        >
          <span
            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
              adminTrack === 'committee'
                ? 'bg-[#D4F53C] text-[#0B0F14]'
                : 'bg-[#EEF2FF] text-[#2F5BFF]'
            }`}
          >
            <Briefcase className="w-6 h-6" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-extrabold">Committee</h2>
              <span className="font-mono-tag text-xs font-bold px-2 py-0.5 rounded-full bg-[#D4F53C] text-[#0B0F14]">
                {committeeSeatStats.filled}/{committeeSeatStats.total}
              </span>
            </div>
            <p className={`text-xs mt-0.5 ${adminTrack === 'committee' ? 'text-white/80' : 'text-[#0B1A5C]/70'}`}>
              {committeeSeatStats.left} left • {committeeApps.length} applicants
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setAdminTrack('perform')}
          className={`text-left rounded-3xl p-5 border-2 transition cursor-pointer flex items-center gap-4 ${
            adminTrack === 'perform'
              ? 'bg-[#0B1A5C] text-white border-[#0B1A5C] shadow-lg'
              : 'bg-white text-[#0B0F14] border-[#0B1A5C]/12 hover:border-[#2F5BFF]'
          }`}
        >
          <span
            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
              adminTrack === 'perform'
                ? 'bg-[#D4F53C] text-[#0B0F14]'
                : 'bg-[#EEF2FF] text-[#2F5BFF]'
            }`}
          >
            <Music className="w-6 h-6" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-extrabold">Perform</h2>
              <span className="font-mono-tag text-xs font-bold px-2 py-0.5 rounded-full bg-[#D4F53C] text-[#0B0F14]">
                {performSeatStats.filled}/{performSeatStats.total}
              </span>
            </div>
            <p className={`text-xs mt-0.5 ${adminTrack === 'perform' ? 'text-white/80' : 'text-[#0B1A5C]/70'}`}>
              {performSeatStats.left} left • {performApps.length} applicants
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setAdminTrack('rangoli')}
          className={`text-left rounded-3xl p-5 border-2 transition cursor-pointer flex items-center gap-4 ${
            adminTrack === 'rangoli'
              ? 'bg-[#0B1A5C] text-white border-[#0B1A5C] shadow-lg'
              : 'bg-white text-[#0B0F14] border-[#0B1A5C]/12 hover:border-[#2F5BFF]'
          }`}
        >
          <span
            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
              adminTrack === 'rangoli'
                ? 'bg-[#D4F53C] text-[#0B0F14]'
                : 'bg-[#EEF2FF] text-[#2F5BFF]'
            }`}
          >
            <Palette className="w-6 h-6" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-extrabold">Rangoli Slots</h2>
              <span className="font-mono-tag text-xs font-bold px-2 py-0.5 rounded-full bg-[#D4F53C] text-[#0B0F14]">
                {rangoliStats.hasCap ? `${rangoliStats.totalSlots}/${rangoliStats.cap}` : `${rangoliStats.totalSlots} booked`}
              </span>
            </div>
            <p className={`text-xs mt-0.5 ${adminTrack === 'rangoli' ? 'text-white/80' : 'text-[#0B1A5C]/70'}`}>
              8th Jan 2027 • {rangoliStats.soloCount} Solo, {rangoliStats.teamCount} Team
              {rangoliStats.hasCap ? ` • ${rangoliStats.left} left` : ' • Open cap'}
            </p>
          </div>
        </button>
      </div>

      {/* Track Analysis Strip */}
      {adminTrack === 'rangoli' ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white rounded-2xl border border-[#0B1A5C]/12 p-4">
            <p className="text-[11px] font-bold uppercase text-[#0B1A5C]/65">Slots Booked</p>
            <p className="font-mono-tag text-xl font-extrabold text-[#0B1A5C] mt-0.5">
              {rangoliStats.hasCap ? `${rangoliStats.totalSlots} / ${rangoliStats.cap}` : rangoliStats.totalSlots}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-[#0B1A5C]/12 p-4">
            <p className="text-[11px] font-bold uppercase text-[#0B1A5C]/65">Solo Entries</p>
            <p className="font-mono-tag text-xl font-extrabold text-[#0B1A5C] mt-0.5">
              {rangoliStats.soloCount}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-[#0B1A5C]/12 p-4">
            <p className="text-[11px] font-bold uppercase text-[#0B1A5C]/65">Team Entries</p>
            <p className="font-mono-tag text-xl font-extrabold text-[#0B1A5C] mt-0.5">
              {rangoliStats.teamCount}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-[#0B1A5C]/12 p-4">
            <p className="text-[11px] font-bold uppercase text-[#0B1A5C]/65">
              {rangoliStats.hasCap ? 'Slots Left' : 'Total Students'}
            </p>
            <p className="font-mono-tag text-xl font-extrabold text-[#0B1A5C] mt-0.5">
              {rangoliStats.hasCap ? rangoliStats.left : rangoliStats.totalParticipants}
            </p>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-[#0B1A5C]/12 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[#0B1A5C] uppercase tracking-wider">
              {adminTrack === 'committee' ? 'Committee' : 'Perform'} Seat Analysis
            </h3>
            <span className="font-mono-tag text-xs font-bold bg-[#EEF2FF] text-[#0B1A5C] px-3 py-1 rounded-full">
              Filled: {adminTrack === 'committee' ? committeeSeatStats.filled : performSeatStats.filled} /{' '}
              {adminTrack === 'committee' ? committeeSeatStats.total : performSeatStats.total} • Left:{' '}
              {adminTrack === 'committee' ? committeeSeatStats.left : performSeatStats.left}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {roleBreakdown.map(r => (
              <div
                key={r.id}
                className="rounded-2xl border border-[#0B1A5C]/12 bg-[#F5F7FF]/60 px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#0B0F14] truncate">{r.title}</p>
                  <p className="text-[11px] text-[#0B1A5C]/70">{r.appsCount} applied</p>
                </div>
                <span
                  className={`font-mono-tag text-[11px] font-bold px-2.5 py-1 rounded-full shrink-0 ${
                    r.left > 0 ? 'bg-[#D4F53C] text-[#0B0F14]' : 'bg-amber-100 text-[#0B0F14]'
                  }`}
                >
                  {r.filled}/{r.total} • {r.left} left
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-[#0B1A5C]/12 p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#0B1A5C]/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={
              adminTrack === 'rangoli'
                ? 'Search by slot ID (001), lead, team name, or teammate roll no...'
                : 'Search by student name, roll number, or role...'
            }
            className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-[#0B1A5C]/20 bg-[#F5F7FF] text-sm focus:bg-white focus:border-[#2F5BFF] focus:outline-none"
          />
        </div>

        {adminTrack === 'rangoli' && (
          <div className="flex items-center gap-1.5">
            {['all', 'solo', 'team'].map(mode => (
              <button
                key={mode}
                type="button"
                onClick={() => setModeFilter(mode)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold capitalize border transition cursor-pointer ${
                  modeFilter === mode
                    ? 'bg-[#0B1A5C] text-white border-[#0B1A5C]'
                    : 'bg-[#F5F7FF] text-[#0B1A5C] border-[#0B1A5C]/15'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-3xl border border-[#0B1A5C]/12 p-10 text-center text-sm font-semibold text-[#0B1A5C]">
          Loading records...
        </div>
      ) : adminTrack === 'rangoli' ? (
        <div className="space-y-3">
          {filteredRangoliSlots.length === 0 ? (
            <div className="bg-white rounded-3xl border border-[#0B1A5C]/12 p-10 text-center text-sm text-[#0B1A5C]/70">
              No Rangoli slot bookings match your filter.
            </div>
          ) : (
            filteredRangoliSlots.map(slot => (
              <div
                key={slot.id}
                className="bg-white rounded-3xl border border-[#0B1A5C]/12 p-5 space-y-3 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="font-mono-tag text-sm font-extrabold px-3 py-1 rounded-full bg-[#D4F53C] text-[#0B0F14] inline-flex items-center gap-1.5">
                      <Ticket className="w-4 h-4" />
                      Slot #{slot.slot_id}
                    </span>
                    <span className="text-xs font-bold uppercase px-2.5 py-1 rounded-full bg-[#EEF2FF] text-[#0B1A5C]">
                      {slot.registration_mode === 'team'
                        ? `Team: ${slot.team_name || 'Unnamed'}`
                        : 'Solo Entry'}
                    </span>
                  </div>
                  <span className="font-mono-tag text-xs text-[#0B1A5C]/70">
                    {slot.event_date || '2027-01-08'}
                  </span>
                </div>

                <div className="text-xs text-[#0B0F14] flex flex-wrap gap-x-4 gap-y-1">
                  <span>
                    <strong>Lead:</strong> {slot.lead_name} ({slot.lead_roll_no})
                  </span>
                  <span>
                    <strong>Branch/Year:</strong> {slot.lead_branch} • Y{slot.lead_year}
                  </span>
                  <span>
                    <strong>Phone:</strong> {slot.lead_phone}
                  </span>
                </div>

                {slot.registration_mode === 'team' && Array.isArray(slot.team_members) && slot.team_members.length > 0 && (
                  <div className="rounded-2xl bg-[#F5F7FF] border border-[#0B1A5C]/10 p-3 space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B1A5C] inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-[#2F5BFF]" />
                      Team Mates ({slot.team_members.length})
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {slot.team_members.map((m, i) => (
                        <div
                          key={i}
                          className="bg-white rounded-xl border border-[#0B1A5C]/12 px-3 py-2 text-xs text-[#0B0F14]"
                        >
                          <strong>{m.full_name}</strong> — Year {m.year} • {m.branch} •{' '}
                          <span className="font-mono-tag">{m.roll_no}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {slot.pitch && (
                  <p className="text-xs text-[#0B1A5C]/75 bg-slate-50 rounded-xl px-3 py-2">
                    <strong>Note:</strong> {slot.pitch}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredApps.length === 0 ? (
            <div className="bg-white rounded-3xl border border-[#0B1A5C]/12 p-10 text-center text-sm text-[#0B1A5C]/70">
              No {adminTrack} applications found.
            </div>
          ) : (
            filteredApps.map(app => (
              <div
                key={app.id}
                className="bg-white rounded-3xl border border-[#0B1A5C]/12 p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-extrabold text-[#0B0F14]">
                      {app.profiles?.full_name || 'Student'}
                    </h3>
                    <span className="font-mono-tag text-xs bg-[#EEF2FF] text-[#0B1A5C] px-2 py-0.5 rounded-full">
                      {app.profiles?.roll_no}
                    </span>
                    {app.profiles?.campus && (
                      <span className="font-mono-tag text-xs bg-[#D4F53C] text-[#0B0F14] px-2 py-0.5 rounded-full">
                        {app.profiles?.campus}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#0B1A5C]/75">
                    <strong>Role:</strong> {cleanRoleTitle(app.volunteer_roles?.role_name || 'Role')} •{' '}
                    {app.profiles?.branch} Y{app.profiles?.year} • {app.profiles?.phone}
                  </p>
                  {app.pitch && (
                    <p className="text-xs text-[#0B1A5C]/70 italic">&ldquo;{app.pitch}&rdquo;</p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {updatingId === app.id && (
                    <CheckCircle2 className="w-4 h-4 text-[#2F5BFF] animate-pulse" />
                  )}
                  <select
                    value={app.status || 'applied'}
                    disabled={updatingId === app.id}
                    onChange={e => handleStatusChange(app.id, e.target.value)}
                    className="px-3 py-1.5 rounded-full border border-[#0B1A5C]/20 bg-[#F5F7FF] text-xs font-bold text-[#0B0F14] capitalize cursor-pointer"
                  >
                    {STATUS_OPTIONS.map(st => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}
