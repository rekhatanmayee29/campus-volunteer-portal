import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from './supabaseClient';

const EVENT_DATES = '2027-01-08 – 2027-01-09';
const RANGOLI_DATE = '2027-01-08';

const COMMITTEE_ROLES = [
  'Logistics',
  'Stage/Entrance/Hut Decor',
  'Stalls',
  'Hospitality',
  'Discipline',
  'Bommalu Koluvu',
  'Photo Booths',
  'Media & PR',
  'Registration Desk',
];

const PERFORM_ROLES = [
  { id: 'rangoli', title: 'Rangoli', date: '2027-01-08', spotsLeft: 12 },
  { id: 'dance', title: 'Dance', date: '2027-01-09', spotsLeft: 10 },
  { id: 'kolattam', title: 'Kolattam', date: '2027-01-09', spotsLeft: 14 },
  { id: 'traditional-walk', title: 'Traditional Walk', date: '2027-01-09', spotsLeft: 20 },
  { id: 'dramatics', title: 'Dramatics', date: '2027-01-09', spotsLeft: 8 },
  { id: 'music-concert', title: 'Music Concert', date: '2027-01-09', spotsLeft: 8 },
  { id: 'formations', title: 'Formations', date: '2027-01-09', spotsLeft: 15 },
];

const AGENDA_ITEMS = [
  {
    day: '2027-01-08',
    label: 'Day 1 • Bhogi & Rangoli',
    slots: [
      '06:30 AM – Bhogi Fire & Welcome Gathering',
      '07:30 AM – Rangoli Slots (Solo & Team)',
      '10:30 AM – Bommalu Koluvu & Stalls Inauguration',
      '02:00 PM – Photo Booths & Cultural Walk Prep',
    ],
  },
  {
    day: '2027-01-09',
    label: 'Day 2 • Sankranthi & Kite Festival',
    slots: [
      '07:00 AM – Kite Festival & Traditional Walk',
      '10:00 AM – Kolattam & Formations',
      '01:30 PM – Dance & Dramatics Showcase',
      '04:30 PM – Music Concert & Closing',
    ],
  },
];

export function cleanRoleTitle(role = '') {
  return role.replace(/\s*\(.*?\)\s*/g, '').trim();
}

export function getRoleTrack(role = '') {
  const cleaned = cleanRoleTitle(role).toLowerCase();
  const isCommittee = COMMITTEE_ROLES.some((r) => r.toLowerCase() === cleaned);
  return isCommittee ? 'committee' : 'perform';
}

function generateRangoliSlotId() {
  const randBlock = () => Math.floor(1000 + Math.random() * 9000);
  const randSuffix = () => Math.floor(100 + Math.random() * 900);
  return `RNG-${randBlock()}-${randSuffix()}`;
}

