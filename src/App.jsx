import { useState, useEffect } from 'react'
import { supabase } from './supabaseClient'
import AdminPanel from './AdminPanel'
import AuthView from './AuthView'
import { Lock, CheckCircle2, Users, Calendar, Briefcase, LogOut, Sparkles, Clock, ShieldCheck, Pencil, Music, Ticket, Plus, Trash2 } from 'lucide-react'

const SKILL_OPTIONS = ['Anchoring', 'Public Speaking', 'Canva / Design', 'Video Editing', 'Coding / Tech', 'Logistics & Crowd', 'Photography', 'Hospitality']
const BRANCH_OPTIONS = ['CSE', 'AI & DS', 'CSM', 'CSC', 'CAI', 'CSD']
const CAMPUS_OPTIONS = ['KIET', 'KIET+', 'KIEW']
const RESIDENCE_OPTIONS = ['Hosteler', 'Dayscholar']
const PROGRAM_OPTIONS = ['Diploma', 'B.Tech', 'MBA', 'MCA', 'M.Tech']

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
  return { full_name: '', roll_no: '', phone: '', branch: defaultBranch, year: defaultYear }
}

function generateSlotNumber() {
  const rand = Math.floor(1000 + Math.random() * 9000)
  const suffix =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().slice(0, 3).toUpperCase()
      : String(Date.now()).slice(-3)
  return `RNG-${rand}-${suffix}`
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

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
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
    await Promise.all([fetchEvents(), fetchMyApplications(userId)])
  }

  async function fetchEvents() {
    const { data } = await supabase
      .from('events')
      .select('*, volunteer_roles(*)')
      .order('event_date', { ascending: true })
    setEvents(data || [])
  }

  async function fetchMyApplications(userId) {
    const { data } = await supabase
      .from('applications')
      .select('*, volunteer_roles(role_name, events(title, event_date))')
      .eq('user_id', userId)
      .order('applied_at', { ascending: false })
    setMyApps(data || [])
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
    setApplyingRole(role)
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

  async function attachUniqueSlotAndTeamDetails(roleId, userId, isRangoli) {
    const cleanedMembers =
      isRangoli && registrationMode === 'team'
        ? teamMembers.map(m => ({
            full_name: m.full_name.trim(),
            roll_no: m.roll_no.trim().toUpperCase(),
            phone: normalizePhone(m.phone),
            branch: m.branch,
            year: Number(m.year),
          }))
        : []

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

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidateSlot = generateSlotNumber()
      const { error } = await supabase
        .from('applications')
        .update({ ...payloadBase, slot_number: candidateSlot })
        .eq('role_id', roleId)
        .eq('user_id', userId)

      if (!error) return candidateSlot
      if (error.code !== '23505') throw error
    }

    throw new Error('Could not assign a unique slot number. Please try again.')
  }

  async function handleApplySubmit(e) {
    e.preventDefault()
    if (!applyingRole || !isProfileComplete(profile)) return
    setApplyError('')

    const isRangoli = isRangoliRole(applyingRole)
    if (isRangoli && registrationMode === 'team') {
      if (!teamName.trim()) {
        setApplyError('Please enter a Team Name.')
        return
      }
      const hasInvalidMember = teamMembers.some(
        m => !m.full_name.trim() || !m.roll_no.trim() || normalizePhone(m.phone).length !== 10
      )
      if (hasInvalidMember) {
        setApplyError('Enter Name, Roll Number, and a 10-digit Mobile Number for every teammate.')
        return
      }
    }

    setSubmitting(true)

    const { data: statusResult, error } = await supabase.rpc('apply_for_role', {
      p_role_id: applyingRole.id,
      p_user_id: profile.id,
      p_pitch: pitchNote.trim(),
    })

    if (error) {
      setSubmitting(false)
      setApplyError(error.message.includes('duplicate') ? 'You already booked a slot for this role!' : error.message)
      return
    }

    try {
      const slotNumber = await attachUniqueSlotAndTeamDetails(applyingRole.id, profile.id, isRangoli)
      setSubmitting(false)
      await refreshDashboardData(profile.id)

      if (slotNumber) {
        setBookedSlotNumber(slotNumber)
      } else {
        alert(
          statusResult === 'waitlisted'
            ? 'Seats just filled! You have been added to the Waitlist.'
            : 'Application submitted successfully!'
        )
        setApplyingRole(null)
        setPitchNote('')
      }
    } catch (err) {
      setSubmitting(false)
      setApplyError(err?.message || 'Booking saved, but failed to assign slot number.')
    }
  }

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
            Fill your details once so committees know who is applying for Committee or Performer roles.
          </p>

          {setupError && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold">
              {setupError}
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">Full Name</label>
                <input
                  required
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  placeholder="e.g. Rekha Tanmayee"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-[#F5F7FF] text-sm text-[#0B0F14] focus:bg-white focus:border-[#2F5BFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">Roll Number</label>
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
              <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">Mobile Number</label>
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
                <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">Campus</label>
                <select
                  value={campus}
                  onChange={e => setCampus(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-white text-sm text-[#0B0F14] focus:border-[#2F5BFF] focus:outline-none"
                >
                  {CAMPUS_OPTIONS.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">Program</label>
                <select
                  value={program}
                  onChange={e => setProgram(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-white text-sm text-[#0B0F14] focus:border-[#2F5BFF] focus:outline-none"
                >
                  {PROGRAM_OPTIONS.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">Stay Type</label>
                <select
                  value={residenceType}
                  onChange={e => setResidenceType(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-white text-sm text-[#0B0F14] focus:border-[#2F5BFF] focus:outline-none"
                >
                  {RESIDENCE_OPTIONS.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">Year of Study</label>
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
                <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">Branch</label>
                <select
                  value={branch}
                  onChange={e => setBranch(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-white text-sm text-[#0B0F14] focus:border-[#2F5BFF] focus:outline-none"
                >
                  {BRANCH_OPTIONS.map(b => <option key={b} value={b}>{b}</option>)}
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

  const appliedRoleIds = new Set(myApps.map(a => a.role_id))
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => setSelectedTrack('committee')}
                    className={`text-left rounded-3xl p-6 border-2 transition cursor-pointer flex items-center gap-4 ${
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
                    className={`text-left rounded-3xl p-6 border-2 transition cursor-pointer flex items-center gap-4 ${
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
                </div>

                {selectedTrack && (
                  <div className="space-y-6 pt-2">
                    {!hasVisibleRoles ? (
                      <div className="bg-white rounded-3xl border border-dashed border-[#0B1A5C]/25 p-10 text-center">
                        <p className="font-bold text-[#0B0F14]">
                          No {selectedTrack === 'perform' ? 'performer' : 'committee'} roles open right now.
                        </p>
                      </div>
                    ) : (
                      events.map(event => {
                        const visibleRoles = (event.volunteer_roles || []).filter(
                          role => getRoleTrack(role) === selectedTrack
                        )
                        if (visibleRoles.length === 0) return null

                        return (
                          <section
                            key={event.id}
                            className="bg-white rounded-3xl border border-[#0B1A5C]/12 p-6 shadow-[0_12px_30px_rgba(11,15,20,0.04)]"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-4 border-b border-[#0B1A5C]/10">
                              <div>
                                <h2 className="text-xl font-extrabold tracking-tight text-[#0B0F14]">
                                  {selectedTrack === 'perform' ? 'Perform' : 'Join a Committee'}
                                </h2>
                                <p className="text-[#0B1A5C]/75 text-sm mt-0.5">{event.title}</p>
                              </div>
                              <span className="font-mono-tag inline-flex items-center gap-1.5 text-xs font-semibold bg-[#EEF2FF] text-[#0B1A5C] px-3.5 py-1.5 rounded-full">
                                <Calendar className="w-3.5 h-3.5 text-[#2F5BFF]" /> {event.event_date}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              {visibleRoles.map(role => {
                                const title = cleanRoleTitle(role.role_name)
                                const isRangoli = isRangoliRole(role)
                                const effectiveMax = /bommalu\s*koluvu/i.test(title) ? 4 : role.max_vacancies
                                const spotsLeft = Math.max(0, effectiveMax - role.filled_count)
                                const isFull = spotsLeft === 0
                                const alreadyApplied = appliedRoleIds.has(role.id)
                                const { eligible, reason } = checkEligibility(role)

                                return (
                                  <div
                                    key={role.id}
                                    className="border border-[#0B1A5C]/12 rounded-2xl p-5 flex flex-col justify-between bg-[#F5F7FF]/45 hover:border-[#2F5BFF]/50 transition"
                                  >
                                    <div>
                                      <div className="flex items-start justify-between gap-2">
                                        <h3 className="font-bold text-base text-[#0B0F14]">{title}</h3>
                                        <span
                                          className={`text-xs font-bold px-2.5 py-1 rounded-full shrink-0 ${
                                            isFull
                                              ? 'bg-amber-100 text-[#0B0F14]'
                                              : 'bg-[#D4F53C] text-[#0B0F14]'
                                          }`}
                                        >
                                          <Users className="w-3 h-3 inline mr-1" />
                                          {isFull ? 'Waitlist Open' : `${spotsLeft} of ${effectiveMax} left`}
                                        </span>
                                      </div>
                                      <p className="text-[#0B1A5C]/75 text-sm mt-2">{role.description}</p>

                                      <div className="flex flex-wrap gap-1.5 mt-3">
                                        <span className="font-mono-tag text-[11px] bg-white text-[#0B0F14] border border-[#0B1A5C]/12 px-2.5 py-0.5 rounded-full">
                                          Year: {role.allowed_years?.join(', ') || 'All'}
                                        </span>
                                        {isRangoli && (
                                          <span className="text-[11px] font-bold bg-[#EEF2FF] text-[#0B1A5C] border border-[#2F5BFF]/20 px-2.5 py-0.5 rounded-full">
                                            Solo or Team • Unique Slot ID
                                          </span>
                                        )}
                                      </div>
                                    </div>

                                    <div className="mt-5 pt-3 border-t border-[#0B1A5C]/10">
                                      {alreadyApplied ? (
                                        <button
                                          type="button"
                                          disabled
                                          className="w-full py-2 rounded-full bg-[#D4F53C]/45 text-[#0B0F14] font-bold text-xs flex items-center justify-center gap-1.5"
                                        >
                                          <CheckCircle2 className="w-4 h-4" /> Slot Booked
                                        </button>
                                      ) : !eligible ? (
                                        <button
                                          type="button"
                                          disabled
                                          className="w-full py-2 rounded-full bg-[#EEF2FF] text-[#0B1A5C]/65 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-not-allowed"
                                        >
                                          <Lock className="w-3.5 h-3.5" /> {reason}
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => handleOpenApplyModal(role)}
                                          className="w-full py-2.5 rounded-full bg-[#2F5BFF] hover:bg-[#0B1A5C] text-white font-bold text-xs transition cursor-pointer"
                                        >
                                          {isRangoli ? 'Book Rangoli Slot' : isFull ? 'Join Waitlist' : 'Apply Now'}
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          </section>
                        )
                      })
                    )}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'applications' && (
              <div className="space-y-3">
                {myApps.length === 0 ? (
                  <p className="text-[#0B1A5C]/70 text-sm bg-white p-8 rounded-2xl border border-[#0B1A5C]/12 text-center">
                    You haven&apos;t applied to any volunteer roles yet.
                  </p>
                ) : (
                  myApps.map(app => (
                    <div
                      key={app.id}
                      className="bg-white p-5 rounded-2xl border border-[#0B1A5C]/12 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-bold text-[#0B0F14]">
                            {cleanRoleTitle(app.volunteer_roles?.role_name)}
                          </h4>
                          {app.slot_number && (
                            <span className="font-mono-tag text-xs font-extrabold bg-[#D4F53C] text-[#0B0F14] px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                              <Ticket className="w-3.5 h-3.5" /> {app.slot_number}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#0B1A5C]/70 mt-0.5">
                          {app.volunteer_roles?.events?.title} •{' '}
                          <span className="font-mono-tag">{app.volunteer_roles?.events?.event_date}</span>
                          {app.registration_mode === 'team' && app.team_name
                            ? ` • Team: ${app.team_name} (${1 + (app.team_members?.length || 0)} members)`
                            : ''}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold capitalize border ${
                          APP_STATUS_BADGE[app.status] || 'bg-[#EEF2FF] text-[#0B1A5C] border-[#2F5BFF]/20'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" /> {app.status}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* APPLY / RANGOLI SLOT BOOKING MODAL */}
      {applyingRole && (
        <div className="fixed inset-0 bg-[#0B0F14]/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-[#0B1A5C]/15 my-auto">
            {bookedSlotNumber ? (
              <div className="text-center py-4 space-y-4">
                <div className="w-12 h-12 rounded-full bg-[#D4F53C] text-[#0B0F14] flex items-center justify-center mx-auto">
                  <Ticket className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-extrabold text-[#0B0F14]">
                  Rangoli Slot Confirmed<span className="text-[#2F5BFF]">.</span>
                </h3>
                <p className="text-xs text-[#0B1A5C]/75">
                  Save this unique slot number for 08 January 2027 (3.00 pm – 4.30 pm):
                </p>
                <div className="font-mono-tag text-2xl font-extrabold bg-[#EEF2FF] text-[#0B1A5C] border-2 border-[#2F5BFF]/30 rounded-2xl py-3 px-4 tracking-wider">
                  {bookedSlotNumber}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setApplyingRole(null)
                    setBookedSlotNumber('')
                    setActiveTab('applications')
                  }}
                  className="w-full py-2.5 rounded-full bg-[#0B1A5C] text-white text-xs font-extrabold cursor-pointer"
                >
                  View in My Applications
                </button>
              </div>
            ) : (
              <>
                <h3 className="text-lg font-extrabold text-[#0B0F14]">
                  {isRangoliRole(applyingRole) ? 'Book Rangoli Slot' : `Apply for ${cleanRoleTitle(applyingRole.role_name)}`}
                  <span className="text-[#2F5BFF]">.</span>
                </h3>
                <p className="text-xs text-[#0B1A5C]/75 mt-1">
                  Lead / Registrant: <strong className="text-[#0B0F14]">{profile.full_name}</strong> ({profile.roll_no} • {profile.phone} • {profile.branch} Y{profile.year})
                </p>

                {applyError && (
                  <div className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold">
                    {applyError}
                  </div>
                )}

                <form onSubmit={handleApplySubmit} className="mt-4 space-y-4">
                  {isRangoliRole(applyingRole) && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        {['solo', 'team'].map(mode => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setRegistrationMode(mode)}
                            className={`py-2 rounded-xl text-xs font-extrabold uppercase border transition cursor-pointer ${
                              registrationMode === mode
                                ? 'bg-[#0B1A5C] text-white border-[#0B1A5C]'
                                : 'bg-[#F5F7FF] text-[#0B1A5C] border-[#0B1A5C]/15'
                            }`}
                          >
                            {mode === 'solo' ? 'Solo Entry' : 'Team Entry'}
                          </button>
                        ))}
                      </div>

                      {registrationMode === 'team' && (
                        <div className="space-y-3 bg-[#F5F7FF] p-4 rounded-2xl border border-[#0B1A5C]/12">
                          <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1">
                              Team Name
                            </label>
                            <input
                              required
                              value={teamName}
                              onChange={e => setTeamName(e.target.value)}
                              placeholder="e.g. Sankranthi Kala"
                              className="w-full px-3 py-2 rounded-xl border border-[#0B1A5C]/20 bg-white text-sm"
                            />
                          </div>

                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold uppercase tracking-wider text-[#0B1A5C]">
                                Other Team Members
                              </span>
                              <button
                                type="button"
                                onClick={addTeamMember}
                                className="text-xs font-bold text-[#2F5BFF] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" /> Add Member
                              </button>
                            </div>

                            {teamMembers.map((member, idx) => (
                              <div key={idx} className="bg-white p-3 rounded-xl border border-[#0B1A5C]/12 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-bold text-[#0B1A5C]/70">
                                  <span>Member {idx + 2}</span>
                                  {teamMembers.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => removeTeamMember(idx)}
                                      className="text-rose-600 inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" /> Remove
                                    </button>
                                  )}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <input
                                    required
                                    value={member.full_name}
                                    onChange={e => updateTeamMember(idx, 'full_name', e.target.value)}
                                    placeholder="Full Name"
                                    className="px-3 py-2 rounded-lg border border-[#0B1A5C]/15 text-xs"
                                  />
                                  <input
                                    required
                                    value={member.roll_no}
                                    onChange={e => updateTeamMember(idx, 'roll_no', e.target.value)}
                                    placeholder="Roll Number"
                                    className="font-mono-tag px-3 py-2 rounded-lg border border-[#0B1A5C]/15 text-xs uppercase"
                                  />
                                  <input
                                    required
                                    type="tel"
                                    value={member.phone}
                                    onChange={e => updateTeamMember(idx, 'phone', e.target.value)}
                                    placeholder="10-digit Mobile"
                                    className="font-mono-tag px-3 py-2 rounded-lg border border-[#0B1A5C]/15 text-xs"
                                  />
                                  <div className="grid grid-cols-2 gap-2">
                                    <select
                                      value={member.branch}
                                      onChange={e => updateTeamMember(idx, 'branch', e.target.value)}
                                      className="px-2 py-2 rounded-lg border border-[#0B1A5C]/15 text-xs bg-white"
                                    >
                                      {BRANCH_OPTIONS.map(b => <option key={b} value={b}>{b}</option>)}
                                    </select>
                                    <select
                                      value={member.year}
                                      onChange={e => updateTeamMember(idx, 'year', e.target.value)}
                                      className="px-2 py-2 rounded-lg border border-[#0B1A5C]/15 text-xs bg-white"
                                    >
                                      <option value={1}>Y1</option>
                                      <option value={2}>Y2</option>
                                      <option value={3}>Y3</option>
                                      <option value={4}>Y4</option>
                                    </select>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">
                      Short Note / Design Theme (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={pitchNote}
                      onChange={e => setPitchNote(e.target.value)}
                      placeholder="Optional note for the coordinators..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-[#F5F7FF] text-sm text-[#0B0F14] focus:bg-white focus:border-[#2F5BFF] focus:outline-none"
                    />
                  </div>

                  <div className="flex gap-2 justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setApplyingRole(null)
                        setPitchNote('')
                        setApplyError('')
                      }}
                      className="px-4 py-2 text-xs font-bold text-[#0B1A5C] rounded-full hover:bg-[#EEF2FF] transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-5 py-2 text-xs font-extrabold bg-[#2F5BFF] hover:bg-[#0B1A5C] disabled:opacity-60 text-white rounded-full transition cursor-pointer"
                    >
                      {submitting
                        ? 'Booking Slot...'
                        : isRangoliRole(applyingRole)
                          ? 'Book Slot & Get ID'
                          : 'Confirm Application'}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* EDIT PROFILE MODAL */}
      {editingProfile && (
        <div className="fixed inset-0 bg-[#0B0F14]/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-[#0B1A5C]/15 my-auto">
            <h3 className="text-xl font-extrabold text-[#0B0F14]">
              Edit Volunteer Profile<span className="text-[#2F5BFF]">.</span>
            </h3>

            {profileError && (
              <div className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold">
                {profileError}
              </div>
            )}

            <form onSubmit={handleUpdateProfile} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">Full Name</label>
                  <input
                    required
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-[#F5F7FF] text-sm text-[#0B0F14] focus:bg-white focus:border-[#2F5BFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">Roll Number</label>
                  <input
                    required
                    value={rollNo}
                    onChange={e => setRollNo(e.target.value)}
                    placeholder="Roll Number"
                    className="font-mono-tag w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-[#F5F7FF] text-sm text-[#0B0F14] uppercase focus:bg-white focus:border-[#2F5BFF] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">Mobile Number</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="font-mono-tag w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-[#F5F7FF] text-sm text-[#0B0F14] focus:bg-white focus:border-[#2F5BFF] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">Campus</label>
                  <select
                    value={campus}
                    onChange={e => setCampus(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-white text-sm text-[#0B0F14] focus:border-[#2F5BFF] focus:outline-none"
                  >
                    {CAMPUS_OPTIONS.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">Program</label>
                  <select
                    value={program}
                    onChange={e => setProgram(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-white text-sm text-[#0B0F14] focus:border-[#2F5BFF] focus:outline-none"
                  >
                    {PROGRAM_OPTIONS.map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">Stay Type</label>
                  <select
                    value={residenceType}
                    onChange={e => setResidenceType(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-white text-sm text-[#0B0F14] focus:border-[#2F5BFF] focus:outline-none"
                  >
                    {RESIDENCE_OPTIONS.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">Year of Study</label>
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
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-1.5">Branch</label>
                  <select
                    value={branch}
                    onChange={e => setBranch(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#0B1A5C]/20 bg-white text-sm text-[#0B0F14] focus:border-[#2F5BFF] focus:outline-none"
                  >
                    {BRANCH_OPTIONS.map(b => <option key={b} value={b}>{b}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1A5C] mb-2">
                  Your Skills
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

              <div className="flex gap-2 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setEditingProfile(false)}
                  className="px-4 py-2 text-xs font-bold text-[#0B1A5C] rounded-full hover:bg-[#EEF2FF] transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-2 text-xs font-extrabold bg-[#2F5BFF] hover:bg-[#0B1A5C] disabled:opacity-60 text-white rounded-full transition cursor-pointer"
                >
                  {savingProfile ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
