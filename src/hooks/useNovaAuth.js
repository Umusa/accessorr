import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'

export function useNovaAuth() {
  const [session,     setSession]     = useState(null)
  const [novaUser,    setNovaUser]    = useState(null)   // public.users row
  const [novaOrg,     setNovaOrg]     = useState(null)   // public.orgs row
  const [authLoading, setAuthLoading] = useState(true)
  const [authError,   setAuthError]   = useState(null)

  useEffect(() => {
    // Get existing session on mount
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      if (session) loadProfile(session.user.id)
      else setAuthLoading(false)
    })

    // Listen for auth state changes (login, logout, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        setSession(session)
        if (session) {
          await loadProfile(session.user.id)
        } else {
          setNovaUser(null)
          setNovaOrg(null)
          setAuthLoading(false)
        }
      }
    )
    return () => subscription.unsubscribe()
  }, [])

  const loadProfile = async (authUserId) => {
    setAuthLoading(true)
    setAuthError(null)
    try {
      // Load the user's profile + their organisation in one query
      const { data: user, error: userErr } = await supabase
        .from('users')
        .select(`
          *,
          orgs (*)
        `)
        .eq('auth_user_id', authUserId)
        .single()

      if (userErr) throw new Error('Account not found. Contact your administrator.')
      if (user.status === 'SUSPENDED') throw new Error('Your account is suspended.')
      if (!user.orgs) throw new Error('Organisation not found.')
      if (user.orgs.status === 'SUSPENDED') throw new Error(`${user.orgs.name} is suspended. Contact Nova Assessor support.`)
      if (user.orgs.status === 'CANCELLED') throw new Error('This licence has been cancelled.')

      setNovaUser(user)
      setNovaOrg(user.orgs)
    } catch (err) {
      setAuthError(err.message)
      await supabase.auth.signOut()
    } finally {
      setAuthLoading(false)
    }
  }

  const signIn = async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      if (error.message.includes('Invalid login')) {
        // Auto-Registration Bridge: If login fails, try to sign up the demo user
        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
        });
        
        if (signUpError) throw new Error('Invalid email or password.')
        
        // After successful sign up, sign in again
        const retry = await supabase.auth.signInWithPassword({ email, password })
        if (retry.error) throw new Error('Invalid email or password.')
        return;
      }
      throw error
    }
  }

  const signOut = async () => {
    await supabase.auth.signOut()
  }

  return {
    session, novaUser, novaOrg, authLoading, authError,
    signIn, signOut,
    isAuthenticated: !!session,
  }
}
