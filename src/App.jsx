import { useState, useEffect, useMemo } from 'react'
import { supabase } from './supabaseClient'
import AdminPanel from './AdminPanel'
import AuthView from './AuthView'
import {
  CheckCircle2,
  Users,
  Calendar,
  Briefcase,
  LogOut,
  Sparkles,
  Clock,
  ShieldCheck,
  Pencil,
  Music,
  Ticket,
  Plus,
  Trash2,
  Palette,
} from 'lucide-react'

const SKILL_OPTIONS = [
  'Anchoring',
  'Public Speaking',
  'Canva / Design',
  'Video Editing',
  'Coding / Tech',
  'Logistics & Crowd',
  'Photography',
  'Hospitality',
]
const BRANCH_OPTIONS = ['CSE', 'AI & DS', 'CSM', 'CSC', 'CAI', 'CSD']
const CAMPUS_OPTIONS = ['KIET', 'KIET+', 'KIEW']
const RESIDENCE_OPTIONS = ['Hosteler', 'Dayscholar']
const PROGRAM_OPTIONS = ['Diploma', 'B.Tech', 'MBA', 'MCA', 'M.Tech']
const YEAR_OPTIONS = [1, 2, 3, 4]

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

const APP_STATUS_BADGE = {
  applied: 'bg-[#EEF2FF] text-[#0B1A5C] border-[#2F5BFF]/20',
  shortlisted: 'bg-[#2F5BFF]/12 text-[#2F5BFF] border-[#2F5BFF]/30',
  selected: 'bg-[#D4F53C] text-[#0B0F14] border-[#0B0F14]/15',
  waitlisted: 'bg-amber-100 text-[#0B0F14] border-amber-300',
  rejected: 'bg-rose-100 text-rose-900 border-rose-200',
}

function cleanRoleTitle(roleName = '') {
  const cleaned =
    String(roleName)
      .replace(/^\s*(?:[A-Z]{2,6}(?:_[A-Z0-9]+)*)\s*[·•\-–—:]+\s*/i, '')
      .trim() || roleName

  if (/boundary\s*decor/i.test(cleaned)) {
    return 'Bommalu Koluvu'
  }
  if (/fashion\s*show/i.test(cleaned)) {
    return 'Traditional Walk'
  }
  return cleaned
}

function isRangoliRole(role) {
  return cleanRoleTitle(role?.role_name || '').toLowerCase().includes('rangoli')
}

function getRoleTrack(role) {
  const title = cleanRoleTitle(role?.role_name || '').toLowerCase()

  if (/(rangoli|traditional\s*walk|fashion\s*show|dramatics|drama|skit|dance|music|kolattam)/.test(title)) {
    return 'perform'
  }

  const isCommittee = COMMITTEE_KEYWORDS.some(keyword => title.includes(keyword))
  return isCommittee ? 'committee' : 'perform'
}

function getRemainingSeats(role, filledByRoleId = {}) {
  const totalRaw = Number(role?.total_seats ?? role?.seats_total ?? role?.capacity ?? 0)
  const total = Number.isFinite(totalRaw) && totalRaw > 0 ? totalRaw : 0

  const hasRpcFilled =
    role?.id &&
    filledByRoleId &&
    Object.prototype.hasOwnProperty.call(filledByRoleId, role.id) &&
    Number.isFinite(Number(filledByRoleId[role.id]))

  const hasExplicitFilled =
    role?.filled_seats !== undefined &&
    role?.filled_seats !== null &&
    Number.isFinite(Number(role.filled_seats))

  const fallbackFilled = Number(role?.selected_count ?? 0)
  const filled = hasRpcFilled
    ? Number(filledByRoleId[role.id])
    : hasExplicitFilled
      ? Number(role.filled_seats)
      : Number.isFinite(fallbackFilled) && fallbackFilled > 0
        ? fallbackFilled
        : 0

  return {
    total,
    filled,
    left: Math.max(0, total - filled),
  }
}

function normalizePhone(raw) {
  return String(raw || '').replace(/\D/g, '').slice(-10)
}

function isProfileComplete(profile) {
  const digits = normalizePhone(profile?.phone)
  return Boolean(
    profile?.full_name?.trim() &&
      profile?.roll_no?.trim() &&
      digits.length === 10 &&
      profile?.campus?.trim() &&
      profile?.program?.trim() &&
      profile?.residence_type?.trim() &&
      profile?.branch?.trim() &&
      Number(profile?.year) > 0
  )
}

function createEmptyMember(defaultBranch = 'AI & DS', defaultYear = 2) {
  return {
    full_name: '',
    year: Number(defaultYear) || 2,
    branch: defaultBranch || 'AI & DS',
    roll_no: '',
    phone: '',
  }
}

async function generateSlotNumber(offset = 0) {
  const { data } = await supabase.from('rangoli_slots').select('slot_id')

  let maxNum = 0
  for (const row of data || []) {
    const match = String(row.slot_id || '').match(/(\d{1,3})$/)
    if (match) {
      maxNum = Math.max(maxNum, Number(match[1]))
    }
  }

  const candidate = maxNum + 1 + offset
  const nextNum = candidate > 999 ? candidate % 999 || 1 : candidate
  return String(nextNum).padStart(3, '0')
}

