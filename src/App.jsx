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
  const [activeTrack, setActiveTrack] = useState('perform');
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

  const [entryType, setEntryType] = useState('solo');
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

    const { error } = await supabase.from('applications').insert({
      user_id: sessionUser?.id ?? null,
      role_title: cleaned,
      track,
      event_date: eventDate,
      applicant_name: profile.full_name.trim(),
      roll_number: profile.roll_number.trim(),
      phone: profile.phone.trim(),
    });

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
    <div className="min-h-screen">
      <div className="mx-auto max-w-6xl px-4 py-8">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border px-6 py-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider">
              Sankranthi Sambaralu 2027 • {EVENT_DATES}
            </p>
            <h1 className="text-2xl font-bold">KIET Volunteers Hub</h1>
          </div>

          <button
            type="button"
            onClick={() => setAgendaOpen((prev) => !prev)}
            className="rounded-2xl border px-4 py-2.5 text-sm font-semibold"
          >
            {agendaOpen ? 'Hide Agenda' : 'View Agenda'}
          </button>
        </header>

        {agendaOpen && (
          <section className="mb-6 grid gap-4 md:grid-cols-2">
            {AGENDA_ITEMS.map((day) => (
              <div key={day.day} className="rounded-3xl border p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-bold">{day.label}</h2>
                  <span className="rounded-full border px-3 py-1 text-xs font-semibold">
                    {day.day}
                  </span>
                </div>
                <ul className="space-y-2 text-sm">
                  {day.slots.map((slot) => (
                    <li key={slot} className="rounded-xl border px-3 py-2">
                      {slot}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}

        <section className="mb-6 grid gap-4 md:grid-cols-3">
          <button
            type="button"
            onClick={() => setActiveTrack('committee')}
            aria-pressed={activeTrack === 'committee'}
            className="rounded-3xl border px-6 py-5 text-left"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border text-xl">
                💼
              </div>
              <div>
                <div className="text-lg font-bold">Join a Committee</div>
                <p className="mt-1 text-xs leading-relaxed opacity-80">
                  Logistics, Stage/Entrance/Hut Decor, Stalls, Hospitality, Discipline,
                  Bommalu Koluvu &amp; Photo Booths
                </p>
                <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold">
                  <span>📅</span>
                  <span>{EVENT_DATES}</span>
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTrack('perform')}
            aria-pressed={activeTrack === 'perform'}
            className="rounded-3xl border px-6 py-5 text-left"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border text-xl">
                🎵
              </div>
              <div>
                <div className="text-lg font-bold">Perform</div>
                <p className="mt-1 text-xs leading-relaxed opacity-80">
                  Rangoli, Dance, Kolattam, Dramatics, Traditional Walk &amp; Cultural Acts
                </p>
                <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold">
                  <span>📅</span>
                  <span>{EVENT_DATES}</span>
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={openRangoliBooking}
            className="rounded-3xl border px-6 py-5 text-left"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border text-xl font-bold">
                ✦
              </div>
              <div>
                <div className="text-lg font-bold">Book Rangoli Slot</div>
                <p className="mt-1 text-xs leading-relaxed opacity-80">
                  Solo or Team registration • Instant RNG-XXXX-XXX slot ID
                </p>
                <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold">
                  <span>📅</span>
                  <span>{RANGOLI_DATE}</span>
                </div>
              </div>
            </div>
          </button>
        </section>

        {statusMessage && (
          <div className="mb-6 rounded-2xl border px-4 py-3 text-sm font-medium">
            {statusMessage}
          </div>
        )}

        <section className="mb-6 rounded-3xl border p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold">
                {activeTrack === 'committee' ? 'Join a Committee' : 'Perform'}
              </h2>
              <p className="text-sm opacity-75">Sankranthi Sambaralu 2027</p>
            </div>
            <span className="rounded-full border px-3.5 py-1.5 text-xs font-semibold">
              📅 {activeTrack === 'committee' ? EVENT_DATES : '2027-01-09'}
            </span>
          </div>

          {activeTrack === 'committee' ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {COMMITTEE_ROLES.map((role) => (
                <div
                  key={role}
                  className="flex items-center justify-between rounded-2xl border p-4"
                >
                  <span className="font-semibold">{role}</span>
                  <button
                    type="button"
                    onClick={() => handleRoleApply(role, EVENT_DATES)}
                    className="rounded-xl border px-3 py-1.5 text-xs font-semibold"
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
                  className="flex items-center justify-between rounded-2xl border p-4"
                >
                  <div>
                    <div className="font-semibold">{item.title}</div>
                    <div className="text-xs opacity-70">{item.date}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full border px-2.5 py-1 text-xs font-bold">
                      {item.spotsLeft} left
                    </span>
                    {item.id === 'rangoli' ? (
                      <button
                        type="button"
                        onClick={openRangoliBooking}
                        className="rounded-xl border px-3 py-1.5 text-xs font-semibold"
                      >
                        Book Slot
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRoleApply(item.title, item.date)}
                        className="rounded-xl border px-3 py-1.5 text-xs font-semibold"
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

        <section className="rounded-3xl border p-6">
          <h3 className="mb-3 text-base font-bold">Volunteer Profile</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              placeholder="Full Name"
              value={profile.full_name}
              onChange={(e) => setProfile({ ...profile, full_name: e.target.value })}
              className="rounded-xl border px-3.5 py-2.5 text-sm"
            />
            <input
              type="text"
              placeholder="Roll Number"
              value={profile.roll_number}
              onChange={(e) => setProfile({ ...profile, roll_number: e.target.value })}
              className="rounded-xl border px-3.5 py-2.5 text-sm"
            />
            <input
              type="tel"
              placeholder="Phone Number"
              value={profile.phone}
              onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              className="rounded-xl border px-3.5 py-2.5 text-sm"
            />
          </div>
          {applications.length > 0 && (
            <div className="mt-4 text-xs opacity-75">
              Saved applications: {applications.length}
            </div>
          )}
        </section>
      </div>

      {showRangoliModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-3xl border bg-white p-6">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h3 className="text-xl font-bold">Book Rangoli Slot</h3>
                <p className="text-xs font-medium opacity-70">
                  Date: {RANGOLI_DATE} • Slot format: RNG-XXXX-XXX
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRangoliModal(false)}
                className="rounded-lg border px-2 py-1 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            {bookedSlot ? (
              <div className="space-y-3 rounded-2xl border p-4">
                <div className="text-xs font-semibold uppercase">Slot Confirmed</div>
                <div className="text-2xl font-extrabold tracking-wide">
                  {bookedSlot.slotId}
                </div>
                <div className="text-sm">
                  Entry: <strong className="uppercase">{bookedSlot.entryType}</strong> • Lead:{' '}
                  {bookedSlot.leadName} • Date: {bookedSlot.eventDate}
                </div>
                <button
                  type="button"
                  onClick={() => setShowRangoliModal(false)}
                  className="mt-2 w-full rounded-xl border py-2.5 text-sm font-semibold"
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
                    aria-pressed={entryType === 'solo'}
                    className="rounded-xl border py-2.5 text-sm font-semibold"
                  >
                    Solo Entry
                  </button>
                  <button
                    type="button"
                    onClick={() => setEntryType('team')}
                    aria-pressed={entryType === 'team'}
                    className="rounded-xl border py-2.5 text-sm font-semibold"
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
                    className="w-full rounded-xl border px-3.5 py-2.5 text-sm"
                  />
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    placeholder="Lead Name"
                    value={leadName}
                    onChange={(e) => setLeadName(e.target.value)}
                    className="rounded-xl border px-3.5 py-2.5 text-sm"
                  />
                  <input
                    type="tel"
                    required
                    placeholder="Lead Phone"
                    value={leadPhone}
                    onChange={(e) => setLeadPhone(e.target.value)}
                    className="rounded-xl border px-3.5 py-2.5 text-sm"
                  />
                </div>

                {entryType === 'team' && (
                  <textarea
                    rows={3}
                    placeholder="Team members (one per line: Name - Roll No)"
                    value={teamMembersText}
                    onChange={(e) => setTeamMembersText(e.target.value)}
                    className="w-full rounded-xl border px-3.5 py-2.5 text-sm"
                  />
                )}

                <button
                  type="submit"
                  disabled={rangoliSubmitting}
                  className="w-full rounded-xl border py-3 text-sm font-semibold disabled:opacity-60"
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
