import { useState, useEffect } from 'react'
import { supabase } from './supabaseClient'

export default function ProfileSetupModal({ user, profile, onSaved }) {
  const [fullName, setFullName] = useState('')
  const [rollNo, setRollNo] = useState('')
  const [branch, setBranch] = useState('')
  const [year, setYear] = useState('')
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    setFullName(profile?.full_name || user?.user_metadata?.full_name || '')
    setRollNo(profile?.roll_no || '')
    setBranch(profile?.branch || '')
    setYear(profile?.year ? String(profile.year) : '')
  }, [user, profile])

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setErrorMsg('')

    const cleanName = fullName.trim()
    const cleanRoll = rollNo.trim().toUpperCase()
    const cleanBranch = branch.trim()
    const cleanYear = year.trim()

    if (!cleanName || !cleanRoll || !cleanBranch || !cleanYear) {
      setErrorMsg('Please fill all required details before continuing.')
      setSaving(false)
      return
    }

    const { data, error } = await supabase
      .from('profiles')
      .upsert(
        {
          id: user.id,
          full_name: cleanName,
          roll_no: cleanRoll,
          branch: cleanBranch,
          year: cleanYear,
        },
        { onConflict: 'id' }
      )
      .select()
      .single()

    if (error) {
      setErrorMsg(error.message)
      setSaving(false)
      return
    }

    setSaving(false)
    onSaved(data)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="text-lg font-bold text-slate-900">Complete your student profile</h2>
        <p className="mt-1 text-xs text-slate-600">
          Required before choosing a Committee or Performer role.
        </p>

        {errorMsg && (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs font-medium text-rose-800">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSave} className="mt-4 space-y-3">
          <input
            type="text"
            required
            placeholder="Full Name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Roll Number (e.g. 23JN1A4556)"
            value={rollNo}
            onChange={(e) => setRollNo(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Branch (e.g. AI & DS, CSE)"
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            required
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Select Year</option>
            <option value="1">Year 1</option>
            <option value="2">Year 2</option>
            <option value="3">Year 3</option>
            <option value="4">Year 4</option>
          </select>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save & Continue'}
          </button>
        </form>
      </div>
    </div>
  )
}