export default function App() {
  const [activeTrack, setActiveTrack] = useState('perform'); // 'committee' | 'perform'
  const [agendaOpen, setAgendaOpen] = useState(false);
  const [showRangoliModal, setShowRangoliModal] = useState(false);

  const [sessionUser, setSessionUser] = useState(null);
  const [profile, setProfile] = useState({
    full_name: '',
    roll_number: '',
    phone: '',
    department: 'AI & Data Science',
  });
  const [applications, setApplications] = useState([]);
  const [statusMessage, setStatusMessage] = useState('');

  // Rangoli booking state
  const [entryType, setEntryType] = useState('solo'); // 'solo' | 'team'
  const [teamName, setTeamName] = useState('');
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [teamMembersText, setTeamMembersText] = useState('');
  const [rangoliSubmitting, setRangoliSubmitting] = useState(false);
  const [bookedSlot, setBookedSlot] = useState(null);

  const isProfileComplete = useMemo(
    () =>
      Boolean(
        profile.full_name.trim() &&
          profile.roll_number.trim() &&
          profile.phone.trim()
      ),
    [profile]
  );

  useEffect(() => {
    let mounted = true;

    async function init() {
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      const user = data?.session?.user ?? null;
      setSessionUser(user);
      if (user) {
        await loadUserData(user.id);
      }
    }

    init();

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user ?? null;
      setSessionUser(user);
      if (user) {
        loadUserData(user.id);
      } else {
        setApplications([]);
      }
    });

    return () => {
      mounted = false;
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  async function loadUserData(userId) {
    const { data: prof } = await supabase
      .from('profiles')
      .select('full_name, roll_number, phone, department')
      .eq('id', userId)
      .maybeSingle();

    if (prof) {
      setProfile((prev) => ({ ...prev, ...prof }));
    }

    const { data: apps } = await supabase
      .from('applications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (apps) {
      setApplications(apps);
    }
  }

  function openRangoliBooking() {
    setBookedSlot(null);
    setStatusMessage('');
    if (!leadName && profile.full_name) {
      setLeadName(profile.full_name);
    }
    if (!leadPhone && profile.phone) {
      setLeadPhone(profile.phone);
    }
    setShowRangoliModal(true);
  }

  async function handleRoleApply(roleTitle, eventDate) {
    setStatusMessage('');
    if (!isProfileComplete) {
      setStatusMessage('Please complete your Name, Roll Number, and Phone before applying.');
      return;
    }

    const track = getRoleTrack(roleTitle);
    const cleaned = cleanRoleTitle(roleTitle);

    const payload = {
      user_id: sessionUser?.id ?? null,
      role_title: cleaned,
      track,
      event_date: eventDate,
      applicant_name: profile.full_name.trim(),
      roll_number: profile.roll_number.trim(),
      phone: profile.phone.trim(),
    };

    const { error } = await supabase.from('applications').insert(payload);
    if (error) {
      setStatusMessage(`Could not submit application: ${error.message}`);
      return;
    }

    setStatusMessage(`Applied for ${cleaned} (${track.toUpperCase()}) on ${eventDate}.`);
    if (sessionUser?.id) {
      await loadUserData(sessionUser.id);
    }
  }

  async function handleRangoliSubmit(e) {
    e.preventDefault();
    setStatusMessage('');

    if (!isProfileComplete) {
      setStatusMessage('Complete your profile (Name, Roll Number, Phone) before booking a Rangoli slot.');
      return;
    }

    const members =
      entryType === 'team'
        ? teamMembersText
            .split('\n')
            .map((m) => m.trim())
            .filter(Boolean)
        : [];

    const slotId = generateRangoliSlotId();
    setRangoliSubmitting(true);

    try {
      // Primary: atomic RPC with duplicate protection
      const { data: rpcData, error: rpcError } = await supabase.rpc('book_rangoli_slot', {
        p_slot_id: slotId,
        p_entry_type: entryType,
        p_team_name: entryType === 'team' ? teamName.trim() || null : null,
        p_lead_name: (leadName || profile.full_name).trim(),
        p_lead_phone: (leadPhone || profile.phone).trim(),
        p_roll_number: profile.roll_number.trim(),
        p_members: members,
        p_event_date: RANGOLI_DATE,
      });

      if (rpcError) {
        // Fallback: direct insert if RPC is not deployed yet (relies on unique index on slot_id)
        const { error: insertError } = await supabase.from('rangoli_slots').insert({
          slot_id: slotId,
          user_id: sessionUser?.id ?? null,
          entry_type: entryType,
          team_name: entryType === 'team' ? teamName.trim() || null : null,
          lead_name: (leadName || profile.full_name).trim(),
          lead_phone: (leadPhone || profile.phone).trim(),
          roll_number: profile.roll_number.trim(),
          members,
          event_date: RANGOLI_DATE,
        });

        if (insertError) {
          throw insertError;
        }
      }

      const confirmedId = rpcData?.slot_id || slotId;
      setBookedSlot({
        slotId: confirmedId,
        entryType,
        eventDate: RANGOLI_DATE,
        leadName: (leadName || profile.full_name).trim(),
        members,
      });

      if (sessionUser?.id) {
        await loadUserData(sessionUser.id);
      }
    } catch (err) {
      setStatusMessage(
        err?.code === '23505'
          ? 'That Rangoli slot ID collided. Please click Book Rangoli Slot again.'
          : `Rangoli booking failed: ${err?.message || 'Unknown error'}`
      );
    } finally {
      setRangoliSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f4f6fb] text-[#0f172a]">
      <div className="mx-auto max-w-6xl px-4 py-8">
        {/* Header */}
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[#091b4a] px-6 py-5 text-white">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#b9f227]">
              Sankranthi Sambaralu 2027 • {EVENT_DATES}
            </p>
            <h1 className="text-2xl font-bold">KIET Volunteers Hub</h1>
          </div>

          <button
            type="button"
            onClick={() => setAgendaOpen((prev) => !prev)}
            className="rounded-2xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/25"
          >
            {agendaOpen ? 'Hide Agenda' : 'View Agenda'}
          </button>
        </header>

        {/* Collapsible Agenda */}
        {agendaOpen && (
          <section className="mb-6 grid gap-4 md:grid-cols-2">
            {AGENDA_ITEMS.map((day) => (
              <div key={day.day} className="rounded-3xl bg-white p-5 shadow-sm">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-bold text-[#091b4a]">{day.label}</h2>
                  <span className="rounded-full bg-[#eef2ff] px-3 py-1 text-xs font-semibold text-[#091b4a]">
                    {day.day}
                  </span>
                </div>
                <ul className="space-y-2 text-sm text-slate-700">
                  {day.slots.map((slot) => (
                    <li key={slot} className="rounded-xl bg-slate-50 px-3 py-2">
                      {slot}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}

        {/* 3-Card Track & Rangoli Row */}
        <section className="mb-6 grid gap-4 md:grid-cols-3">
          {/* 1. Join a Committee */}
          <button
            type="button"
            onClick={() => setActiveTrack('committee')}
            className={`rounded-3xl px-6 py-5 text-left transition ${
              activeTrack === 'committee'
                ? 'bg-[#091b4a] text-white ring-2 ring-[#091b4a]'
                : 'bg-white text-[#091b4a] shadow-sm hover:bg-slate-50'
            }`}
          >
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#eef2ff] text-xl text-[#091b4a]">
                💼
              </div>
              <div>
                <div className="text-lg font-bold">Join a Committee</div>
                <p
                  className={`mt-1 text-xs leading-relaxed ${
                    activeTrack === 'committee' ? 'text-white/80' : 'text-slate-600'
                  }`}
                >
                  Logistics, Stage/Entrance/Hut Decor, Stalls, Hospitality, Discipline,
                  Bommalu Koluvu &amp; Photo Booths
                </p>
                <div
                  className={`mt-2 inline-flex items-center gap-1.5 text-xs font-semibold ${
                    activeTrack === 'committee' ? 'text-[#d8f97d]' : 'text-[#091b4a]'
                  }`}
                >
                  <span>📅</span>
                  <span>{EVENT_DATES}</span>
                </div>
              </div>
            </div>
          </button>

          {/* 2. Perform */}
          <button
            type="button"
            onClick={() => setActiveTrack('perform')}
            className={`rounded-3xl px-6 py-5 text-left transition ${
              activeTrack === 'perform'
                ? 'bg-[#091b4a] text-white ring-2 ring-[#091b4a]'
                : 'bg-white text-[#091b4a] shadow-sm hover:bg-slate-50'
            }`}
          >
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#b9f227] text-xl text-[#091b4a]">
                🎵
              </div>
              <div>
                <div className="text-lg font-bold">Perform</div>
                <p
                  className={`mt-1 text-xs leading-relaxed ${
                    activeTrack === 'perform' ? 'text-white/80' : 'text-slate-600'
                  }`}
                >
                  Rangoli, Dance, Kolattam, Dramatics, Traditional Walk &amp; Cultural Acts
                </p>
                <div
                  className={`mt-2 inline-flex items-center gap-1.5 text-xs font-semibold ${
                    activeTrack === 'perform' ? 'text-[#d8f97d]' : 'text-[#091b4a]'
                  }`}
                >
                  <span>📅</span>
                  <span>{EVENT_DATES}</span>
                </div>
              </div>
            </div>
          </button>

          {/* 3. Book Rangoli Slot (Matching Card + Date Underneath) */}
          <button
            type="button"
            onClick={openRangoliBooking}
            className="rounded-3xl bg-[#091b4a] px-6 py-5 text-left text-white shadow-sm transition hover:opacity-95"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#b9f227] text-xl font-bold text-[#091b4a]">
                ✦
              </div>
              <div>
                <div className="text-lg font-bold">Book Rangoli Slot</div>
                <p className="mt-1 text-xs leading-relaxed text-white/80">
                  Solo or Team registration • Instant RNG-XXXX-XXX slot ID
                </p>
                <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#d8f97d]">
                  <span>📅</span>
                  <span>{RANGOLI_DATE}</span>
                </div>
              </div>
            </div>
          </button>
        </section>

        {/* Status Banner */}
        {statusMessage && (
          <div className="mb-6 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-[#091b4a]">
            {statusMessage}
          </div>
        )}

        {/* Active Track Panel */}
        <section className="mb-6 rounded-3xl bg-white p-6 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-[#091b4a]">
                {activeTrack === 'committee' ? 'Join a Committee' : 'Perform'}
              </h2>
              <p className="text-sm text-slate-600">Sankranthi Sambaralu 2027</p>
            </div>
            <span className="rounded-full bg-[#eef2ff] px-3.5 py-1.5 text-xs font-semibold text-[#091b4a]">
              📅 {activeTrack === 'committee' ? EVENT_DATES : '2027-01-09'}
            </span>
          </div>

          {activeTrack === 'committee' ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {COMMITTEE_ROLES.map((role) => (
                <div
                  key={role}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 p-4"
                >
                  <span className="font-semibold text-slate-900">{role}</span>
                  <button
                    type="button"
                    onClick={() => handleRoleApply(role, EVENT_DATES)}
                    className="rounded-xl bg-[#091b4a] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                  >
                    Apply
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {PERFORM_ROLES.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 p-4"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{item.title}</div>
                    <div className="text-xs text-slate-500">{item.date}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#b9f227] px-2.5 py-1 text-xs font-bold text-[#091b4a]">
                      {item.spotsLeft} left
                    </span>
                    {item.id === 'rangoli' ? (
                      <button
                        type="button"
                        onClick={openRangoliBooking}
                        className="rounded-xl bg-[#091b4a] px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Book Slot
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRoleApply(item.title, item.date)}
                        className="rounded-xl bg-[#091b4a] px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Apply
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Profile Gate Form */}
        <section className="rounded-3xl bg-white p-6 shadow-sm">
          <h3 className="mb-3 text-base font-bold text-[#091b4a]">Volunteer Profile</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              placeholder="Full Name"
              value={profile.full_name}
              onChange={(e) => setProfile({ ...profile, full_name: e.target.value })}
              className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            <input
              type="text"
              placeholder="Roll Number"
              value={profile.roll_number}
              onChange={(e) => setProfile({ ...profile, roll_number: e.target.value })}
              className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            <input
              type="tel"
              placeholder="Phone Number"
              value={profile.phone}
              onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          {applications.length > 0 && (
            <div className="mt-4 text-xs text-slate-600">
              Saved applications: {applications.length}
            </div>
          )}
        </section>
      </div>

      {/* Book Rangoli Slot Modal */}
      {showRangoliModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h3 className="text-xl font-bold text-[#091b4a]">Book Rangoli Slot</h3>
                <p className="text-xs font-medium text-slate-500">
                  Date: {RANGOLI_DATE} • Slot format: RNG-XXXX-XXX
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRangoliModal(false)}
                className="rounded-lg px-2 py-1 text-sm font-bold text-slate-500 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            {bookedSlot ? (
              <div className="space-y-3 rounded-2xl bg-[#f4f6fb] p-4">
                <div className="text-xs font-semibold uppercase text-emerald-700">
                  Slot Confirmed
                </div>
                <div className="text-2xl font-extrabold tracking-wide text-[#091b4a]">
                  {bookedSlot.slotId}
                </div>
                <div className="text-sm text-slate-700">
                  Entry: <strong className="uppercase">{bookedSlot.entryType}</strong> • Lead:{' '}
                  {bookedSlot.leadName} • Date: {bookedSlot.eventDate}
                </div>
                <button
                  type="button"
                  onClick={() => setShowRangoliModal(false)}
                  className="mt-2 w-full rounded-xl bg-[#091b4a] py-2.5 text-sm font-semibold text-white"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleRangoliSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEntryType('solo')}
                    className={`rounded-xl py-2.5 text-sm font-semibold ${
                      entryType === 'solo'
                        ? 'bg-[#091b4a] text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    Solo Entry
                  </button>
                  <button
                    type="button"
                    onClick={() => setEntryType('team')}
                    className={`rounded-xl py-2.5 text-sm font-semibold ${
                      entryType === 'team'
                        ? 'bg-[#091b4a] text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    Team Entry
                  </button>
                </div>

                {entryType === 'team' && (
                  <input
                    type="text"
                    required
                    placeholder="Team Name"
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    placeholder="Lead Name"
                    value={leadName}
                    onChange={(e) => setLeadName(e.target.value)}
                    className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  <input
                    type="tel"
                    required
                    placeholder="Lead Phone"
                    value={leadPhone}
                    onChange={(e) => setLeadPhone(e.target.value)}
                    className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                {entryType === 'team' && (
                  <textarea
                    rows={3}
                    placeholder="Team members (one per line: Name - Roll No)"
                    value={teamMembersText}
                    onChange={(e) => setTeamMembersText(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                )}

                <button
                  type="submit"
                  disabled={rangoliSubmitting}
                  className="w-full rounded-xl bg-[#091b4a] py-3 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {rangoliSubmitting ? 'Booking Slot...' : 'Confirm & Generate RNG ID'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
