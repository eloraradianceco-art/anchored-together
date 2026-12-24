import { useState, useEffect } from "react"
import { supabase } from "../supabaseClient"

const C = {
  bg: "#141D29",
  bgMid: "#1B2636",
  gold: "#D3B67C",
  goldB: "rgba(211,182,124,0.3)",
  goldF: "rgba(211,182,124,0.08)",
  red: "#D3B67C",
  redL: "#F0B4BC",
  redB: "#D3B67C",
  redF: "#D3B67C",
  green: "#BFE0CB",
  greenB: "rgba(120,170,140,0.45)",
  greenF: "rgba(120,170,140,0.14)",
  cream: "#F3EDE0",
  text: "#DDD6C7",
  muted: "#9BA5AF",
  dim: "#8892A0",
  border: "rgba(211,182,124,0.3)",
}

const INP = {
  width: "100%", background: "rgba(255,255,255,0.07)",
  border: `1px solid ${C.border}`, borderRadius: 8,
  color: C.cream, fontSize: 16, padding: "12px 14px", outline: "none",
  fontFamily: "EB Garamond,Georgia,serif", marginBottom: 12,
}
const LBL = {
  fontSize: 10, color: C.gold, letterSpacing: "0.15em",
  textTransform: "uppercase", marginBottom: 8, display: "block",
  fontFamily: "Cinzel,serif",
}

export default function ResetPassword() {
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [sessionReady, setSessionReady] = useState(false)

  useEffect(() => {
    const hash = window.location.hash
    if (hash && hash.includes("access_token")) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session) setSessionReady(true)
      })
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (event === "SIGNED_IN" && session)) {
        setSessionReady(true)
      }
    })
    return () => subscription.unsubscribe()
  }, [])

  const handleReset = async () => {
    setError(""); setMessage("")
    if (password.length < 6) { setError("Password must be at least 6 characters."); return }
    if (password !== confirm) { setError("Passwords do not match."); return }
    setLoading(true)
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      setError(error.message)
    } else {
      setMessage("Password updated. Taking you back to Anchored Together...")
      setTimeout(() => { window.location.href = "https://together.eloraradiance.com" }, 2000)
    }
    setLoading(false)
  }

  return (
    <div style={{
      minHeight: "100vh",
      background: `linear-gradient(155deg, ${C.bg} 0%, ${C.bgMid} 55%, ${C.bg} 100%)`,
      display: "flex", flexDirection: "column", alignItems: "center",
      justifyContent: "center", padding: "24px",
      fontFamily: "EB Garamond,Georgia,serif",
    }}>
      <link href="https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400;1,400&family=Cinzel:wght@400;500;600&display=swap" rel="stylesheet" />

      <img src="/icon-192.png" alt="" width="64" height="64" style={{ borderRadius: 15, marginBottom: 14 }} />
      <div style={{ fontFamily: "Cinzel,serif", fontSize: 22, fontWeight: 600, color: C.cream, marginBottom: 4 }}>Anchored Together</div>
      <div style={{ fontSize: 12, color: C.muted, letterSpacing: "0.14em", textTransform: "uppercase", marginBottom: 28 }}>Reset Your Password</div>

      <div style={{
        background: "rgba(255,255,255,0.07)", border: `1px solid ${C.goldB}`,
        borderRadius: 16, padding: "32px", width: "100%", maxWidth: 400,
      }}>
        {!sessionReady ? (
          <div style={{ textAlign: "center", padding: "8px 0" }}>
            <div style={{ fontSize: 24, marginBottom: 12 }}>&#8987;</div>
            <p style={{ color: C.muted, fontSize: 15, lineHeight: 1.7, marginBottom: 12 }}>Verifying your reset link...</p>
            <p style={{ color: C.dim, fontSize: 13, fontStyle: "italic" }}>If this page stays stuck, go back to the app and request a new password reset link.</p>
          </div>
        ) : (
          <div>
            <p style={{ color: C.muted, fontSize: 15, lineHeight: 1.7, marginBottom: 20, textAlign: "center", fontStyle: "italic" }}>Choose a new password for your account.</p>

            {error && (<div style={{ background: "rgba(196,90,104,0.14)", border: "1px solid rgba(196,90,104,0.5)", borderRadius: 8, padding: "10px 14px", marginBottom: 14, fontSize: 15, color: C.redL, textAlign: "center" }}>{error}</div>)}
            {message && (<div style={{ background: C.greenF, border: `1px solid ${C.greenB}`, borderRadius: 8, padding: "10px 14px", marginBottom: 14, fontSize: 13, color: C.green, textAlign: "center" }}>{message}</div>)}

            <label style={LBL}>New Password</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="min 6 characters" style={INP} />
            <label style={LBL}>Confirm Password</label>
            <input type="password" value={confirm} onChange={e => setConfirm(e.target.value)} placeholder="re-enter new password" onKeyDown={e => e.key === "Enter" && handleReset()} style={{ ...INP, marginBottom: 20 }} />

            <button onClick={handleReset} disabled={loading} style={{
              width: "100%",
              background: `linear-gradient(135deg, ${C.redB}, ${C.redF})`,
              border: `1px solid ${C.redB}`, color: "#141D29", padding: "13px",
              borderRadius: 8, cursor: "pointer", fontSize: 14,
              fontFamily: "Cinzel,serif", letterSpacing: "0.1em", opacity: loading ? 0.7 : 1,
            }}>{loading ? "Updating..." : "Update Password"}</button>
          </div>
        )}
      </div>
    </div>
  )
}