export default function App() {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [viewMode, setViewMode] = useState('student')

  // Profile setup & edit state
  const [fullName, setFullName] = useState('')
  const [rollNo, setRollNo] = useState('')
  const [phone, setPhone] = useState('')
  const [campus, setCampus] = useState('KIET')
  const [program, setProgram] = useState('B.Tech')
  const [residenceType, setResidenceType] = useState('Dayscholar')
  const [year, setYear] = useState(2)
  const [branch, setBranch] = useState('AI & DS')
  const [skills, setSkills] = useState([])
  const [setupError, setSetupError] = useState('')

  // Edit profile modal state
  const [editingProfile, setEditingProfile] = useState(false)
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileError, setProfileError] = useState('')

  // Portal tabs & data
  const [activeTab, setActiveTab] = useState('roles')
  const [selectedTrack, setSelectedTrack] = useState(null)
  const [showAgenda, setShowAgenda] = useState(false)
  const [events, setEvents] = useState([])
  const [myApps, setMyApps] = useState([])
  const [filledByRoleId, setFilledByRoleId] = useState({})

  // Apply / Rangoli slot booking modal state
  const [applyingRole, setApplyingRole] = useState(null)
  const [pitchNote, setPitchNote] = useState('')
  const [registrationMode, setRegistrationMode] = useState('solo') // 'solo' | 'team'
  const [teamName, setTeamName] = useState('')
  const [teamMembers, setTeamMembers] = useState([createEmptyMember()])
  const [bookedSlotNumber, setBookedSlotNumber] = useState('')
  const [applyError, setApplyError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const isAdmin = profile?.role === 'committee_lead' || profile?.role === 'super_admin'

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      if (session) loadUserData(session.user)
      else setLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      if (session) loadUserData(session.user)
      else {
        setProfile(null)
        setViewMode('student')
        setLoading(false)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  async function loadUserData(user) {
    setLoading(true)
    const { data: prof } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle()
    setProfile(prof || null)

    if (!prof || !isProfileComplete(prof)) {
      setFullName(prof?.full_name || user?.user_metadata?.full_name || '')
      setRollNo(prof?.roll_no || '')
      setPhone(prof?.phone || user?.user_metadata?.phone || '')
      setCampus(prof?.campus || 'KIET')
      setProgram(prof?.program || 'B.Tech')
      setResidenceType(prof?.residence_type || 'Dayscholar')
      setYear(prof?.year || 2)
      setBranch(prof?.branch || 'AI & DS')
      setSkills(Array.isArray(prof?.skills) ? prof.skills : [])
    }

    if (prof) {
      await refreshDashboardData(user.id)
    }
    setLoading(false)
  }

  async function refreshDashboardData(userId = profile?.id || session?.user?.id) {
    if (!userId) return
    await Promise.all([fetchEvents(), fetchMyApplications(userId), fetchRoleOccupancy()])
  }

  async function fetchEvents() {
    const { data } = await supabase
      .from('events')
      .select('*, volunteer_roles(*)')
      .order('event_date', { ascending: true })
    setEvents(data || [])
  }

  async function fetchRoleOccupancy() {
    const { data, error } = await supabase.rpc('get_role_occupancy')
    if (!error && Array.isArray(data)) {
      const counts = {}
      for (const row of data) {
        if (!row?.role_id) continue
        counts[row.role_id] = Number(row.selected_count ?? 0)
      }
      setFilledByRoleId(counts)
      return
    }

    const { data: fallback } = await supabase.from('applications').select('role_id, status')
    if (!Array.isArray(fallback)) return
    const counts = {}
    for (const row of fallback) {
      if (!row?.role_id || row.status !== 'selected') continue
      counts[row.role_id] = (counts[row.role_id] || 0) + 1
    }
    setFilledByRoleId(counts)
  }

  async function fetchMyApplications(userId) {
    const { data } = await supabase
      .from('applications')
      .select('*, volunteer_roles(role_name, events(title, event_date))')
      .eq('user_id', userId)
      .order('applied_at', { ascending: false })
    setMyApps(data || [])
  }

  function findRangoliRole() {
    for (const ev of events) {
      const match = (ev.volunteer_roles || []).find(r => isRangoliRole(r))
      if (match) return match
    }
    return null
  }

  async function handleSaveProfile(e) {
    e.preventDefault()
    setSetupError('')

    const cleanName = fullName.trim()
    const cleanRoll = rollNo.trim().toUpperCase()
    const cleanPhone = normalizePhone(phone)

    if (!cleanName || !cleanRoll) {
      setSetupError('Full Name and Roll Number are required.')
      return
    }
    if (cleanPhone.length !== 10) {
      setSetupError('Enter a valid 10-digit mobile number.')
      return
    }

    setSavingProfile(true)
    const { data, error } = await supabase
      .from('profiles')
      .upsert(
        {
          id: session.user.id,
          email: session.user.email,
          full_name: cleanName,
          roll_no: cleanRoll,
          phone: cleanPhone,
          campus,
          program,
          residence_type: residenceType,
          year: Number(year),
          branch,
          skills,
        },
        { onConflict: 'id' }
      )
      .select()
      .single()

    setSavingProfile(false)

    if (error) {
      setSetupError(error.message)
    } else {
      setProfile(data)
      await refreshDashboardData(session.user.id)
    }
  }

  function openEditProfile() {
    if (!profile) return
    setFullName(profile.full_name || '')
    setRollNo(profile.roll_no || '')
    setPhone(profile.phone || '')
    setCampus(profile.campus || 'KIET')
    setProgram(profile.program || 'B.Tech')
    setResidenceType(profile.residence_type || 'Dayscholar')
    setYear(profile.year || 2)
    setBranch(profile.branch || 'AI & DS')
    setSkills(Array.isArray(profile.skills) ? profile.skills : [])
    setProfileError('')
    setEditingProfile(true)
  }

  async function handleUpdateProfile(e) {
    e.preventDefault()
    if (!profile) return

    const cleanPhone = normalizePhone(phone)
    if (cleanPhone.length !== 10) {
      setProfileError('Enter a valid 10-digit mobile number.')
      return
    }

    setSavingProfile(true)
    setProfileError('')

    const { data, error } = await supabase
      .from('profiles')
      .update({
        full_name: fullName.trim(),
        roll_no: rollNo.trim().toUpperCase(),
        phone: cleanPhone,
        campus,
        program,
        residence_type: residenceType,
        year: Number(year),
        branch,
        skills,
      })
      .eq('id', profile.id)
      .select()
      .single()

    setSavingProfile(false)

    if (error) {
      setProfileError(error.message)
    } else {
      setProfile(data)
      setEditingProfile(false)
    }
  }

  function toggleSkill(skill) {
    setSkills(prev => (prev.includes(skill) ? prev.filter(s => s !== skill) : [...prev, skill]))
  }

  function checkEligibility(role) {
    if (!isProfileComplete(profile)) return { eligible: false, reason: 'Complete profile first' }
    if (isRangoliRole(role)) return { eligible: true, reason: '' }
    if (role.allowed_years?.length && !role.allowed_years.includes(profile.year)) {
      return { eligible: false, reason: `Open only to Year ${role.allowed_years.join(', ')}` }
    }
    if (role.allowed_branches?.length && !role.allowed_branches.includes(profile.branch)) {
      return { eligible: false, reason: `Restricted to ${role.allowed_branches.join(', ')}` }
    }
    return { eligible: true, reason: '' }
  }

  function handleOpenApplyModal(role) {
    if (!isProfileComplete(profile)) {
      openEditProfile()
      return
    }
    const targetRole =
      role || findRangoliRole() || { id: 'rangoli-direct', role_name: 'Rangoli Competition' }

    if (!isRangoliRole(targetRole) && targetRole.id !== 'rangoli-direct') {
      const { total, left } = getRemainingSeats(targetRole, filledByRoleId)
      if (total > 0 && left <= 0) return
    }

    setApplyingRole(targetRole)
    setPitchNote('')
    setRegistrationMode('solo')
    setTeamName('')
    setTeamMembers([createEmptyMember(profile.branch || 'AI & DS', profile.year || 2)])
    setBookedSlotNumber('')
    setApplyError('')
  }

  function updateTeamMember(index, field, value) {
    setTeamMembers(prev =>
      prev.map((member, idx) => (idx === index ? { ...member, [field]: value } : member))
    )
  }

  function addTeamMember() {
    setTeamMembers(prev => [
      ...prev,
      createEmptyMember(profile?.branch || 'AI & DS', profile?.year || 2),
    ])
  }

  function removeTeamMember(index) {
    setTeamMembers(prev => (prev.length <= 1 ? prev : prev.filter((_, idx) => idx !== index)))
  }

  async function saveRangoliSlotIndependent(cleanedMembers, pitch) {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const candidateSlot = await generateSlotNumber(attempt)
      const { error } = await supabase.from('rangoli_slots').insert({
        slot_id: candidateSlot,
        user_id: profile.id,
        registration_mode: registrationMode,
        team_name: registrationMode === 'team' ? teamName.trim() : null,
        lead_name: profile.full_name.trim(),
        lead_roll_no: profile.roll_no.trim().toUpperCase(),
        lead_branch: profile.branch,
        lead_year: Number(profile.year),
        lead_phone: normalizePhone(profile.phone),
        team_members: cleanedMembers,
        pitch: pitch || null,
        event_date: '2027-01-08',
      })

      if (!error) return candidateSlot
      if (error.code !== '23505') throw error
    }
    throw new Error('Could not assign a unique Rangoli slot number. Please try again.')
  }

  async function attachUniqueSlotAndTeamDetails(roleId, userId, isRangoli, cleanedMembers, slotNumber) {
    const payloadBase = {
      registration_mode: isRangoli ? registrationMode : 'solo',
      team_name: isRangoli && registrationMode === 'team' ? teamName.trim() : null,
      team_members: cleanedMembers,
    }

    if (!isRangoli) {
      await supabase
        .from('applications')
        .update(payloadBase)
        .eq('role_id', roleId)
        .eq('user_id', userId)
      return ''
    }

    const { error } = await supabase
      .from('applications')
      .update({ ...payloadBase, slot_number: slotNumber })
      .eq('role_id', roleId)
      .eq('user_id', userId)

    if (error && error.code !== '23505') throw error
    return slotNumber
  }

  async function handleApplySubmit(e) {
    e.preventDefault()
    if (!applyingRole || !isProfileComplete(profile)) return
    setApplyError('')

    const isRangoli = isRangoliRole(applyingRole) || applyingRole.id === 'rangoli-direct'

    if (!isRangoli) {
      const { total, left } = getRemainingSeats(applyingRole, filledByRoleId)
      if (total > 0 && left <= 0) {
        setApplyError('Registration is closed because all seats for this role are full.')
        return
      }
    }

    const cleanedMembers =
      isRangoli && registrationMode === 'team'
        ? teamMembers.map(m => ({
            full_name: m.full_name.trim(),
            year: Number(m.year),
            branch: m.branch,
            roll_no: m.roll_no.trim().toUpperCase(),
            phone: normalizePhone(m.phone),
          }))
        : []

    if (isRangoli && registrationMode === 'team') {
      if (!teamName.trim()) {
        setApplyError('Please enter a Team Name.')
        return
      }
      const hasInvalidMember = cleanedMembers.some(
        m => !m.full_name || !m.roll_no || !m.branch || !m.year
      )
      if (hasInvalidMember) {
        setApplyError('Enter Name, Year, Branch, and Roll Number for every teammate.')
        return
      }
    }

    setSubmitting(true)

    try {
      if (isRangoli) {
        const slotNumber = await saveRangoliSlotIndependent(cleanedMembers, pitchNote.trim())

        if (applyingRole.id !== 'rangoli-direct' && !appliedRoleIds.has(applyingRole.id)) {
          const { error: rpcErr } = await supabase.rpc('apply_for_role', {
            p_role_id: applyingRole.id,
            p_user_id: profile.id,
            p_pitch: pitchNote.trim(),
          })
          if (!rpcErr) {
            await attachUniqueSlotAndTeamDetails(applyingRole.id, profile.id, true, cleanedMembers, slotNumber)
          }
        }

        setSubmitting(false)
        await refreshDashboardData(profile.id)
        setBookedSlotNumber(slotNumber)
        return
      }

      const { data: statusResult, error } = await supabase.rpc('apply_for_role', {
        p_role_id: applyingRole.id,
        p_user_id: profile.id,
        p_pitch: pitchNote.trim(),
      })

      if (error) {
        setSubmitting(false)
        setApplyError(
          error.message.includes('duplicate')
            ? 'You already applied for this role!'
            : error.message
        )
        return
      }

      await attachUniqueSlotAndTeamDetails(applyingRole.id, profile.id, false, [], '')
      setSubmitting(false)
      await refreshDashboardData(profile.id)

      alert(
        statusResult === 'waitlisted'
          ? 'Seats just filled! You have been added to the Waitlist.'
          : 'Application submitted successfully!'
      )
      setApplyingRole(null)
      setPitchNote('')
    } catch (err) {
      setSubmitting(false)
      setApplyError(err?.message || 'Submission failed. Please try again.')
    }
  }

  const appliedRoleIds = useMemo(() => new Set(myApps.map(a => a.role_id)), [myApps])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-[#0B1A5C] font-semibold">
        Loading KIET Volunteers Hub...
      </div>
    )
  }

  if (!session) {
    return <AuthView />
  }

  if (!isProfileComplete(profile)) {
    return (
      <div className="fixed inset-0 z-50 bg-[#0B0F14]/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
        <div className="max-w-lg w-full bg-white rounded-3xl shadow-[0_20px_50px_rgba(11,15,20,0.18)] border border-[#0B1A5C]/12 p-8 my-auto">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="font-mono-tag inline-flex items-center text-[11px] font-semibold uppercase tracking-[0.08em] text-[#0B1A5C] bg-[#EEF2FF] px-3 py-1 rounded-full">
              Required Before Role Selection
            </span>
            <button
              type="button"
              onClick={() => supabase.auth.signOut()}
              className="text-xs font-bold text-[#0B1A5C]/70 hover:text-rose-600 cursor-pointer"
            >
              Logout
            </button>
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#0B0F14]">
            Complete Your Volunteer Profile<span className="text-[#2F5BFF]">.</span>
          </h2>
          <p className="text-[#0B1A5C]/75 text-sm mt-1 mb-5">
            Fill your details once so committees know who is applying for Committee, Performer, or Rangoli slots.
          </p>

          {setupError && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold">
              {setupError}
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
                  Full Name
                </label>
                <input
                  required
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  placeholder="e.g. Rekha Tanmayee"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-[#F5F7FF] text-sm text-[#0B0F14] focus:bg-white focus:border-[#2F5BFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
                  Roll Number
                </label>
                <input
                  required
                  value={rollNo}
                  onChange={e => setRollNo(e.target.value)}
                  placeholder="e.g. 23B21A4501"
                  className="font-mono-tag w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-[#F5F7FF] text-sm text-[#0B0F14] uppercase focus:bg-white focus:border-[#2F5BFF] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
                Mobile Number
              </label>
              <input
                type="tel"
                inputMode="numeric"
                required
                value={phone}
                onChange={e => setPhone(e.target.value)}
                placeholder="10-digit mobile number (e.g. 9876543210)"
                className="font-mono-tag w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-[#F5F7FF] text-sm text-[#0B0F14] focus:bg-white focus:border-[#2F5BFF] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
                  Campus
                </label>
                <select
                  value={campus}
                  onChange={e => setCampus(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-white text-sm text-[#0B0F14] focus:border-[#2F5BFF] focus:outline-none"
                >
                  {CAMPUS_OPTIONS.map(c => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
                  Program
                </label>
                <select
                  value={program}
                  onChange={e => setProgram(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-white text-sm text-[#0B0F14] focus:border-[#2F5BFF] focus:outline-none"
                >
                  {PROGRAM_OPTIONS.map(p => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
                  Stay Type
                </label>
                <select
                  value={residenceType}
                  onChange={e => setResidenceType(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-white text-sm text-[#0B0F14] focus:border-[#2F5BFF] focus:outline-none"
                >
                  {RESIDENCE_OPTIONS.map(r => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
                  Year of Study
                </label>
                <select
                  value={year}
                  onChange={e => setYear(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-white text-sm text-[#0B0F14] focus:border-[#2F5BFF] focus:outline-none"
                >
                  <option value={1}>1st Year</option>
                  <option value={2}>2nd Year</option>
                  <option value={3}>3rd Year</option>
                  <option value={4}>4th Year</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
                  Branch
                </label>
                <select
                  value={branch}
                  onChange={e => setBranch(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-white text-sm text-[#0B0F14] focus:border-[#2F5BFF] focus:outline-none"
                >
                  {BRANCH_OPTIONS.map(b => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-2">
                Your Skills (Shown as preferences on roles)
              </label>
              <div className="flex flex-wrap gap-2">
                {SKILL_OPTIONS.map(skill => {
                  const active = skills.includes(skill)
                  return (
                    <button
                      type="button"
                      key={skill}
                      onClick={() => toggleSkill(skill)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                        active
                          ? 'bg-[#D4F53C] text-[#0B0F14] border-[#0B0F14]'
                          : 'bg-[#F5F7FF] text-[#0B1A5C] border-[#0B1A5C]/15 hover:border-[#2F5BFF]'
                      }`}
                    >
                      {skill}
                    </button>
                  )
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full bg-linear-to-r from-[#0B1A5C] to-[#2F5BFF] hover:brightness-105 disabled:opacity-60 text-white font-extrabold text-sm py-3 rounded-full mt-2 shadow-[0_8px_20px_rgba(47,91,255,0.24)] transition cursor-pointer"
            >
              {savingProfile ? 'Saving Profile...' : 'Save Profile & Explore Roles'}
            </button>
          </form>
        </div>
      </div>
    )
  }

  const hasVisibleRoles =
    selectedTrack &&
    events.some(event =>
      (event.volunteer_roles || []).some(role => getRoleTrack(role) === selectedTrack)
    )

  return (
    <div className="min-h-screen text-[#0B0F14]">
      <header className="bg-white/95 backdrop-blur border-b border-[#0B1A5C]/12 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-extrabold text-lg tracking-tight text-[#0B0F14]">
            <span className="w-7 h-7 rounded-full bg-[#D4F53C] text-[#0B0F14] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <span className="truncate">
              KIET Volunteers Hub<span className="text-[#2F5BFF]">.</span>
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setViewMode(prev => (prev === 'student' ? 'admin' : 'student'))}
                className="px-3 sm:px-3.5 py-1.5 rounded-full bg-[#2F5BFF] hover:bg-[#0B1A5C] text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-[#D4F53C]" />
                <span className="hidden sm:inline">
                  {viewMode === 'student' ? 'Open Admin Panel' : 'Back to Student View'}
                </span>
                <span className="sm:hidden">{viewMode === 'student' ? 'Admin' : 'Student'}</span>
              </button>
            )}
            <span className="hidden md:inline text-xs font-semibold text-[#0B1A5C]">
              {profile.full_name} •{' '}
              <span className="font-mono-tag bg-[#EEF2FF] text-[#0B0F14] px-2 py-0.5 rounded-full">
                {profile.roll_no}
              </span>
              {profile.campus && (
                <span className="ml-1.5 font-mono-tag bg-[#D4F53C] text-[#0B0F14] px-2 py-0.5 rounded-full">
                  {profile.campus}
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={openEditProfile}
              className="px-3 py-1 rounded-full border border-[#0B1A5C]/20 bg-white hover:border-[#2F5BFF] text-[#0B1A5C] text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Edit Profile</span>
            </button>
            <button
              type="button"
              onClick={() => supabase.auth.signOut()}
              className="text-[#0B1A5C]/75 hover:text-rose-600 flex items-center gap-1 text-xs font-bold transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8">
        {isAdmin && viewMode === 'admin' ? (
          <AdminPanel
            currentProfile={profile}
            onDataChanged={() => refreshDashboardData(profile.id)}
          />
        ) : (
          <>
            <div className="flex gap-2 mb-6 border-b border-[#0B1A5C]/12 pb-3">
              <button
                type="button"
                onClick={() => setActiveTab('roles')}
                className={`px-4 py-2 rounded-full text-xs sm:text-sm font-bold transition cursor-pointer ${
                  activeTab === 'roles'
                    ? 'bg-[#2F5BFF] text-white shadow-xs'
                    : 'text-[#0B1A5C] hover:bg-white/80'
                }`}
              >
                Open Volunteer Roles
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('applications')}
                className={`px-4 py-2 rounded-full text-xs sm:text-sm font-bold transition flex items-center gap-2 cursor-pointer ${
                  activeTab === 'applications'
                    ? 'bg-[#2F5BFF] text-white shadow-xs'
                    : 'text-[#0B1A5C] hover:bg-white/80'
                }`}
              >
                My Applications
                <span
                  className={`font-mono-tag text-xs px-2 py-0.5 rounded-full ${
                    activeTab === 'applications'
                      ? 'bg-[#D4F53C] text-[#0B0F14] font-bold'
                      : 'bg-white text-[#0B1A5C]'
                  }`}
                >
                  {myApps.length}
                </span>
              </button>
            </div>

            {activeTab === 'roles' && (
              <div className="space-y-6">
                <div className="w-full bg-linear-to-r from-[#0B1A5C] to-[#2F5BFF] text-white rounded-2xl px-6 py-4 shadow-[0_10px_25px_rgba(11,26,92,0.16)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight">
                        Sankranthi Sambaralu 2027
                      </h1>
                      <p className="text-xs text-white/80 mt-0.5">08 &amp; 09 January 2027</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowAgenda(prev => !prev)}
                        className="text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/25 px-3.5 py-1.5 rounded-full transition cursor-pointer"
                      >
                        {showAgenda ? 'Hide Agenda' : 'View Agenda'}
                      </button>
                      <span className="font-mono-tag text-xs font-bold bg-[#D4F53C] text-[#0B0F14] px-3 py-1.5 rounded-full">
                        08–09 Jan
                      </span>
                    </div>
                  </div>

                  {showAgenda && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-white/15 text-xs">
                      <div className="bg-white/10 rounded-xl p-3.5 space-y-1.5">
                        <p className="font-mono-tag font-bold text-[#D4F53C] uppercase tracking-wider">
                          08 January 2027
                        </p>
                        <p>
                          <span className="font-semibold text-white/90">Early Morning (4.30 am – 6.30 am):</span> Bhogi Fire
                        </p>
                        <p>
                          <span className="font-semibold text-white/90">Afternoon (3.00 pm – 4.30 pm):</span> Rangoli Competition
                        </p>
                      </div>

                      <div className="bg-white/10 rounded-xl p-3.5 space-y-1.5">
                        <p className="font-mono-tag font-bold text-[#D4F53C] uppercase tracking-wider">
                          09 January 2027
                        </p>
                        <p>
                          <span className="font-semibold text-white/90">Event Starts (9.00 am – 3.00 pm):</span> Main Celebrations
                        </p>
                        <p>
                          <span className="font-semibold text-white/90">Kite Festival (3.00 pm – 5.00 pm):</span> Open Grounds
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* 3-Card Row: Join a Committee, Perform, Book Rangoli Slot */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <button
                    type="button"
                    onClick={() => setSelectedTrack('committee')}
                    className={`text-left rounded-3xl p-5 border-2 transition cursor-pointer flex items-center gap-4 ${
                      selectedTrack === 'committee'
                        ? 'bg-[#0B1A5C] text-white border-[#0B1A5C] shadow-lg'
                        : 'bg-white text-[#0B0F14] border-[#0B1A5C]/12 hover:border-[#2F5BFF]'
                    }`}
                  >
                    <span
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                        selectedTrack === 'committee'
                          ? 'bg-[#D4F53C] text-[#0B0F14]'
                          : 'bg-[#EEF2FF] text-[#2F5BFF]'
                      }`}
                    >
                      <Briefcase className="w-6 h-6" />
                    </span>
                    <div>
                      <h2 className="text-lg font-extrabold">Join a Committee</h2>
                      <p
                        className={`text-xs mt-0.5 ${
                          selectedTrack === 'committee' ? 'text-white/80' : 'text-[#0B1A5C]/70'
                        }`}
                      >
                        Logistics, Stage/Entrance/Hut Decor, Stalls, Hospitality, Discipline, Bommalu Koluvu &amp; Photo Booths
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedTrack('perform')}
                    className={`text-left rounded-3xl p-5 border-2 transition cursor-pointer flex items-center gap-4 ${
                      selectedTrack === 'perform'
                        ? 'bg-[#0B1A5C] text-white border-[#0B1A5C] shadow-lg'
                        : 'bg-white text-[#0B0F14] border-[#0B1A5C]/12 hover:border-[#2F5BFF]'
                    }`}
                  >
                    <span
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                        selectedTrack === 'perform'
                          ? 'bg-[#D4F53C] text-[#0B0F14]'
                          : 'bg-[#EEF2FF] text-[#2F5BFF]'
                      }`}
                    >
                      <Music className="w-6 h-6" />
                    </span>
                    <div>
                      <h2 className="text-lg font-extrabold">Perform</h2>
                      <p
                        className={`text-xs mt-0.5 ${
                          selectedTrack === 'perform' ? 'text-white/80' : 'text-[#0B1A5C]/70'
                        }`}
                      >
                        Rangoli, Dance, Kolattam, Dramatics, Traditional Walk &amp; Cultural Acts
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenApplyModal(findRangoliRole())}
                    className="text-left rounded-3xl p-5 border-2 transition cursor-pointer flex items-center gap-4 bg-white text-[#0B0F14] border-[#0B1A5C]/12 hover:border-[#2F5BFF]"
                  >
                    <span className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 bg-[#EEF2FF] text-[#2F5BFF]">
                      <Palette className="w-6 h-6" />
                    </span>
                    <div>
                      <h2 className="text-lg font-extrabold">Book Rangoli Slot</h2>
                      <p className="text-xs mt-0.5 text-[#0B1A5C]/70">
                        8th Jan 2027 • Open to everyone (Solo or Team • 3-digit slot ID)
                      </p>
                    </div>
                  </button>
                </div>

                {!selectedTrack && (
                  <div className="bg-white rounded-3xl border border-[#0B1A5C]/12 p-10 text-center text-[#0B1A5C]/70 text-sm">
                    Select <strong className="text-[#0B1A5C]">Join a Committee</strong> or{' '}
                    <strong className="text-[#0B1A5C]">Perform</strong> above to view roles, or click{' '}
                    <strong className="text-[#0B1A5C]">Book Rangoli Slot</strong> (8th Jan 2027) to register independently.
                  </div>
                )}

                {selectedTrack && !hasVisibleRoles && (
                  <div className="bg-white rounded-3xl border border-[#0B1A5C]/12 p-10 text-center text-[#0B1A5C]/70 text-sm">
                    No open roles in this track yet.
                  </div>
                )}

                {selectedTrack &&
                  events.map(event => {
                    const filteredRoles = (event.volunteer_roles || []).filter(
                      role => getRoleTrack(role) === selectedTrack
                    )
                    if (!filteredRoles.length) return null

                    return (
                      <section key={event.id} className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#0B1A5C]/12 rounded-2xl px-5 py-4">
                          <div>
                            <h2 className="text-xl font-extrabold text-[#0B0F14]">
                              {selectedTrack === 'committee' ? 'Join a Committee' : 'Perform'}
                            </h2>
                            <p className="text-xs text-[#0B1A5C]/70">{event.title}</p>
                          </div>
                          <span className="font-mono-tag text-xs font-bold bg-[#EEF2FF] text-[#0B1A5C] px-3 py-1 rounded-full inline-flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5" />
                            {event.event_date}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {filteredRoles.map(role => {
                            const { total, left } = getRemainingSeats(role, filledByRoleId)
                            const isFull = total > 0 && left <= 0
                            const alreadyApplied = appliedRoleIds.has(role.id)
                            const eligibility = checkEligibility(role)
                            const isRangoli = isRangoliRole(role)

                            return (
                              <div
                                key={role.id}
                                className="bg-white rounded-3xl border border-[#0B1A5C]/12 p-5 flex flex-col justify-between gap-4 shadow-xs"
                              >
                                <div className="space-y-2">
                                  <div className="flex items-start justify-between gap-2">
                                    <h3 className="text-base font-extrabold text-[#0B0F14]">
                                      {cleanRoleTitle(role.role_name)}
                                    </h3>
                                    <span
                                      className={`font-mono-tag text-xs font-bold px-2.5 py-1 rounded-full shrink-0 ${
                                        isFull
                                          ? 'bg-slate-200 text-[#0B0F14]'
                                          : 'bg-[#D4F53C] text-[#0B0F14]'
                                      }`}
                                    >
                                      {isFull ? `Full (${total}/${total})` : `${left} of ${total} left`}
                                    </span>
                                  </div>

                                  {role.description && (
                                    <p className="text-xs text-[#0B1A5C]/75 leading-relaxed">
                                      {role.description}
                                    </p>
                                  )}

                                  {role.shift_time && (
                                    <p className="text-xs text-[#0B1A5C]/70 inline-flex items-center gap-1.5">
                                      <Clock className="w-3.5 h-3.5" />
                                      {role.shift_time}
                                    </p>
                                  )}
                                </div>

                                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#0B1A5C]/10">
                                  {eligibility.reason ? (
                                    <span className="text-xs font-semibold text-amber-800">
                                      {eligibility.reason}
                                    </span>
                                  ) : (
                                    <span className="text-xs font-semibold text-[#0B1A5C]/65">
                                      {isRangoli ? '8th Jan 2027 • Open to all' : isFull ? 'Seats filled' : 'Eligible'}
                                    </span>
                                  )}

                                  {isRangoli ? (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenApplyModal(role)}
                                      className="px-4 py-2 rounded-full bg-[#2F5BFF] hover:bg-[#0B1A5C] text-white text-xs font-bold transition cursor-pointer"
                                    >
                                      Book Rangoli Slot
                                    </button>
                                  ) : alreadyApplied ? (
                                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full">
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      Applied
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={!eligibility.eligible || isFull}
                                      onClick={() => handleOpenApplyModal(role)}
                                      className="px-4 py-2 rounded-full bg-[#2F5BFF] hover:bg-[#0B1A5C] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold transition cursor-pointer"
                                    >
                                      {isFull ? 'Registration Closed' : 'Apply Now'}
                                    </button>
                                  )}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </section>
                    )
                  })}
              </div>
            )}

            {activeTab === 'applications' && (
              <div className="space-y-4">
                {myApps.length === 0 ? (
                  <div className="bg-white rounded-3xl border border-[#0B1A5C]/12 p-10 text-center text-[#0B1A5C]/70 text-sm">
                    You haven&apos;t applied to any roles yet.
                  </div>
                ) : (
                  myApps.map(app => (
                    <div
                      key={app.id}
                      className="bg-white rounded-3xl border border-[#0B1A5C]/12 p-5 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <h3 className="font-extrabold text-[#0B0F14]">
                          {cleanRoleTitle(app.volunteer_roles?.role_name || 'Role')}
                        </h3>
                        <p className="text-xs text-[#0B1A5C]/70">
                          {app.volunteer_roles?.events?.title || 'Sankranthi Sambaralu 2027'} •{' '}
                          {app.volunteer_roles?.events?.event_date || '2027-01-08'}
                        </p>
                        {app.slot_number && (
                          <p className="font-mono-tag text-xs font-bold text-[#0B1A5C] inline-flex items-center gap-1 mt-1">
                            <Ticket className="w-3.5 h-3.5 text-[#2F5BFF]" />
                            Slot ID: {app.slot_number} ({app.registration_mode || 'solo'})
                          </p>
                        )}
                      </div>
                      <span
                        className={`text-xs font-bold px-3 py-1 rounded-full border capitalize ${
                          APP_STATUS_BADGE[app.status] || APP_STATUS_BADGE.applied
                        }`}
                      >
                        {app.status || 'applied'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Apply / Book Rangoli Slot Modal */}
      {applyingRole && (
        <div className="fixed inset-0 z-50 bg-[#0B0F14]/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-lg w-full bg-white rounded-3xl shadow-[0_20px_50px_rgba(11,15,20,0.22)] border border-[#0B1A5C]/12 p-7 my-auto">
            {bookedSlotNumber ? (
              <div className="space-y-4 text-center">
                <div className="w-12 h-12 rounded-2xl bg-[#D4F53C] text-[#0B0F14] flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-extrabold text-[#0B0F14]">Rangoli Slot Booked!</h3>
                <p className="text-xs text-[#0B1A5C]/75">
                  Date: <strong>8th Jan 2027</strong> • Mode: <strong className="uppercase">{registrationMode}</strong>
                </p>
                <div className="rounded-2xl bg-[#EEF2FF] border border-[#2F5BFF]/20 py-3 px-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B1A5C]/70">
                    Slot Number
                  </p>
                  <p className="font-mono-tag text-2xl font-extrabold text-[#0B1A5C] mt-0.5">
                    {bookedSlotNumber}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setApplyingRole(null)
                    setBookedSlotNumber('')
                  }}
                  className="w-full py-2.5 rounded-full bg-[#0B1A5C] text-white text-sm font-bold cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div>
                    <h3 className="text-xl font-extrabold text-[#0B0F14]">
                      {isRangoliRole(applyingRole) || applyingRole.id === 'rangoli-direct'
                        ? 'Book Rangoli Slot'
                        : `Apply for ${cleanRoleTitle(applyingRole.role_name)}`}
                    </h3>
                    <p className="text-xs text-[#0B1A5C]/70 mt-0.5">
                      {isRangoliRole(applyingRole) || applyingRole.id === 'rangoli-direct'
                        ? '8th Jan 2027 • Independent registration (Solo or Team • 3-digit slot ID)'
                        : `${profile.full_name} • ${profile.roll_no}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setApplyingRole(null)}
                    className="text-xs font-bold text-[#0B1A5C]/70 hover:text-rose-600 cursor-pointer"
                  >
                    Close
                  </button>
                </div>

                {applyError && (
                  <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold">
                    {applyError}
                  </div>
                )}

                <form onSubmit={handleApplySubmit} className="space-y-4">
                  {(isRangoliRole(applyingRole) || applyingRole.id === 'rangoli-direct') && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setRegistrationMode('solo')}
                          className={`py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                            registrationMode === 'solo'
                              ? 'bg-[#0B1A5C] text-white border-[#0B1A5C]'
                              : 'bg-[#F5F7FF] text-[#0B1A5C] border-[#0B1A5C]/15'
                          }`}
                        >
                          Solo Entry
                        </button>
                        <button
                          type="button"
                          onClick={() => setRegistrationMode('team')}
                          className={`py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                            registrationMode === 'team'
                              ? 'bg-[#0B1A5C] text-white border-[#0B1A5C]'
                              : 'bg-[#F5F7FF] text-[#0B1A5C] border-[#0B1A5C]/15'
                          }`}
                        >
                          <Users className="w-3.5 h-3.5" />
                          Team Entry
                        </button>
                      </div>

                      {registrationMode === 'team' && (
                        <div className="space-y-3 rounded-2xl border border-[#0B1A5C]/15 bg-[#F5F7FF]/60 p-3.5">
                          <div>
                            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#0B1A5C] mb-1">
                              Team Name
                            </label>
                            <input
                              required
                              value={teamName}
                              onChange={e => setTeamName(e.target.value)}
                              placeholder="e.g. Sankranthi Hues"
                              className="w-full px-3 py-2 rounded-xl border border-[#0B1A5C]/20 bg-white text-xs text-[#0B0F14]"
                            />
                          </div>

                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-[#0B1A5C]">
                                Team Mates (Name - Year - Branch - Roll No)
                              </span>
                              <button
                                type="button"
                                onClick={addTeamMember}
                                className="inline-flex items-center gap-1 text-xs font-bold text-[#2F5BFF] hover:text-[#0B1A5C] cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Add Member
                              </button>
                            </div>

                            {teamMembers.map((member, idx) => (
                              <div
                                key={idx}
                                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2.5 rounded-xl border border-[#0B1A5C]/12"
                              >
                                <input
                                  required
                                  value={member.full_name}
                                  onChange={e => updateTeamMember(idx, 'full_name', e.target.value)}
                                  placeholder="Name"
                                  className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-[#0B1A5C]/20 text-xs"
                                />
                                <select
                                  value={member.year}
                                  onChange={e => updateTeamMember(idx, 'year', Number(e.target.value))}
                                  className="sm:col-span-2 px-2 py-1.5 rounded-lg border border-[#0B1A5C]/20 text-xs bg-white"
                                >
                                  {YEAR_OPTIONS.map(y => (
                                    <option key={y} value={y}>
                                      Y{y}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  value={member.branch}
                                  onChange={e => updateTeamMember(idx, 'branch', e.target.value)}
                                  className="sm:col-span-2 px-2 py-1.5 rounded-lg border border-[#0B1A5C]/20 text-xs bg-white"
                                >
                                  {BRANCH_OPTIONS.map(b => (
                                    <option key={b} value={b}>
                                      {b}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  required
                                  value={member.roll_no}
                                  onChange={e => updateTeamMember(idx, 'roll_no', e.target.value)}
                                  placeholder="Roll No"
                                  className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-[#0B1A5C]/20 text-xs uppercase"
                                />
                                <button
                                  type="button"
                                  onClick={() => removeTeamMember(idx)}
                                  disabled={teamMembers.length <= 1}
                                  className="sm:col-span-1 flex justify-center text-rose-600 disabled:opacity-30 cursor-pointer"
                                  title="Remove member"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
                      Short Note / Pitch (Optional)
                    </label>
                    <textarea
                      rows={3}
                      value={pitchNote}
                      onChange={e => setPitchNote(e.target.value)}
                      placeholder="Any theme, design idea, or coordinator note..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-[#F5F7FF] text-sm text-[#0B0F14] focus:bg-white focus:border-[#2F5BFF] focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full bg-linear-to-r from-[#0B1A5C] to-[#2F5BFF] hover:brightness-105 disabled:opacity-60 text-white font-extrabold text-sm py-3 rounded-full transition cursor-pointer"
                  >
                    {submitting
                      ? 'Submitting...'
                      : isRangoliRole(applyingRole) || applyingRole.id === 'rangoli-direct'
                      ? 'Confirm & Generate Slot ID'
                      : 'Submit Application'}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {editingProfile && (
        <div className="fixed inset-0 z-50 bg-[#0B0F14]/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-lg w-full bg-white rounded-3xl shadow-[0_20px_50px_rgba(11,15,20,0.22)] border border-[#0B1A5C]/12 p-7 my-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-extrabold text-[#0B0F14]">Edit Volunteer Profile</h3>
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                className="text-xs font-bold text-[#0B1A5C]/70 hover:text-rose-600 cursor-pointer"
              >
                Close
              </button>
            </div>

            {profileError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold">
                {profileError}
              </div>
            )}

            <form onSubmit={handleUpdateProfile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
                    Full Name
                  </label>
                  <input
                    required
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
                    Roll Number
                  </label>
                  <input
                    required
                    value={rollNo}
                    onChange={e => setRollNo(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 text-sm uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
                  Mobile Number
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <select
                  value={campus}
                  onChange={e => setCampus(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-[#0B1A5C]/20 text-sm bg-white"
                >
                  {CAMPUS_OPTIONS.map(c => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={year}
                  onChange={e => setYear(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-[#0B1A5C]/20 text-sm bg-white"
                >
                  {YEAR_OPTIONS.map(y => (
                    <option key={y} value={y}>
                      Year {y}
                    </option>
                  ))}
                </select>
                <select
                  value={branch}
                  onChange={e => setBranch(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-[#0B1A5C]/20 text-sm bg-white"
                >
                  {BRANCH_OPTIONS.map(b => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="w-full bg-[#2F5BFF] hover:bg-[#0B1A5C] text-white font-extrabold text-sm py-3 rounded-full transition cursor-pointer"
              >
                {savingProfile ? 'Saving...' : 'Save Changes'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
