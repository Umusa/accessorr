const fs = require('fs');
let code = fs.readFileSync('src/App.jsx', 'utf8');

// 1. Top level imports
code = code.replace('import { useState, useRef, useEffect } from "react";', `import React, { useState, useRef, useEffect, createContext, useContext } from "react";\nimport { useNovaAuth } from './hooks/useNovaAuth';\nimport { useOrgData } from './hooks/useOrgData';\n\nconst PlatformContext = createContext();`);

// 2. usePlatform replacement
const usePlatformOriginal = `function usePlatform() {
  const [, tick] = useState(0);
  useEffect(() => {
    const store = window.__NOVA_PLATFORM__ || initPlatformStore();
    return store.subscribe(() => tick(n => n+1));
  }, []);
  return window.__NOVA_PLATFORM__ || initPlatformStore();
}`;
const usePlatformNew = `function usePlatform() {
  return useContext(PlatformContext);
}`;
code = code.replace(usePlatformOriginal, usePlatformNew);

// 3. LoginPage replacement
const loginOriginal = `function LoginPage({isLight,toggleTheme,onLogin}){
  const platform = usePlatform();
  const [email,setEmail]=useState("");
  const [pass,setPass]=useState("");
  const [err,setErr]=useState("");
  const [loading,setLoading]=useState(false);

  const doLogin=async()=>{
    setErr(""); setLoading(true);
    await new Promise(r=>setTimeout(r,600));

    // 1. find user by email — platform-wide unique
    const u = platform.users.find(x=>x.email.toLowerCase()===email.toLowerCase() && x.password===pass);
    if(!u){ setErr("Invalid email or password. Check your credentials."); setLoading(false); return; }

    // 2. find their organisation
    const org = platform.orgs.find(o=>o.id===u.orgId);
    if(!org){ setErr("Organisation not found. Contact your administrator."); setLoading(false); return; }

    // 3. org-level status gate
    if(org.status==="SUSPENDED"){
      setErr(\`Your organisation (\${org.name}) is suspended. Contact Nova Assessor support.\`);
      setLoading(false); return;
    }
    if(org.status==="CANCELLED"){
      setErr("This organisation's licence has been cancelled.");
      setLoading(false); return;
    }

    // 4. user-level status gate
    if(u.status==="SUSPENDED"){
      setErr("Your account has been suspended. Contact your organisation administrator.");
      setLoading(false); return;
    }

    // 5. stamp last login in store
    const updated={...u, lastLogin:tsNow()};
    platform.upsertUser(updated);
    platform.audit(org.id, u.name, "Login", \`Session started · Role: \${ROLES[u.role]?.label}\`);
    onLogin(updated, org);
  };`;

const loginNew = `function LoginPage({isLight,toggleTheme,onLogin,error}){
  const [email,setEmail]=useState("");
  const [pass,setPass]=useState("");
  const [err,setErr]=useState(error||"");
  const [loading,setLoading]=useState(false);

  useEffect(()=>{ if(error) setErr(error); },[error]);

  const doLogin=async()=>{
    setErr(""); setLoading(true);
    try {
      await onLogin(email, pass);
    } catch(e) {
      setErr(e.message);
      setLoading(false);
    }
  };`;
code = code.replace(loginOriginal, loginNew);

// 4. App component replacement
code = code.replace('export default function App(){\n  initPlatformStore();\n  const platform = usePlatform();', 'function NovaInnerApp({ theme, setTheme, toasts, addToast }){\n  const platform = usePlatform();');

// Also remove the `const [theme,setTheme] = useState("dark");` and `const [toasts,setToasts]` inside NovaInnerApp
code = code.replace('const [toasts,setToasts]   = useState([]);', '');
code = code.replace('const [theme,setTheme]     = useState("dark");', '');
code = code.replace('const addToast=(msg,type="info")=>{const id=Date.now();setToasts(t=>[...t,{id,msg,type}]);setTimeout(()=>setToasts(t=>t.filter(x=>x.id!==id)),3500);};', '');

// Then append the new App component at the very end
const newAppWrapper = `
export default function App() {
  const { session, novaUser, novaOrg, authLoading, authError, signIn, signOut } = useNovaAuth();
  const orgData = useOrgData(novaOrg?.id, novaUser?.id);
  const [theme, setTheme] = useState("dark");
  const [toasts, setToasts] = useState([]);
  
  const addToast = (msg, type="info") => {
    const id = Date.now();
    setToasts(t => [...t, {id, msg, type}]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3500);
  };

  if (authLoading || (session && (!novaUser || !novaOrg))) {
    return (
      <div style={{display:'flex',justifyContent:'center',alignItems:'center',height:'100vh',background:'var(--bg)',color:'var(--text)',fontFamily:'sans-serif'}}>
        <style>{CSS}</style>
        <span className="spin" style={{marginRight: 10}}/> Loading Platform...
      </div>
    );
  }

  if (!novaUser) {
    return (
      <>
        <style>{CSS}</style>
        <div className={theme==="light"?"light":""} style={{minHeight:"100vh"}}>
          <LoginPage isLight={theme==="light"} toggleTheme={()=>setTheme(t=>t==="dark"?"light":"dark")} onLogin={signIn} error={authError}/>
        </div>
        <Toast toasts={toasts}/>
      </>
    );
  }

  const platformBridge = {
    orgs: [novaOrg],
    users: orgData.orgUsers || [],
    assessments: orgData.assessments || [],
    auditLog: orgData.auditLog || [],
    upsertOrg: () => {},
    deleteOrg: () => {},
    upsertUser: orgData.upsertUser,
    deleteUser: orgData.deleteUser,
    addAssessment: async (fields) => {
       const data = await orgData.createAssessment(fields);
       return data;
    },
    updateAssessment: (up) => orgData.updateAssessment(up.id, up),
    deleteAssessment: (id) => orgData.deleteAssessment(id),
    audit: (oId, aName, action, detail) => orgData.addAuditEntry(action, detail),
    _cu: novaUser,
    _org: novaOrg,
    doLogout: signOut
  };

  return (
    <PlatformContext.Provider value={platformBridge}>
      <NovaInnerApp theme={theme} setTheme={setTheme} toasts={toasts} addToast={addToast} />
    </PlatformContext.Provider>
  );
}
`;

code += newAppWrapper;

// In NovaInnerApp, we need to handle auth loading. Actually, we need to map cu and org
code = code.replace('const [cu,setCu]           = useState(null);', 'const cu = platform._cu;');
code = code.replace('const [org,setOrg]         = useState(null);', 'const org = platform._org;');
code = code.replace('const doLogout=()=>{\n    if(cu) platform.audit(org.id, cu.name, "Logout", "Session ended");\n    setCu(null); setOrg(null); setPage("dashboard"); setCurrent(null); setWizOpen(false);\n  };', 'const doLogout = () => { platform.doLogout(); };');

// Also remove `if(!cu) return <LoginPage... />`
code = code.replace('// LOGIN\n  if(!cu) return(\n    <>\n      <style>{CSS}</style>\n      <div className={isLight?"light":""} style={{minHeight:"100vh"}}>\n        <LoginPage isLight={isLight} toggleTheme={()=>setTheme(t=>t==="dark"?"light":"dark")} onLogin={doLogin}/>\n      </div>\n      <Toast toasts={toasts}/>\n    </>\n  );', '');

fs.writeFileSync('src/App.jsx', code);
console.log('Refactoring complete.');
