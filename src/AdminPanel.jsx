import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

const YEAR_OPTIONS = [1, 2, 3, 4]
const STATUS_OPTIONS = ['applied', 'shortlisted', 'selected', 'waitlisted', 'rejected']

const STATUS_BADGE = {
  applied: 'bg-[#EEF2FF] text-[#0B1A5C] border-[#2F5BFF]/25',
  shortlisted: 'bg-[#2F5BFF]/12 text-[#2F5BFF] border-[#2F5BFF]/30',
  selected: 'bg-[#D4F53C] text-[#0B0F14] border-[#0B0F14]/15',
  waitlisted: 'bg-amber-100 text-[#0B0F14] border-amber-300',
  rejected: 'bg-rose-100 text-rose-900 border-rose-200',
}

export default function AdminPanel({ currentProfile, onDataChanged }) {
  const [events, setEvents] = useState([])
  const [roles, setRoles] = useState([])
  const [applications, setApplications] = useState([])
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  // Create / Edit Event form
  const [editingEventId, setEditingEventId] = useState(null)
  const [eventTitle, setEventTitle] = useState('')
  const [eventDesc, setEventDesc] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [eventStatus, setEventStatus] = useState('open')

  // Create Volunteer Role form
  const [selectedEventId, setSelectedEventId] = useState('')
  const [roleName, setRoleName] = useState('')
  const [roleDesc, setRoleDesc] = useState('')
  const [maxVacancies, setMaxVacancies] = useState(3)
  const [allowedYears, setAllowedYears] = useState([1, 2, 3, 4])
  const [requiredSkill, setRequiredSkill] = useState('')

  // Batch Handover / Role Promotion form
  const [targetEmail, setTargetEmail] = useState('')
  const [targetRole, setTargetRole] = useState('committee_lead')

  async function loadAdminData() {
    setLoading(true)
    setErrorMsg('')

    const [{ data: evData, error: evErr }, { data: roleData, error: roleErr }, { data: appData, error: appErr }] =
      await Promise.all([
        supabase.from('events').select('*').order('created_at', { ascending: false }),
        supabase.from('volunteer_roles').select('*').order('created_at', { ascending: false }),
        supabase
          .from('applications')
          .select('*, profiles(full_name, email, roll_no, year, branch), volunteer_roles(role_name, event_id)')
          .order('applied_at', { ascending: false }),
      ])

    if (evErr || roleErr || appErr) {
      setErrorMsg(evErr?.message || roleErr?.message || appErr?.message || 'Failed to load admin data')
    } else {
      setEvents(evData || [])
      setRoles(roleData || [])
      setApplications(appData || [])
      if (evData?.length && !selectedEventId) {
        setSelectedEventId(evData[0].id)
      }
    }
    setLoading(false)
  }

  useEffect(() => {
    loadAdminData()
  }, [])

  function toggleYear(yr) {
    setAllowedYears((prev) =>
      prev.includes(yr) ? prev.filter((item) => item !== yr) : [...prev, yr].sort((a, b) => a - b)
    )
  }

  function startEditEvent(ev) {
    setEditingEventId(ev.id)
    setEventTitle(ev.title || '')
    setEventDesc(ev.description || '')
    setEventDate(ev.event_date || '')
    setEventStatus(ev.status || 'open')
    setMessage('')
    setErrorMsg('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function cancelEditEvent() {
    setEditingEventId(null)
    setEventTitle('')
    setEventDesc('')
    setEventDate('')
    setEventStatus('open')
  }

  async function handleSaveEvent(e) {
    e.preventDefault()
    setMessage('')
    setErrorMsg('')

    if (!eventTitle.trim() || !eventDate) {
      setErrorMsg('Please provide an event title and event date.')
      return
    }

    const payload = {
      title: eventTitle.trim(),
      description: eventDesc.trim(),
      event_date: eventDate,
      status: eventStatus,
    }

    if (editingEventId) {
      const { error } = await supabase
        .from('events')
        .update(payload)
        .eq('id', editingEventId)

      if (error) {
        setErrorMsg(error.message)
        return
      }

      cancelEditEvent()
      setMessage('Event updated successfully.')
    } else {
      const { data, error } = await supabase
        .from('events')
        .insert([payload])
        .select()
        .single()

      if (error) {
        setErrorMsg(error.message)
        return
      }

      cancelEditEvent()
      if (data?.id) setSelectedEventId(data.id)
      setMessage('Event created successfully.')
    }

    await loadAdminData()
    onDataChanged?.()
  }

  async function handleCreateRole(e) {
    e.preventDefault()
    setMessage('')
    setErrorMsg('')

    if (!selectedEventId || !roleName.trim() || Number(maxVacancies) < 1) {
      setErrorMsg('Select an event, enter a role name, and set vacancies to at least 1.')
      return
    }

    const { error } = await supabase.from('volunteer_roles').insert([
      {
        event_id: selectedEventId,
        role_name: roleName.trim(),
        description: roleDesc.trim(),
        max_vacancies: Number(maxVacancies),
        filled_count: 0,
        allowed_years: allowedYears.length ? allowedYears : [1, 2, 3, 4],
        required_skill: requiredSkill.trim() || null,
      },
    ])

    if (error) {
      setErrorMsg(error.message)
      return
    }

    setRoleName('')
    setRoleDesc('')
    setMaxVacancies(3)
    setRequiredSkill('')
    setMessage('Volunteer role added with seat limit.')
    await loadAdminData()
    onDataChanged?.()
  }

  async function handleStatusChange(appId, newStatus) {
    setMessage('')
    setErrorMsg('')

    const { error } = await supabase
      .from('applications')
      .update({ status: newStatus })
      .eq('id', appId)

    if (error) {
      setErrorMsg(error.message)
      return
    }

    setApplications((prev) =>
      prev.map((item) => (item.id === appId ? { ...item, status: newStatus } : item))
    )
    setMessage(`Updated application status to "${newStatus}".`)
    onDataChanged?.()
  }

  async function handlePromoteUser(e) {
    e.preventDefault()
    setMessage('')
    setErrorMsg('')

    const cleanEmail = targetEmail.trim().toLowerCase()
    if (!cleanEmail) {
      setErrorMsg('Enter a student email to promote.')
      return
    }

    const { data, error } = await supabase
      .from('profiles')
      .update({ role: targetRole })
      .ilike('email', cleanEmail)
      .select()

    if (error) {
      setErrorMsg(error.message)
      return
    }

    if (!data || data.length === 0) {
      setErrorMsg('No profile found with that email. The student must complete their profile first.')
      return
    }

    setTargetEmail('')
    setMessage(`Updated ${cleanEmail} to "${targetRole}".`)
  }

  if (loading) {
    return (
      <div className="py-12 text-center text-[#0B1A5C] font-medium">
        Loading Committee Admin Panel...
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {/* Header Banner */}
      <div className="brand-hero-gradient rounded-2xl p-6 text-white flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div>
          <span className="font-mono-tag text-[11px] uppercase tracking-widest text-[#D4F53C]">
            Command Center
          </span>
          <h2 className="text-2xl font-extrabold tracking-tight mt-0.5">
            Committee Admin Panel<span className="text-[#D4F53C]">.</span>
          </h2>
          <p className="text-sm text-white/80 mt-1">
            Signed in as <span className="font-semibold text-white">{currentProfile?.full_name}</span>{' '}
            <span className="ml-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-[#D4F53C] text-[#0B0F14]">
              {currentProfile?.role}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={loadAdminData}
          className="px-4 py-2 rounded-full bg-[#D4F53C] text-[#0B0F14] text-xs font-bold tracking-wide hover:brightness-95 transition cursor-pointer"
        >
          Refresh Data
        </button>
      </div>

      {message && (
        <div className="p-3.5 rounded-xl bg-[#D4F53C]/35 border border-[#0B0F14]/15 text-[#0B0F14] text-sm font-medium">
          {message}
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-medium">
          {errorMsg}
        </div>
      )}

      {/* Create / Edit Event + Add Role */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveEvent} className="bg-white p-6 rounded-2xl border border-[#0B1A5C]/12 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-[#0B0F14] text-lg tracking-tight">
              {editingEventId ? 'Edit Event Details' : '1. Create New Event'}
            </h3>
            {editingEventId && (
              <button
                type="button"
                onClick={cancelEditEvent}
                className="text-xs font-semibold text-[#2F5BFF] hover:underline cursor-pointer"
              >
                Cancel edit
              </button>
            )}
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
              Event Title
            </label>
            <input
              type="text"
              value={eventTitle}
              onChange={(e) => setEventTitle(e.target.value)}
              placeholder="e.g., Sankranthi Sambaraalu 2027"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 text-sm text-[#0B0F14] focus:outline-none focus:border-[#2F5BFF]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
                Event Date
              </label>
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 text-sm text-[#0B0F14] focus:outline-none focus:border-[#2F5BFF]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
                Status
              </label>
              <select
                value={eventStatus}
                onChange={(e) => setEventStatus(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 text-sm text-[#0B0F14] bg-white focus:outline-none focus:border-[#2F5BFF]"
              >
                <option value="open">open</option>
                <option value="draft">draft</option>
                <option value="closed">closed</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
              Description
            </label>
            <textarea
              rows={2}
              value={eventDesc}
              onChange={(e) => setEventDesc(e.target.value)}
              placeholder="Brief overview of the event..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 text-sm text-[#0B0F14] focus:outline-none focus:border-[#2F5BFF]"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 px-5 rounded-full bg-[#2F5BFF] text-white text-sm font-bold hover:bg-[#0B1A5C] transition cursor-pointer"
          >
            {editingEventId ? 'Save Event Changes' : 'Publish Event'}
          </button>
        </form>

        <form onSubmit={handleCreateRole} className="bg-white p-6 rounded-2xl border border-[#0B1A5C]/12 shadow-xs space-y-4">
          <h3 className="font-bold text-[#0B0F14] text-lg tracking-tight">2. Add Volunteer Role & Seat Limit</h3>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
              Select Event
            </label>
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 text-sm text-[#0B0F14] bg-white focus:outline-none focus:border-[#2F5BFF]"
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title} ({ev.status})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
                Role Name
              </label>
              <input
                type="text"
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                placeholder="e.g., Decoration Team"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 text-sm text-[#0B0F14] focus:outline-none focus:border-[#2F5BFF]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
                Max Seats
              </label>
              <input
                type="number"
                min={1}
                value={maxVacancies}
                onChange={(e) => setMaxVacancies(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 text-sm text-[#0B0F14] focus:outline-none focus:border-[#2F5BFF]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
              Preferred / Required Skill (Optional)
            </label>
            <input
              type="text"
              value={requiredSkill}
              onChange={(e) => setRequiredSkill(e.target.value)}
              placeholder="e.g., Good at art and crafts (leave blank if open to all)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 text-sm text-[#0B0F14] focus:outline-none focus:border-[#2F5BFF]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
              Allowed Years
            </label>
            <div className="flex flex-wrap gap-4">
              {YEAR_OPTIONS.map((yr) => (
                <label key={yr} className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0B0F14] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowedYears.includes(yr)}
                    onChange={() => toggleYear(yr)}
                    className="accent-[#2F5BFF]"
                  />
                  Year {yr}
                </label>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
              Role Description
            </label>
            <input
              type="text"
              value={roleDesc}
              onChange={(e) => setRoleDesc(e.target.value)}
              placeholder="Responsibilities and shift details..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 text-sm text-[#0B0F14] focus:outline-none focus:border-[#2F5BFF]"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 px-5 rounded-full bg-[#D4F53C] text-[#0B0F14] text-sm font-extrabold hover:brightness-95 transition cursor-pointer"
          >
            Add Volunteer Role
          </button>
        </form>
      </div>

      {/* Published Events List with Edit Button */}
      <div className="bg-white p-6 rounded-2xl border border-[#0B1A5C]/12 shadow-xs space-y-3">
        <h3 className="font-bold text-[#0B0F14] text-lg tracking-tight">Published Events ({events.length})</h3>
        {events.length === 0 ? (
          <p className="text-sm text-[#0B1A5C]/70">No events created yet.</p>
        ) : (
          <div className="divide-y divide-[#0B1A5C]/10">
            {events.map((ev) => (
              <div key={ev.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div>
                  <div className="font-bold text-[#0B0F14]">{ev.title}</div>
                  <div className="text-xs text-[#0B1A5C]/75 mt-0.5">
                    <span className="font-mono-tag">{ev.event_date}</span> · Status:{' '}
                    <span className="font-semibold capitalize text-[#2F5BFF]">{ev.status}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => startEditEvent(ev)}
                  className="px-4 py-1.5 rounded-full border border-[#0B0F14] text-[#0B0F14] hover:bg-[#0B0F14] hover:text-white text-xs font-bold transition cursor-pointer"
                >
                  Edit Event
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Roles Overview */}
      <div className="bg-white p-6 rounded-2xl border border-[#0B1A5C]/12 shadow-xs space-y-3">
        <h3 className="font-bold text-[#0B0F14] text-lg tracking-tight">
          Active Roles & Seat Occupancy ({roles.length})
        </h3>
        <div className="divide-y divide-[#0B1A5C]/10">
          {roles.map((r) => {
            const ev = events.find((item) => item.id === r.event_id)
            return (
              <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <span className="font-bold text-[#0B0F14]">{r.role_name}</span>
                  <span className="text-[#0B1A5C]/70"> · {ev?.title || 'Event'}</span>
                  {r.required_skill && (
                    <span className="ml-2 px-2.5 py-0.5 text-xs font-semibold rounded-full bg-[#EEF2FF] text-[#2F5BFF] border border-[#2F5BFF]/20">
                      {r.required_skill}
                    </span>
                  )}
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#0B1A5C] text-white">
                  {r.filled_count} / {r.max_vacancies} filled
                </span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Applicants Table */}
      <div className="bg-white p-6 rounded-2xl border border-[#0B1A5C]/12 shadow-xs space-y-3">
        <h3 className="font-bold text-[#0B0F14] text-lg tracking-tight">
          Student Applications ({applications.length})
        </h3>
        {applications.length === 0 ? (
          <p className="text-sm text-[#0B1A5C]/70">No applications submitted yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#0B1A5C]/15 text-xs uppercase tracking-wider text-[#0B1A5C]">
                  <th className="py-2.5 pr-4">Student</th>
                  <th className="py-2.5 pr-4">Role</th>
                  <th className="py-2.5 pr-4">Pitch Note</th>
                  <th className="py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0B1A5C]/10">
                {applications.map((app) => (
                  <tr key={app.id}>
                    <td className="py-3 pr-4">
                      <div className="font-bold text-[#0B0F14]">{app.profiles?.full_name || 'Student'}</div>
                      <div className="font-mono-tag text-xs text-[#0B1A5C]/70">
                        {app.profiles?.roll_no} · Yr {app.profiles?.year} · {app.profiles?.branch}
                      </div>
                    </td>
                    <td className="py-3 pr-4 font-semibold text-[#0B1A5C]">
                      {app.volunteer_roles?.role_name || 'Role'}
                    </td>
                    <td className="py-3 pr-4 text-[#0B0F14]/80 max-w-xs">
                      {app.pitch_note || <span className="italic text-[#0B1A5C]/45">No note</span>}
                    </td>
                    <td className="py-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold border capitalize ${
                            STATUS_BADGE[app.status] || 'bg-slate-100 text-slate-800 border-slate-200'
                          }`}
                        >
                          {app.status}
                        </span>
                        <select
                          value={app.status}
                          onChange={(e) => handleStatusChange(app.id, e.target.value)}
                          className="px-2.5 py-1 rounded-lg border border-[#0B1A5C]/20 bg-white text-xs font-semibold text-[#0B0F14]"
                        >
                          {STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Batch Handover */}
      <form onSubmit={handlePromoteUser} className="bg-white p-6 rounded-2xl border border-[#0B1A5C]/12 shadow-xs space-y-3">
        <h3 className="font-bold text-[#0B0F14] text-lg tracking-tight">
          Batch Handover / Promote Committee Member
        </h3>
        <p className="text-xs text-[#0B1A5C]/75">
          Promote a student who has already completed their profile to{' '}
          <code className="bg-[#EEF2FF] text-[#0B1A5C] px-1.5 py-0.5 rounded">committee_lead</code> or{' '}
          <code className="bg-[#EEF2FF] text-[#0B1A5C] px-1.5 py-0.5 rounded">super_admin</code>.
        </p>
        <div className="flex flex-wrap gap-3">
          <input
            type="email"
            value={targetEmail}
            onChange={(e) => setTargetEmail(e.target.value)}
            placeholder="incoming.lead@college.edu.in"
            className="flex-1 min-w-55 px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 text-sm text-[#0B0F14] focus:outline-none focus:border-[#2F5BFF]"
          />
          <select
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 text-sm font-semibold text-[#0B0F14] bg-white"
          >
            <option value="committee_lead">committee_lead</option>
            <option value="super_admin">super_admin</option>
          </select>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-full bg-[#0B0F14] text-[#D4F53C] text-sm font-bold hover:bg-[#0B1A5C] transition cursor-pointer"
          >
            Update Role
          </button>
        </div>
      </form>
    </div>
  )
}