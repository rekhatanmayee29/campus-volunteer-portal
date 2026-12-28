import { useState, useEffect } from 'react'
import { supabase } from './supabaseClient'
import AdminPanel from './AdminPanel'
import AuthView from './AuthView'
import { Lock, CheckCircle2, Users, Calendar, Briefcase, LogOut, Sparkles, Clock, ShieldCheck, Pencil, Music } from 'lucide-react'

const SKILL_OPTIONS = ['Anchoring', 'Public Speaking', 'Canva / Design', 'Video Editing', 'Coding / Tech', 'Logistics & Crowd', 'Photography', 'Hospitality']
const BRANCH_OPTIONS = ['CSE', 'AI & DS', 'CSM', 'CSC', 'CAI', 'CSD']
const CAMPUS_OPTIONS = ['KIET', 'KIET+', 'KIEW']
const RESIDENCE_OPTIONS = ['Hosteler', 'Dayscholar']
const PROGRAM_OPTIONS = ['Diploma', 'B.Tech', 'MBA', 'MCA', 'M.Tech']

const APP_STATUS_BADGE = {
  applied: 'bg-[#EEF2FF] text-[#0B1A5C] border-[#2F5BFF]/20',
  shortlisted: 'bg-[#2F5BFF]/12 text-[#2F5BFF] border-[#2F5BFF]/30',
  selected: 'bg-[#D4F53C] text-[#0B0F14] border-[#0B0F14]/15',
  waitlisted: 'bg-amber-100 text-[#0B0F14] border-amber-300',
  rejected: 'bg-rose-100 text-rose-900 border-rose-200',
}

function cleanRoleTitle(roleName = '') {
  return (
    String(roleName)
      .replace(/^\s*(?:[A-Z]{2,6}(?:_[A-Z0-9]+)*)\s*[·•\-–—:]+\s*/i, '')
      .trim() || roleName
  )
}

function getRoleTrack(role) {
  const explicit = String(role?.track || role?.category || role?.role_type || '').toLowerCase()
  if (explicit.includes('perform') || explicit.includes('stage') || explicit.includes('artist')) {
    return 'perform'
  }
  if (explicit.includes('committee') || explicit.includes('volunteer') || explicit.includes('ops')) {
    return 'committee'
  }

  const hay = `${role?.role_name \vert{}\vert{} ''}${role?.description || ''}`.toLowerCase()
  if (/\b(dnc|dance|music|concert|choreograph|kolattam|sing|skit|drama|anchoring|perform)\b/.test(hay)) {
    return 'perform'
  }
  return 'committee'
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

export default function App() {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [viewMode, setViewMode] = useState('student') // 'student' | 'admin'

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
  const [activeTab, setActiveTab] = useState('roles') // 'roles' | 'applications'
  const [selectedTrack, setSelectedTrack] = useState(null) // 'committee' | 'perform' | null
  const [events, setEvents] = useState([])
  const [myApps, setMyApps] = useState([])
  const [applyingRole, setApplyingRole] = useState(null)
  const [pitchNote, setPitchNote] = useState('')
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
  }

  async function handleApplySubmit(e) {
    e.preventDefault()
    if (!applyingRole || !isProfileComplete(profile)) return
    setSubmitting(true)

    const { data: statusResult, error } = await supabase.rpc('apply_for_role', {
      p_role_id: applyingRole.id,
      p_user_id: profile.id,
      p_pitch: pitchNote.trim(),
    })

    setSubmitting(false)
    if (error) {
      alert(error.message.includes('duplicate') ? 'You already applied for this role!' : error.message)
    } else {
      alert(
        statusResult === 'waitlisted'
          ? 'Seats just filled! You have been added to the Waitlist.'
          : 'Application submitted successfully!'
      )
      setApplyingRole(null)
      setPitchNote('')
      await refreshDashboardData(profile.id)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-[#0B1A5C] font-semibold">
        Loading KIET Volunteers Hub...
      </div>
    )
  }

  // SCREEN 1: LOGIN / SIGN UP VIEW
  if (!session) {
    return <AuthView />
  }

  // SCREEN 2: MANDATORY PROFILE SETUP POPUP / GATE BEFORE SELECTING ANY ROLE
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

  // SCREEN 3: MAIN DASHBOARD (STUDENT VIEW + COMMITTEE ADMIN PANEL)
  const appliedRoleIds = new Set(myApps.map(a => a.role_id))
  const hasVisibleRoles =
    selectedTrack &&
    events.some(event =>
      (event.volunteer_roles || []).some(role => getRoleTrack(role) === selectedTrack)
    )

  return (
    <div className="min-h-screen text-[#0B0F14]">
      {/* Top Navbar */}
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
            {/* Navigation Tabs */}
            <div className="flex gap-2 mb-6 border-b border-[#0B1A5C]/12 pb-3">
              <button
                type="button"
                onClick={() => setActiveTab('roles')}
                className={`px-
