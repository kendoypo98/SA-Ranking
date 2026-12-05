import { createClient } from '@supabase/supabase-js'
import { authStorage } from './session.js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// Only the public anon key belongs in the browser. Row Level Security in the database
// (supabase/schema.sql) decides what each visitor may read or write.
export const configured = Boolean(url && anonKey && /^https:\/\//.test(url))

export const supabase = configured
  ? createClient(url, anonKey, {
      auth: {
        flowType: 'pkce', // keeps tokens out of the URL hash, which this app uses for tabs
        persistSession: true,
        storage: authStorage, // tab-only or remembered, see session.js
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null
