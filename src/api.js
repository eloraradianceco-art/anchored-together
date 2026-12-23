// Every read and write goes through one of the at_* database functions (supabase/anchored_together.sql).
// Each returns the couple's whole state as this person may see it, so the app never guesses what changed.
import { supabase } from './supabaseClient'

const FRIENDLY = {
  'not signed in': 'Please sign in again.',
  'already paired': 'This account is already part of a couple.',
  'code not found': "We couldn't find that code. Check it with your spouse and try again.",
  'code already used': 'That code has already been used by two people. Ask your spouse for their current code.',
  'name required': 'Please enter your first name.',
  'choose husband or wife': 'Please choose husband or wife.',
  'finish this week first': 'Finish this week together first. If one of you is stuck, the next week opens six days after this one started.',
  'locked': 'locked',
  'already finished': 'You have already finished this check-in. Sealed answers can\'t be changed.',
  'not yours': 'Only the person who wrote that can change it.',
  'list full': 'This list is full. Remove a few old entries first.',
  'all weeks done': 'You have finished all 52 weeks.',
  'title required': 'Please give this date a name.',
  'date required': 'Please choose a date.',
  'not found': 'That entry is no longer there. It may have been removed by your spouse.',
}

export function friendly(message) {
  const m = String(message || '')
  for (const key of Object.keys(FRIENDLY)) if (m.includes(key)) return FRIENDLY[key]
  if (/fetch|network|load failed/i.test(m)) return "You're offline or the connection dropped. Nothing was lost; try again in a moment."
  return 'Something went wrong. Please try again.'
}

export async function call(fn, args = {}) {
  // Tests swap in a stand-in server here (tests/app.cjs).
  if (typeof window !== 'undefined' && window.__AT_TEST_API__) {
    const r = await fetch(window.__AT_TEST_API__ + '/' + fn, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-User': window.__AT_TEST_USER__ || '' }, body: JSON.stringify(args) })
    const j = await r.json()
    if (!r.ok) throw new Error(j.error || 'failed')
    return j
  }
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.message || 'failed')
  return data
}
