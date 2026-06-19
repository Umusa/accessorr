import React, { useState, useRef, useEffect, createContext, useContext } from "react";
import { Crown, Key, Landmark, ClipboardList, Microscope, Scroll, Eye, BarChart2, PlusCircle, History, Users, Search, IdCard, DollarSign, Building2, Home, Brain, CheckCircle, XCircle, AlertTriangle, Info, Lock } from "lucide-react";
import { useNovaAuth } from './hooks/useNovaAuth';
import { useOrgData } from './hooks/useOrgData';

const PlatformContext = createContext();

// ═══════════════════════════════════════════════════════════════════════════════
//  NOVA ASSESSOR  —  CLIENT APP  v3.0
//  Multi-tenant · org-siloed · managed by Nova Assessor Admin Console
//
//  Integration model (zero-import, works as a standalone JSX artifact):
//    • Reads/writes window.__NOVA_PLATFORM__ — the shared in-memory store
//      that the Admin Console seeds and maintains.
//    • Falls back to rich built-in seed data when the store is absent
//      (standalone / preview mode).
//    • Every user, assessment, and audit entry carries an orgId so data
//      is always perfectly siloed per organisation instance.
//    • Login resolves the user's organisation from their email; platform-wide
//      email uniqueness is enforced at the Admin Console level.
// ═══════════════════════════════════════════════════════════════════════════════

// ─── RBAC ─────────────────────────────────────────────────────────────────────
const ROLES = {
  SUPER_ADMIN: { label: "Super Admin", color: "#e05c5c", icon: <Crown size={14} /> },
  ADMIN: { label: "Admin", color: "#d4a843", icon: <Key size={14} /> },
  CREDIT_MGR: { label: "Credit Manager", color: "#4e9ef5", icon: <Landmark size={14} /> },
  LOAN_OFFICER: { label: "Loan Officer", color: "#3ecf8e", icon: <ClipboardList size={14} /> },
  ANALYST: { label: "Analyst", color: "#a78bfa", icon: <Microscope size={14} /> },
  AUDITOR: { label: "Auditor", color: "#f59e42", icon: <Scroll size={14} /> },
  VIEWER: { label: "Viewer", color: "#6b7898", icon: <Eye size={14} /> },
};

const PERMISSIONS = {
  "assess.create": { label: "Create Assessment", roles: ["SUPER_ADMIN", "ADMIN", "CREDIT_MGR", "LOAN_OFFICER"] },
  "assess.view": { label: "View Assessments", roles: ["SUPER_ADMIN", "ADMIN", "CREDIT_MGR", "LOAN_OFFICER", "ANALYST", "AUDITOR", "VIEWER"] },
  "assess.delete": { label: "Delete Assessment", roles: ["SUPER_ADMIN", "ADMIN", "CREDIT_MGR"] },
  "assess.rerun": { label: "Rerun Assessment", roles: ["SUPER_ADMIN", "ADMIN", "CREDIT_MGR", "LOAN_OFFICER"] },
  "assess.override": { label: "Override Risk Score", roles: ["SUPER_ADMIN", "ADMIN", "CREDIT_MGR"] },
  "assess.download": { label: "Download Report", roles: ["SUPER_ADMIN", "ADMIN", "CREDIT_MGR", "LOAN_OFFICER", "ANALYST", "AUDITOR"] },
  "users.view": { label: "View Users", roles: ["SUPER_ADMIN", "ADMIN"] },
  "users.create": { label: "Create Users", roles: ["SUPER_ADMIN", "ADMIN"] },
  "users.edit": { label: "Edit Users", roles: ["SUPER_ADMIN", "ADMIN"] },
  "users.delete": { label: "Delete Users", roles: ["SUPER_ADMIN"] },
  "users.role": { label: "Change User Role", roles: ["SUPER_ADMIN"] },
  "users.status": { label: "Activate/Suspend User", roles: ["SUPER_ADMIN", "ADMIN"] },
  "audit.view": { label: "View Audit Log", roles: ["SUPER_ADMIN", "ADMIN", "AUDITOR", "CREDIT_MGR"] },
  "audit.export": { label: "Export Audit Log", roles: ["SUPER_ADMIN", "AUDITOR"] },
  "dash.view": { label: "View Dashboard", roles: ["SUPER_ADMIN", "ADMIN", "CREDIT_MGR", "LOAN_OFFICER", "ANALYST", "AUDITOR", "VIEWER"] },
  "dash.full": { label: "Full Portfolio View", roles: ["SUPER_ADMIN", "ADMIN", "CREDIT_MGR", "AUDITOR"] },
  "settings.view": { label: "View Settings", roles: ["SUPER_ADMIN", "ADMIN"] },
};

const LICENCE_TIERS = {
  STARTER: { label: "Starter", color: "#64748b", limit: 100, monthly: 49 },
  GROWTH: { label: "Growth", color: "#3b82f6", limit: 250, monthly: 149 },
  SCALE: { label: "Scale", color: "#8b5cf6", limit: 500, monthly: 349 },
  ENTERPRISE: { label: "Enterprise", color: "#10b981", limit: 99999, monthly: 799 },
};

const can = (user, perm) => !!(user && PERMISSIONS[perm]?.roles.includes(user.role));

// ─── helpers ──────────────────────────────────────────────────────────────────
const genAsmtId = () => {
  const d = new Date();
  return `ASMT-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${Math.floor(1000 + Math.random() * 8999)}`;
};
const genUid = () => "u" + Math.random().toString(36).slice(2, 9).toUpperCase();
const tsNow = () => new Date().toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const today = () => new Date().toISOString().slice(0, 10);
const initials = (name) => (name || "?").split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();
const AVATAR_COLORS = ["#4e9ef5", "#3ecf8e", "#d4a843", "#a78bfa", "#f59e42", "#e05c5c", "#06b6d4", "#f97316"];
const avatarBg = (uid) => AVATAR_COLORS[(uid || "u0").charCodeAt((uid || "u0").length - 1) % AVATAR_COLORS.length];

// ─── PLATFORM STORE ───────────────────────────────────────────────────────────
// Standalone seed — rich enough to demo the full feature set with two orgs
const SEED_ORGS = [
  { id: "ORG-001", name: "FirstBank Nigeria Ltd", country: "Nigeria", sector: "Banking", tier: "ENTERPRISE", status: "ACTIVE", createdAt: "2026-01-10", licenceExpiry: "2027-01-10", assessmentCount: 0 },
  { id: "ORG-002", name: "Sterling Micro Finance", country: "Nigeria", sector: "Microfinance", tier: "GROWTH", status: "ACTIVE", createdAt: "2026-02-15", licenceExpiry: "2027-02-15", assessmentCount: 0 },
  { id: "ORG-003", name: "Polaris Leasing Ltd", country: "Nigeria", sector: "Leasing", tier: "STARTER", status: "SUSPENDED", createdAt: "2026-05-01", licenceExpiry: "2026-06-30", assessmentCount: 0 },
];

const SEED_USERS = [
  // ORG-001  FirstBank
  { id: "u001", orgId: "ORG-001", name: "Adaeze Okafor", email: "adaeze@firstbank.ng", password: "admin123", role: "SUPER_ADMIN", status: "ACTIVE", dept: "Administration", lastLogin: "03 Jun 2026 09:12", createdAt: "10 Jan 2026" },
  { id: "u002", orgId: "ORG-001", name: "Chukwuemeka Eze", email: "emeka@firstbank.ng", password: "admin456", role: "ADMIN", status: "ACTIVE", dept: "Operations", lastLogin: "03 Jun 2026 08:45", createdAt: "15 Jan 2026" },
  { id: "u003", orgId: "ORG-001", name: "Ngozi Adeyemi", email: "ngozi@firstbank.ng", password: "credit789", role: "CREDIT_MGR", status: "ACTIVE", dept: "Credit Risk", lastLogin: "02 Jun 2026 17:30", createdAt: "01 Feb 2026" },
  { id: "u004", orgId: "ORG-001", name: "Babatunde Lawal", email: "babs@firstbank.ng", password: "loan001", role: "LOAN_OFFICER", status: "ACTIVE", dept: "Retail Banking", lastLogin: "03 Jun 2026 07:58", createdAt: "01 Feb 2026" },
  { id: "u005", orgId: "ORG-001", name: "Funmi Adeleke", email: "funmi@firstbank.ng", password: "analyst2", role: "ANALYST", status: "ACTIVE", dept: "Analytics", lastLogin: "01 Jun 2026 14:20", createdAt: "10 Feb 2026" },
  { id: "u006", orgId: "ORG-001", name: "Kelechi Nwosu", email: "kelechi@firstbank.ng", password: "audit333", role: "AUDITOR", status: "ACTIVE", dept: "Internal Audit", lastLogin: "03 Jun 2026 10:00", createdAt: "20 Feb 2026" },
  { id: "u007", orgId: "ORG-001", name: "Amara Obi", email: "amara@firstbank.ng", password: "viewer44", role: "VIEWER", status: "SUSPENDED", dept: "Compliance", lastLogin: "28 May 2026 11:00", createdAt: "01 Mar 2026" },
  // ORG-002  Sterling
  { id: "u010", orgId: "ORG-002", name: "Ngozi Bello", email: "ngozi@sterling-mf.ng", password: "admin789", role: "SUPER_ADMIN", status: "ACTIVE", dept: "Administration", lastLogin: "01 Jun 2026 11:00", createdAt: "15 Feb 2026" },
  { id: "u011", orgId: "ORG-002", name: "Bayo Adeleke", email: "bayo@sterling-mf.ng", password: "credit000", role: "CREDIT_MGR", status: "ACTIVE", dept: "Credit", lastLogin: "30 May 2026 09:00", createdAt: "20 Feb 2026" },
  { id: "u012", orgId: "ORG-002", name: "Sade Okuwa", email: "sade@sterling-mf.ng", password: "loan002", role: "LOAN_OFFICER", status: "ACTIVE", dept: "Loans", lastLogin: "02 Jun 2026 13:00", createdAt: "01 Mar 2026" },
  // ORG-003  Polaris (SUSPENDED — login blocked)
  { id: "u020", orgId: "ORG-003", name: "Sola Adeyemi", email: "sola@polaris-lease.ng", password: "trial001", role: "SUPER_ADMIN", status: "ACTIVE", dept: "Administration", lastLogin: "01 May 2026 10:00", createdAt: "01 May 2026" },
];

// Initialise the shared platform store exactly once per page load.
// The Admin Console writes to the same object; both apps share live state.
function initPlatformStore() {
  if (window.__NOVA_PLATFORM__) return window.__NOVA_PLATFORM__;
  const store = {
    orgs: [...SEED_ORGS],
    users: [...SEED_USERS],
    assessments: [],
    auditLog: [],
    _listeners: [],
    // notify both apps on any write
    notify() { this._listeners.forEach(fn => fn()); },
    subscribe(fn) { this._listeners.push(fn); return () => { this._listeners = this._listeners.filter(f => f !== fn); }; },
    // ── org ops ─────────────────────────────────────────────────────────────
    upsertOrg(org) {
      const i = this.orgs.findIndex(o => o.id === org.id);
      if (i >= 0) this.orgs[i] = { ...this.orgs[i], ...org }; else this.orgs.push(org);
      this.notify();
    },
    deleteOrg(id) { this.orgs = this.orgs.filter(o => o.id !== id); this.notify(); },
    // ── user ops ─────────────────────────────────────────────────────────────
    upsertUser(user) {
      const i = this.users.findIndex(u => u.id === user.id);
      if (i >= 0) this.users[i] = { ...this.users[i], ...user }; else this.users.push(user);
      this.notify();
    },
    deleteUser(id) { this.users = this.users.filter(u => u.id !== id); this.notify(); },
    // ── assessment ops ───────────────────────────────────────────────────────
    addAssessment(a) {
      this.assessments.push(a);
      const org = this.orgs.find(o => o.id === a.orgId);
      if (org) { org.assessmentCount = (org.assessmentCount || 0) + 1; }
      this.notify();
    },
    updateAssessment(a) {
      const i = this.assessments.findIndex(x => x.id === a.id);
      if (i >= 0) this.assessments[i] = a;
      this.notify();
    },
    deleteAssessment(id) {
      const a = this.assessments.find(x => x.id === id);
      if (a) { const org = this.orgs.find(o => o.id === a.orgId); if (org) org.assessmentCount = Math.max(0, (org.assessmentCount || 0) - 1); }
      this.assessments = this.assessments.filter(x => x.id !== id);
      this.notify();
    },
    // ── audit ────────────────────────────────────────────────────────────────
    audit(orgId, actor, action, detail = "") {
      this.auditLog.push({ id: "AL-" + genUid(), orgId, time: tsNow(), actor, action, detail });
      this.notify();
    },
  };
  window.__NOVA_PLATFORM__ = store;
  return store;
}

// Custom hook — re-renders whenever the store fires notify()
function usePlatform() {
  return useContext(PlatformContext);
}

// ─── CSS (preserved exactly from the uploaded file, unchanged) ────────────────
const CSS = `
  @import url('https://fonts.bunny.net/css?family=aptos:400,500,600,700|aptos-display:600,700,800&display=swap');
  *,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}
  :root{
    --bg:#0d1117;--surface:#161b27;--surface2:#1c2333;--border:#252f45;
    --accent:#5b8dee;--accent-soft:#5b8dee22;--accent2:#38d9a9;
    --danger:#fc5c7d;--success:#38d9a9;--warn:#ffa94d;
    --text:#e2e8f5;--muted:#64748b;--muted2:#8896b3;
    --shadow:0 4px 24px #00000050;--card-hover:#252f45;--table-row:#161b27;
    --f:'Aptos','Segoe UI',system-ui,sans-serif;
    --fd:'Aptos Display','Segoe UI Display',system-ui,sans-serif;
    --r:10px;--r2:16px;--glow:0 0 0 3px #5b8dee30;
  }
  .light{
    --bg:#f4f6fb;--surface:#ffffff;--surface2:#f0f3fa;--border:#e2e8f0;
    --accent:#3b6fd4;--accent-soft:#3b6fd418;--accent2:#0d9e74;
    --danger:#e63946;--success:#0d9e74;--warn:#d97706;
    --text:#1e2a3a;--muted:#64748b;--muted2:#94a3b8;
    --shadow:0 2px 16px #1e2a3a14;--card-hover:#e8edf8;--table-row:#f7f9fd;
    --glow:0 0 0 3px #3b6fd425;
  }
  *{transition:background-color .2s ease,border-color .2s ease,color .08s ease,box-shadow .2s ease;}
  .spin,.pb,.pb::after,.sr circle,.theme-thumb,.theme-track{transition:none !important;}
  .theme-thumb{transition:transform .25s cubic-bezier(.34,1.56,.64,1) !important;}
  .theme-track{transition:background .25s ease !important;}
  body{background:var(--bg);color:var(--text);font-family:var(--f);font-size:14px;line-height:1.5;-webkit-font-smoothing:antialiased;}
  /* THEME BTN */
  .theme-btn{display:flex;align-items:center;gap:8px;padding:6px 12px 6px 8px;background:var(--surface2);border:1px solid var(--border);border-radius:999px;cursor:pointer;font-family:var(--f);font-size:12px;font-weight:500;color:var(--muted2);user-select:none;}
  .theme-btn:hover{border-color:var(--accent);color:var(--text);}
  .theme-track{width:34px;height:20px;border-radius:999px;background:var(--border);position:relative;flex-shrink:0;}
  .light .theme-track{background:var(--accent);}
  .theme-thumb{position:absolute;top:3px;left:3px;width:14px;height:14px;border-radius:50%;background:#fff;box-shadow:0 1px 4px #00000030;}
  .light .theme-thumb{transform:translateX(14px);}
  /* LOGIN */
  .login-wrap{min-height:100vh;display:flex;align-items:center;justify-content:center;
    background:radial-gradient(ellipse 65% 55% at 8% 15%,#5b8dee18 0%,transparent 55%),radial-gradient(ellipse 50% 45% at 92% 88%,#38d9a912 0%,transparent 55%),var(--bg);}
  .light .login-wrap{background:radial-gradient(ellipse 65% 55% at 8% 15%,#3b6fd412 0%,transparent 55%),radial-gradient(ellipse 50% 45% at 92% 88%,#0d9e7410 0%,transparent 55%),var(--bg);}
  .login-outer{position:fixed;top:20px;right:24px;z-index:10;}
  .login-card{width:480px;background:var(--surface);border:1px solid var(--border);border-radius:24px;padding:44px;box-shadow:0 32px 80px #00000066;animation:fadeUp .45s cubic-bezier(.22,1,.36,1);}
  .light .login-card{box-shadow:0 8px 48px #1e2a3a14;}
  @keyframes fadeUp{from{opacity:0;transform:translateY(28px)}to{opacity:1;transform:translateY(0)}}
  .login-logo{display:flex;align-items:center;gap:14px;margin-bottom:32px;}
  .login-logo-mark{width:46px;height:46px;border-radius:14px;background:linear-gradient(135deg,var(--accent),#3a5bc7);display:flex;align-items:center;justify-content:center;font-family:var(--fd);font-size:20px;font-weight:800;color:#fff;box-shadow:0 4px 16px #5b8dee40;}
  .login-logo-name{font-family:var(--fd);font-size:22px;font-weight:800;color:var(--text);}
  .login-logo-tag{font-size:11px;color:var(--muted);font-weight:400;margin-top:1px;}
  .login-title{font-family:var(--fd);font-size:26px;font-weight:800;margin-bottom:6px;color:var(--text);}
  .login-sub{color:var(--muted);font-size:13px;margin-bottom:28px;line-height:1.6;}
  .login-err{background:color-mix(in srgb,var(--danger) 12%,transparent);border:1px solid color-mix(in srgb,var(--danger) 30%,transparent);border-radius:10px;padding:11px 14px;margin-bottom:18px;font-size:12px;color:var(--danger);display:flex;align-items:center;gap:8px;font-weight:500;}
  .login-hint{background:var(--surface2);border:1px solid var(--border);border-radius:12px;padding:16px;margin-top:22px;font-size:11px;color:var(--muted2);line-height:2;}
  .hint-row{cursor:pointer;padding:3px 6px;border-radius:6px;transition:background .1s;display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
  .hint-row:hover{background:var(--border);}
  .org-banner{background:var(--accent-soft);border:1px solid color-mix(in srgb,var(--accent) 30%,transparent);border-radius:10px;padding:10px 14px;margin-bottom:16px;font-size:12px;color:var(--accent);font-weight:600;display:flex;align-items:center;gap:8px;}
  .suspended-wall{text-align:center;padding:32px;color:var(--danger);}
  /* APP SHELL */
  .app{min-height:100vh;display:grid;grid-template-rows:auto 1fr;grid-template-columns:252px 1fr;grid-template-areas:"header header" "sidebar main";overflow-x:hidden;}
    background:radial-gradient(ellipse 70% 50% at 15% -5%,#5b8dee12 0%,transparent 60%),radial-gradient(ellipse 55% 40% at 85% 110%,#38d9a90a 0%,transparent 55%),var(--bg);}
  .light .app{background:radial-gradient(ellipse 70% 50% at 15% -5%,#3b6fd40d 0%,transparent 60%),radial-gradient(ellipse 55% 40% at 85% 110%,#0d9e7408 0%,transparent 55%),var(--bg);}
  /* HEADER */
  .header{grid-area:header;display:flex;align-items:center;gap:14px;padding:0 28px;height:60px;background:var(--surface);border-bottom:1px solid var(--border);position:sticky;top:0;z-index:100;backdrop-filter:blur(12px);}
  .logo{display:flex;align-items:center;gap:11px;}
  .logo-mark{width:32px;height:32px;border-radius:10px;background:linear-gradient(135deg,var(--accent),#3a5bc7);display:flex;align-items:center;justify-content:center;font-size:15px;color:#fff;font-weight:800;box-shadow:0 2px 10px #5b8dee35;}
  .logo-wordmark{font-family:var(--fd);font-size:16px;font-weight:800;}
  .org-pill{font-size:11px;font-weight:600;color:var(--accent);background:var(--accent-soft);border:1px solid color-mix(in srgb,var(--accent) 25%,transparent);padding:3px 10px;border-radius:999px;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .tier-pill{font-size:10px;font-weight:600;padding:2px 8px;border-radius:999px;}
  .h-right{margin-left:auto;display:flex;align-items:center;gap:10px;}
  .asmt-badge{font-size:11px;color:var(--accent);font-weight:600;background:var(--accent-soft);border:1px solid color-mix(in srgb,var(--accent) 25%,transparent);padding:4px 10px;border-radius:999px;}
  .user-chip{display:flex;align-items:center;gap:8px;padding:5px 12px 5px 6px;border-radius:999px;background:var(--surface2);border:1px solid var(--border);}
  .u-name{font-size:12px;font-weight:600;color:var(--text);}
  .logout-btn{font-size:12px;font-weight:500;color:var(--muted);background:transparent;border:1px solid var(--border);border-radius:8px;padding:5px 12px;cursor:pointer;font-family:var(--f);}
  .logout-btn:hover{color:var(--danger);border-color:var(--danger);}
  /* SIDEBAR */
  .sidebar{grid-area:sidebar;background:var(--surface);border-right:1px solid var(--border);padding:16px 0;display:flex;flex-direction:column;gap:2px;position:sticky;top:60px;height:calc(100vh - 60px);overflow-y:auto;}
  .nav-section{margin-bottom:8px;}
  .nav-label{font-size:10px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);padding:10px 20px 4px;}
  .nav-item{display:flex;align-items:center;gap:10px;padding:9px 16px;cursor:pointer;font-size:13px;font-weight:500;color:var(--muted2);border-radius:8px;margin:0 6px;}
  .nav-item:hover{color:var(--text);background:var(--surface2);}
  .nav-item.active{color:var(--accent);background:var(--accent-soft);font-weight:600;}
  .nav-icon{font-size:15px;width:22px;text-align:center;flex-shrink:0;}
  .nav-count{margin-left:auto;font-size:10px;font-weight:600;background:var(--surface2);border:1px solid var(--border);padding:2px 7px;border-radius:999px;color:var(--muted);}
  .nav-item.active .nav-count{background:var(--accent-soft);border-color:color-mix(in srgb,var(--accent) 25%,transparent);color:var(--accent);}
  .sf{margin-top:auto;padding:16px 18px;border-top:1px solid var(--border);font-size:11px;color:var(--muted);line-height:1.8;}
  .vdot{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--success);margin-right:5px;}
  /* QUOTA BANNER */
  .quota-banner{background:color-mix(in srgb,var(--danger) 10%,transparent);border:1px solid color-mix(in srgb,var(--danger) 28%,transparent);border-radius:12px;padding:12px 16px;margin-bottom:18px;font-size:13px;color:var(--danger);display:flex;align-items:center;gap:10px;font-weight:500;}
  /* ASSESSMENT WIZARD MODAL */
  .wiz-overlay{position:fixed;inset:0;background:#00000075;z-index:300;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(8px);animation:wiz-in .25s cubic-bezier(.22,1,.36,1);}
  .light .wiz-overlay{background:#0000003a;}
  @keyframes wiz-in{from{opacity:0;transform:scale(.97)}to{opacity:1;transform:scale(1)}}
  .wiz-card{background:var(--surface);border:1px solid var(--border);border-radius:22px;width:700px;max-width:calc(100vw - 32px);max-height:92vh;display:flex;flex-direction:column;box-shadow:0 40px 100px #000000bb;overflow:hidden;}
  .light .wiz-card{box-shadow:0 12px 56px #1e2a3a22;}
  .wiz-header{padding:22px 28px 0;flex-shrink:0;}
  .wiz-title{font-family:var(--fd);font-size:19px;font-weight:800;color:var(--text);margin-bottom:3px;}
  .wiz-sub{font-size:12px;color:var(--muted);}
  /* step indicator */
  .wiz-steps{display:flex;align-items:center;gap:0;padding:18px 28px 0;flex-shrink:0;}
  .wiz-step{display:flex;align-items:center;gap:8px;flex:1;}
  .wiz-step-num{width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;flex-shrink:0;transition:all .2s;}
  .wiz-step.done .wiz-step-num{background:var(--success);color:#fff;}
  .wiz-step.active .wiz-step-num{background:var(--accent);color:#fff;box-shadow:0 0 0 4px color-mix(in srgb,var(--accent) 22%,transparent);}
  .wiz-step.idle .wiz-step-num{background:var(--surface2);border:1px solid var(--border);color:var(--muted);}
  .wiz-step-label{font-size:11px;font-weight:600;color:var(--muted);transition:color .2s;}
  .wiz-step.active .wiz-step-label{color:var(--text);}
  .wiz-step.done .wiz-step-label{color:var(--success);}
  .wiz-step-line{flex:1;height:1px;background:var(--border);margin:0 8px;}
  .wiz-step.done .wiz-step-line{background:var(--success);}
  /* body scroll area */
  .wiz-body{flex:1;overflow-y:auto;padding:22px 28px;}
  .wiz-footer{padding:16px 28px;border-top:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;flex-shrink:0;background:var(--surface);}
  /* running overlay inside wiz-card */
  .wiz-running{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:36px 28px;gap:18px;}
  .wiz-run-icon{font-size:44px;animation:pulse 1.8s ease-in-out infinite;}
  @keyframes pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.65;transform:scale(.93)}}
  .wiz-run-title{font-family:var(--fd);font-size:18px;font-weight:800;color:var(--text);text-align:center;}
  .wiz-run-sub{font-size:13px;color:var(--muted);text-align:center;}
  .wiz-pipe{display:flex;gap:6px;width:100%;margin-top:8px;}
  .wiz-pipe-step{flex:1;border-radius:8px;padding:10px 8px;text-align:center;font-size:10px;font-weight:600;border:1px solid var(--border);background:var(--surface2);transition:all .3s;}
  .wiz-pipe-step.done{border-color:var(--success);background:color-mix(in srgb,var(--success) 10%,transparent);color:var(--success);}
  .wiz-pipe-step.active{border-color:var(--accent);background:var(--accent-soft);color:var(--accent);}
  .wiz-pipe-step.idle{color:var(--muted);}
  /* domain chips in step 3 */
  .domain-grid{display:flex;flex-direction:column;gap:7px;}
  .domain-chip{display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:12px;cursor:pointer;border:1px solid var(--border);background:var(--surface2);transition:all .15s;}
  .domain-chip:hover{border-color:var(--accent);}
  .domain-chip.active{border-color:var(--accent);background:var(--accent-soft);}
  .domain-chip-check{width:18px;height:18px;border-radius:5px;border:2px solid var(--border);display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:all .15s;}
  .domain-chip.active .domain-chip-check{background:var(--accent);border-color:var(--accent);}
  /* inline field rows */
  .field-row{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;}
  .field-row.triple{grid-template-columns:1fr 1fr 1fr;}
  .field-row.single{grid-template-columns:1fr;}
  /* compact upload inside wizard */
  .wiz-upload{border:2px dashed var(--border);border-radius:14px;padding:28px 20px;text-align:center;cursor:pointer;position:relative;overflow:hidden;transition:all .2s;}
  .wiz-upload:hover,.wiz-upload.drag{border-color:var(--accent);background:var(--accent-soft);}
  .wiz-upload input{position:absolute;inset:0;opacity:0;cursor:pointer;}
  /* MAIN */
  .main{grid-area:main;background:var(--bg);padding:32px 40px;overflow-x:hidden;min-width:0;}
  .page-title{font-family:var(--fd);font-size:28px;font-weight:800;letter-spacing:-.03em;margin-bottom:4px;color:var(--text);}
  .page-sub{color:var(--muted);font-size:14px;margin-bottom:28px;font-weight:400;}
  /* CARDS */
  .card{background:var(--surface);border:1px solid var(--border);border-radius:var(--r2);padding:24px;transition:box-shadow .2s,border-color .2s;}
  .card:hover{border-color:var(--card-hover);box-shadow:var(--shadow);}
  .card-title{font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-bottom:18px;display:flex;align-items:center;gap:8px;}
  .card-title::after{content:'';flex:1;height:1px;background:var(--border);}
  /* UPLOAD */
  .upload-zone{border:2px dashed var(--border);border-radius:var(--r2);padding:44px;text-align:center;cursor:pointer;transition:all .2s;position:relative;overflow:hidden;}
  .upload-zone:hover,.drag-over{border-color:var(--accent);background:var(--accent-soft);}
  .upload-icon{font-size:38px;margin-bottom:14px;}
  .upload-text{font-family:var(--fd);font-size:16px;font-weight:700;margin-bottom:6px;}
  .upload-hint{font-size:12px;color:var(--muted);font-weight:400;}
  .upload-zone input{position:absolute;inset:0;opacity:0;cursor:pointer;}
  /* FORMS */
  .form-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;}
  .fg{display:flex;flex-direction:column;gap:6px;}
  .fg.full{grid-column:1/-1;}
  label{font-size:11px;font-weight:600;color:var(--muted);letter-spacing:.05em;text-transform:uppercase;}
  input,select,textarea{background:var(--surface2);border:1px solid var(--border);border-radius:10px;color:var(--text);font-family:var(--f);font-size:13px;padding:10px 13px;outline:none;width:100%;font-weight:400;}
  input:focus,select:focus,textarea:focus{border-color:var(--accent);box-shadow:var(--glow);}
  input:disabled,select:disabled{opacity:.5;cursor:not-allowed;}
  select option{background:var(--surface);}
  textarea{resize:vertical;min-height:82px;line-height:1.6;}
  .ferr{color:var(--danger);font-size:11px;font-weight:500;}
  /* BUTTONS */
  .btn{display:inline-flex;align-items:center;gap:7px;font-family:var(--f);font-size:13px;font-weight:600;padding:9px 20px;border-radius:10px;border:none;cursor:pointer;letter-spacing:.01em;}
  .bp{background:linear-gradient(135deg,var(--accent),#3a5bc7);color:#fff;box-shadow:0 2px 12px #5b8dee35;}
  .bp:hover{filter:brightness(1.08);transform:translateY(-1px);box-shadow:0 4px 18px #5b8dee45;}
  .bg{background:var(--surface2);color:var(--muted2);border:1px solid var(--border);}
  .bg:hover{color:var(--text);border-color:var(--card-hover);background:var(--border);}
  .bd{background:color-mix(in srgb,var(--danger) 12%,transparent);color:var(--danger);border:1px solid color-mix(in srgb,var(--danger) 25%,transparent);}
  .bd:hover{background:color-mix(in srgb,var(--danger) 20%,transparent);}
  .bs{background:color-mix(in srgb,var(--success) 12%,transparent);color:var(--success);border:1px solid color-mix(in srgb,var(--success) 25%,transparent);}
  .bs:hover{background:color-mix(in srgb,var(--success) 20%,transparent);}
  .bw{background:color-mix(in srgb,var(--warn) 12%,transparent);color:var(--warn);border:1px solid color-mix(in srgb,var(--warn) 25%,transparent);}
  .bw:hover{background:color-mix(in srgb,var(--warn) 20%,transparent);}
  .btn:disabled{opacity:.4;cursor:not-allowed;transform:none;box-shadow:none;}
  .sm{padding:6px 13px;font-size:12px;border-radius:8px;}
  /* PROGRESS */
  .pw{background:var(--surface2);border-radius:999px;height:6px;overflow:hidden;margin:8px 0;}
  .pb{height:100%;border-radius:999px;background:linear-gradient(90deg,var(--accent),var(--accent2));position:relative;overflow:hidden;}
  .pb::after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,transparent,rgba(255,255,255,.3),transparent);animation:shimmer 1.6s infinite;}
  @keyframes shimmer{0%{transform:translateX(-100%)}100%{transform:translateX(100%)}}
  /* RISK RING */
  .srw{display:flex;flex-direction:column;align-items:center;gap:10px;}
  .sr{position:relative;width:148px;height:148px;}
  .sr svg{transform:rotate(-90deg);}
  .sn{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:var(--fd);font-weight:800;}
  .sv{font-size:38px;line-height:1;}
  .sl{font-size:11px;color:var(--muted);font-weight:500;}
  .rb{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:600;padding:4px 12px;border-radius:999px;}
  .rLOW   {background:color-mix(in srgb,var(--success) 14%,transparent);color:var(--success);border:1px solid color-mix(in srgb,var(--success) 30%,transparent);}
  .rMEDIUM{background:color-mix(in srgb,var(--warn)    14%,transparent);color:var(--warn);   border:1px solid color-mix(in srgb,var(--warn)    30%,transparent);}
  .rHIGH  {background:color-mix(in srgb,var(--danger)  14%,transparent);color:var(--danger); border:1px solid color-mix(in srgb,var(--danger)  30%,transparent);}
  /* CONCERNS / RECS */
  .clist{display:flex;flex-direction:column;gap:10px;}
  .ci{background:var(--surface2);border:1px solid var(--border);border-radius:12px;padding:14px 16px;display:flex;gap:12px;align-items:flex-start;}
  .csev{font-size:10px;font-weight:700;padding:3px 8px;border-radius:6px;white-space:nowrap;margin-top:1px;letter-spacing:.04em;}
  .sH{background:color-mix(in srgb,var(--danger) 16%,transparent);color:var(--danger);}
  .sM{background:color-mix(in srgb,var(--warn)   16%,transparent);color:var(--warn);}
  .sL{background:color-mix(in srgb,var(--success) 16%,transparent);color:var(--success);}
  .ct{font-size:13px;line-height:1.6;color:var(--text);}
  .cc{font-size:11px;color:var(--muted);margin-top:3px;font-weight:500;}
  .ri{background:var(--surface2);border-left:3px solid var(--accent2);border-radius:0 12px 12px 0;padding:12px 16px;margin-bottom:10px;font-size:13px;line-height:1.6;}
  .rp{font-size:10px;color:var(--accent2);margin-bottom:4px;font-weight:700;letter-spacing:.05em;}
  /* TABLES */
  .tbl{width:100%;border-collapse:collapse;}
  .tbl th{font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);padding:10px 14px;border-bottom:1px solid var(--border);text-align:left;}
  .tbl td{padding:11px 14px;border-bottom:1px solid var(--table-row);font-size:13px;vertical-align:middle;}
  .tbl tr:last-child td{border-bottom:none;}
  .tbl tr:hover td{background:var(--surface2);}
  .tbl td:first-child{font-size:11px;font-weight:600;color:var(--accent);}
  /* AUDIT */
  .ae{display:flex;gap:14px;padding:11px 0;border-bottom:1px solid var(--border);font-size:13px;}
  .at{font-size:11px;color:var(--muted);width:140px;flex-shrink:0;padding-top:1px;font-weight:400;}
  .aa{color:var(--accent);font-size:12px;font-weight:600;}
  /* METRICS */
  .mrow{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px;margin-bottom:24px;}
  .mt2{background:var(--surface);border:1px solid var(--border);border-radius:var(--r2);padding:20px 22px;}
  .ml{font-size:11px;font-weight:600;color:var(--muted);margin-bottom:10px;letter-spacing:.05em;text-transform:uppercase;}
  .mv{font-family:var(--fd);font-size:28px;font-weight:800;line-height:1;}
  .ms{font-size:11px;color:var(--muted);margin-top:6px;font-weight:400;}
  /* PIPELINE */
  .pipeline{display:flex;margin:20px 0;gap:4px;}
  .ps{flex:1;padding:12px 14px;background:var(--surface2);border:1px solid var(--border);border-radius:10px;position:relative;font-size:11px;font-weight:500;}
  .ps:not(:last-child)::after{content:'›';position:absolute;right:-10px;top:50%;transform:translateY(-50%);z-index:2;color:var(--muted);font-size:16px;font-weight:300;}
  .ps.done{border-color:var(--success);background:color-mix(in srgb,var(--success) 8%,transparent);}
  .ps.active{border-color:var(--accent);background:var(--accent-soft);}
  .ps.pending{opacity:.45;}
  .pn{font-size:9px;color:var(--muted);margin-bottom:4px;font-weight:400;}
  .pname{font-weight:600;color:var(--text);}
  .pst{font-size:9px;margin-top:4px;font-weight:500;}
  .ps.done .pst{color:var(--success);}.ps.active .pst{color:var(--accent);}
  /* TABS */
  .tabs{display:flex;gap:4px;margin-bottom:22px;border-bottom:1px solid var(--border);}
  .tab{font-size:13px;font-weight:500;padding:10px 16px;cursor:pointer;color:var(--muted);border-bottom:2px solid transparent;transition:all .15s;margin-bottom:-1px;border-radius:8px 8px 0 0;}
  .tab:hover{color:var(--text);background:var(--surface2);}
  .tab.active{color:var(--accent);border-bottom-color:var(--accent);font-weight:600;background:var(--accent-soft);}
  /* USER CARDS */
  .ugrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px;}
  .uc{background:var(--surface);border:1px solid var(--border);border-radius:var(--r2);padding:20px;transition:all .2s;}
  .uc:hover{border-color:var(--accent);box-shadow:var(--shadow);transform:translateY(-2px);}
  .uch{display:flex;align-items:center;gap:12px;margin-bottom:16px;}
  .uname{font-family:var(--fd);font-size:15px;font-weight:700;}
  .uemail{font-size:11px;color:var(--muted);font-weight:400;margin-top:1px;}
  .umeta{display:grid;grid-template-columns:auto 1fr;gap:5px 14px;font-size:11px;margin-bottom:16px;}
  .umk{color:var(--muted);font-weight:500;}
  .ua{display:flex;gap:6px;flex-wrap:wrap;}
  .stb{display:inline-flex;align-items:center;gap:5px;font-size:10px;font-weight:600;padding:3px 9px;border-radius:999px;}
  .stACTIVE   {background:color-mix(in srgb,var(--success) 14%,transparent);color:var(--success);border:1px solid color-mix(in srgb,var(--success) 28%,transparent);}
  .stSUSPENDED{background:color-mix(in srgb,var(--danger)  14%,transparent);color:var(--danger); border:1px solid color-mix(in srgb,var(--danger)  28%,transparent);}
  .stPENDING  {background:color-mix(in srgb,var(--warn)    14%,transparent);color:var(--warn);   border:1px solid color-mix(in srgb,var(--warn)    28%,transparent);}
  .rp2{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:600;padding:3px 9px;border-radius:999px;background:var(--surface2);border:1px solid var(--border);}
  /* PERM TABLE */
  .ptbl{width:100%;border-collapse:collapse;}
  .ptbl th{font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);padding:8px 10px;border-bottom:1px solid var(--border);text-align:center;white-space:nowrap;}
  .ptbl th:first-child{text-align:left;}
  .ptbl td{padding:8px 10px;border-bottom:1px solid var(--table-row);font-size:12px;text-align:center;}
  .ptbl td:first-child{text-align:left;font-size:11px;color:var(--muted);font-weight:500;}
  .ptbl tr:hover td{background:var(--surface2);}
  .pgh td{background:var(--surface2);font-size:10px;font-weight:700;color:var(--accent);letter-spacing:.1em;text-align:left !important;padding:10px 10px 4px;text-transform:uppercase;}
  /* FILE CHIP */
  .fc{display:inline-flex;align-items:center;gap:8px;background:var(--surface2);border:1px solid var(--border);border-radius:10px;padding:9px 14px;font-size:12px;font-weight:500;}
  /* MODAL */
  .mo{position:fixed;inset:0;background:#00000060;z-index:200;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(6px);animation:fi .2s ease;}
  .light .mo{background:#00000028;}
  @keyframes fi{from{opacity:0}to{opacity:1}}
  .md{background:var(--surface);border:1px solid var(--border);border-radius:20px;padding:32px;width:520px;max-height:90vh;overflow-y:auto;box-shadow:0 32px 80px #000000a0;}
  .light .md{box-shadow:0 8px 48px #1e2a3a18;}
  .md-title{font-family:var(--fd);font-size:20px;font-weight:800;margin-bottom:6px;}
  .md-sub{color:var(--muted);font-size:13px;margin-bottom:22px;line-height:1.6;}
  /* TOAST */
  .tw{position:fixed;bottom:24px;right:24px;z-index:999;display:flex;flex-direction:column;gap:8px;}
  .toast{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:13px 17px;font-size:13px;font-weight:500;box-shadow:0 8px 32px #00000055;animation:si .22s cubic-bezier(.22,1,.36,1);display:flex;align-items:center;gap:10px;min-width:280px;}
  .light .toast{box-shadow:0 4px 20px #1e2a3a18;}
  .toast.success{border-color:color-mix(in srgb,var(--success) 40%,transparent);}
  .toast.error  {border-color:color-mix(in srgb,var(--danger)  40%,transparent);}
  .toast.warn   {border-color:color-mix(in srgb,var(--warn)    40%,transparent);}
  @keyframes si{from{transform:translateX(40px);opacity:0}to{transform:translateX(0);opacity:1}}
  /* UTILS */
  .g8{display:flex;gap:8px;} .g12{display:flex;gap:12px;} .g16{display:flex;gap:16px;}
  .fb{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:16px;}
  .g2{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;}
  .mt8{margin-top:8px;}.mt12{margin-top:12px;}.mt16{margin-top:16px;}.mt20{margin-top:20px;}
  .mb8{margin-bottom:8px;}.mb16{margin-bottom:16px;}
  .mono{font-size:11px;color:var(--muted);}
  .ca{color:var(--accent);}.cs{color:var(--success);}.cd{color:var(--danger);}
  .ch{font-family:var(--fd);font-weight:700;}
  .sep{border:none;border-top:1px solid var(--border);margin:18px 0;}
  .empty{text-align:center;padding:48px;color:var(--muted);font-size:13px;}
  .ei{font-size:32px;opacity:.35;margin-bottom:10px;}
  .spin{width:16px;height:16px;border:2px solid var(--border);border-top-color:var(--accent);border-radius:50%;animation:sp .7s linear infinite;display:inline-block;}
  @keyframes sp{to{transform:rotate(360deg)}}
  .denied{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:300px;gap:12px;color:var(--muted);}
  .denied .di{font-size:48px;opacity:.4;}
  ::-webkit-scrollbar{width:5px;}::-webkit-scrollbar-track{background:transparent;}::-webkit-scrollbar-thumb{background:var(--border);border-radius:5px;}
  @media (max-width: 768px) {
    .app { grid-template-columns: 1fr; grid-template-areas: "header" "main"; }
    .sidebar { display: none; }
    .header { padding: 0 16px; }
    .main { padding: 16px; }
    .form-grid { grid-template-columns: 1fr; }
    .mrow { grid-template-columns: 1fr; }
    .ugrid { grid-template-columns: 1fr; }
    .wiz-card { width: 95vw; }
    .login-card { width: 90vw; padding: 24px; }
    .field-row { grid-template-columns: 1fr; }
    .field-row.triple { grid-template-columns: 1fr; }
    .md { width: 95vw; }
    .tbl { display: block; overflow-x: auto; }
  }
`;

// ─── shared atoms ─────────────────────────────────────────────────────────────
function Toast({ toasts }) {
  return <div className="tw">{toasts.map(t => <div key={t.id} className={`toast ${t.type}`}><span>{t.type === "success" ? <CheckCircle size={14} color="var(--success)" /> : t.type === "error" ? <XCircle size={14} color="var(--danger)" /> : t.type === "warn" ? <AlertTriangle size={14} color="var(--warn)" /> : <Info size={14} color="var(--accent)" />}</span>{t.msg}</div>)}</div>;
}
function AccessDenied() {
  return <div className="denied"><div className="di"><Lock size={48} /></div><div className="ch" style={{ fontSize: 17, color: "var(--text)" }}>Access Denied</div><div>You don't have permission to view this section.</div></div>;
}
function Av({ name, uid, size = 30 }) {
  return <div style={{ width: size, height: size, borderRadius: "50%", background: avatarBg(uid || name), display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "var(--fd)", fontSize: size * 0.38, fontWeight: 800, color: "#fff", flexShrink: 0 }}>{initials(name)}</div>;
}
function RolePill({ role }) {
  const r = ROLES[role]; if (!r) return null;
  return <span className="rp2" style={{ color: r.color, borderColor: r.color + "40", background: r.color + "12" }}>{r.icon} {r.label}</span>;
}
function RiskRing({ score, riskLevel }) {
  const r = 56, circ = 2 * Math.PI * r, dash = circ * (score / 100);
  const color = riskLevel === "LOW" ? "var(--success)" : riskLevel === "MEDIUM" ? "var(--warn)" : "var(--danger)";
  return (
    <div className="srw">
      <div className="sr">
        <svg width="148" height="148" viewBox="0 0 148 148">
          <circle cx="74" cy="74" r={r} fill="none" stroke="var(--surface2)" strokeWidth="10" />
          <circle cx="74" cy="74" r={r} fill="none" stroke={color} strokeWidth="10" strokeDasharray={`${dash} ${circ}`} strokeLinecap="round" style={{ transition: "stroke-dasharray .8s ease" }} />
        </svg>
        <div className="sn"><span className="sv" style={{ color }}>{score}</span><span className="sl">/ 100</span></div>
      </div>
      <span className={`rb r${riskLevel}`}><span style={{ width: 10, height: 10, borderRadius: 5, background: riskLevel === "LOW" ? "var(--success)" : riskLevel === "MEDIUM" ? "var(--warn)" : "var(--danger)", display: "inline-block" }} /> {riskLevel} RISK</span>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// LOGIN PAGE  — resolves org from platform store; enforces org status
// ═══════════════════════════════════════════════════════════════════════════════
function LoginPage({ isLight, toggleTheme, onLogin, error }) {
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [err, setErr] = useState(error || "");
  const [loading, setLoading] = useState(false);

  useEffect(() => { if (error) setErr(error); }, [error]);

  const doLogin = async () => {
    setErr(""); setLoading(true);
    try {
      await onLogin(email, pass);
    } catch (e) {
      setErr(e.message);
      setLoading(false);
    }
  };

  // demo hint — show first active org users
  const demoOrg = SEED_ORGS.find(o => o.status === "ACTIVE");
  const demoUsers = demoOrg ? SEED_USERS.filter(u => u.orgId === demoOrg.id && u.status !== "SUSPENDED") : [];

  return (
    <div className="login-wrap">
      <div className="login-outer">
        <button className="theme-btn" onClick={toggleTheme}>
          <div className="theme-track"><div className="theme-thumb" /></div>
          {isLight ? "Light" : "Dark"}
        </button>
      </div>
      <div className="login-card">
        <div className="login-logo">
          <img src="/logo.png" alt="Logo" className="login-logo-mark" style={{ background: "none", boxShadow: "none", borderRadius: 0 }} />
          <div>
            <div className="login-logo-name">Nova Assessor</div>
            <div className="login-logo-tag">AI Loan Forensics Platform · v3.0 · Multi-tenant</div>
          </div>
        </div>
        <div className="login-title">Sign in to your instance</div>
        <div className="login-sub">Your email identifies your organisation. Each instance is fully isolated — users, assessments, and audit logs are siloed per organisation.</div>
        {err && <div className="login-err">⚠️ {err}</div>}
        <div className="fg" style={{ marginBottom: 12 }}>
          <label>EMAIL ADDRESS</label>
          <input type="email" placeholder="you@yourorg.com" value={email} onChange={e => setEmail(e.target.value)} onKeyDown={e => e.key === "Enter" && doLogin()} />
        </div>
        <div className="fg" style={{ marginBottom: 20 }}>
          <label>PASSWORD</label>
          <input type="password" placeholder="••••••••" value={pass} onChange={e => setPass(e.target.value)} onKeyDown={e => e.key === "Enter" && doLogin()} />
        </div>
        <button className="btn bp" style={{ width: "100%" }} onClick={doLogin} disabled={loading}>
          {loading ? <><span className="spin" /> Signing in…</> : "Sign In →"}
        </button>
        {demoUsers.length > 0 && (
          <div className="login-hint">
            <div style={{ marginBottom: 6, color: "var(--accent)", fontWeight: 700 }}>Demo — {demoOrg.name} (click to prefill):</div>
            {demoUsers.slice(0, 5).map(u => (
              <div key={u.id} className="hint-row" onClick={() => { setEmail(u.email); setPass(u.password); }}>
                <b style={{ color: "var(--text)" }}>{u.email}</b>
                <span style={{ opacity: .7 }}>/ {u.password}</span>
                <span style={{ color: ROLES[u.role]?.color, marginLeft: "auto" }}>{ROLES[u.role]?.icon} {ROLES[u.role]?.label}</span>
              </div>
            ))}
            <div style={{ marginTop: 6, opacity: .55, fontSize: 10 }}>Other org: try ngozi@sterling-mf.ng / admin789</div>
          </div>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// USER MODAL — org-scoped; email uniqueness enforced platform-wide
// ═══════════════════════════════════════════════════════════════════════════════
function UserModal({ initial, currentUser, orgId, onSave, onClose }) {
  const platform = usePlatform();
  const allUsers = platform.users;
  const isEdit = !!initial?.id;
  const [form, setForm] = useState(initial || { name: "", email: "", password: "", role: "LOAN_OFFICER", dept: "", status: "ACTIVE", orgId });
  const [errs, setErrs] = useState({});
  const canRole = can(currentUser, "users.role");
  const canStatus = can(currentUser, "users.status");

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = "Required";
    if (!form.email.trim()) e.email = "Required";
    if (!isEdit && !form.password.trim()) e.password = "Required";
    // platform-wide unique email check
    if (allUsers.some(u => u.email.toLowerCase() === form.email.toLowerCase() && u.id !== form.id))
      e.email = "Email already in use platform-wide";
    setErrs(e); return Object.keys(e).length === 0;
  };

  const permList = Object.entries(PERMISSIONS).filter(([, v]) => v.roles.includes(form.role)).map(([, v]) => v.label);

  return (
    <div className="mo" onClick={onClose}>
      <div className="md" onClick={e => e.stopPropagation()}>
        <div className="md-title">{isEdit ? "Edit User" : "Create User"}</div>
        <div className="md-sub">{isEdit ? `Editing ${initial.name}` : "Add a team member to this instance. Email must be unique across the entire platform."}</div>
        <div className="form-grid">
          <div className="fg full"><label>FULL NAME *</label><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />{errs.name && <span className="ferr">{errs.name}</span>}</div>
          <div className="fg"><label>EMAIL *</label><input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />{errs.email && <span className="ferr">{errs.email}</span>}</div>
          <div className="fg"><label>{isEdit ? "NEW PASSWORD (blank = keep)" : "PASSWORD *"}</label><input type="password" value={form.password || ""} onChange={e => setForm({ ...form, password: e.target.value })} />{errs.password && <span className="ferr">{errs.password}</span>}</div>
          <div className="fg"><label>DEPARTMENT</label><input value={form.dept || ""} onChange={e => setForm({ ...form, dept: e.target.value })} /></div>
          <div className="fg"><label>ROLE {!canRole && <span className="ferr">(read-only)</span>}</label>
            <select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })} disabled={!canRole}>
              {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v.icon} {v.label}</option>)}
            </select>
          </div>
          <div className="fg"><label>STATUS {!canStatus && <span className="ferr">(read-only)</span>}</label>
            <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })} disabled={!canStatus || (isEdit && initial.id === currentUser.id)}>
              <option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option><option value="PENDING">Pending</option>
            </select>
          </div>
        </div>
        <div style={{ marginTop: 14, padding: "10px 12px", background: "var(--surface2)", borderRadius: "var(--r)", fontSize: 11, color: "var(--muted)" }}>
          <span style={{ color: ROLES[form.role]?.color }}>{ROLES[form.role]?.icon} {ROLES[form.role]?.label}</span>&ensp;can:&ensp;{permList.join(", ") || "(no permissions)"}
        </div>
        <div className="g12 mt20">
          <button className="btn bp" onClick={() => { if (validate()) onSave(form); }}>{isEdit ? "Save Changes" : "Create User"}</button>
          <button className="btn bg" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// USERS PAGE  — reads/writes platform store; siloed to current org
// ═══════════════════════════════════════════════════════════════════════════════
function UsersPage({ currentUser, org }) {
  const platform = usePlatform();
  const [tab, setTab] = useState("list");
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);
  if (!can(currentUser, "users.view")) return <AccessDenied />;

  // only this org's users
  const orgUsers = platform.users.filter(u => u.orgId === org.id);
  const filtered = orgUsers.filter(u => u.name.toLowerCase().includes(search.toLowerCase()) || u.email.toLowerCase().includes(search.toLowerCase()) || u.role.toLowerCase().includes(search.toLowerCase()));

  const toast = (msg, type = "success") => { setToastMsg({ msg, type }); setTimeout(() => setToastMsg(null), 3000); };

  const handleSave = (form) => {
    const isEdit = !!form.id;
    const saved = { ...form, orgId: org.id, password: isEdit ? (form.password || platform.users.find(u => u.id === form.id)?.password) : form.password, ...(isEdit ? {} : { id: genUid(), lastLogin: "Never", createdAt: tsNow() }) };
    platform.upsertUser(saved);
    platform.audit(org.id, currentUser.name, `${isEdit ? "Updated" : "Created"} user: ${form.name}`, `Role:${form.role} Email:${form.email}`);
    toast(`${form.name} ${isEdit ? "updated" : "created"}.`);
    setModal(null);
  };

  const doDelete = (u) => {
    if (u.id === currentUser.id) { toast("Cannot delete your own account.", "error"); return; }
    platform.deleteUser(u.id);
    platform.audit(org.id, currentUser.name, `Deleted user: ${u.name}`, `Email:${u.email}`);
    toast(`${u.name} removed.`);
    setConfirmDel(null);
  };

  const toggleStatus = (u) => {
    if (!can(currentUser, "users.status")) { toast("No permission.", "error"); return; }
    if (u.id === currentUser.id) { toast("Cannot suspend yourself.", "error"); return; }
    const ns = u.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    platform.upsertUser({ ...u, status: ns });
    platform.audit(org.id, currentUser.name, `${ns === "ACTIVE" ? "Activated" : "Suspended"} user: ${u.name}`);
    toast(`${u.name} is now ${ns}.`, ns === "ACTIVE" ? "success" : "warn");
  };

  const ROLE_KEYS = Object.keys(ROLES);
  const PERM_GROUPS = {
    "Assessments": Object.entries(PERMISSIONS).filter(([k]) => k.startsWith("assess.")),
    "Users": Object.entries(PERMISSIONS).filter(([k]) => k.startsWith("users.")),
    "Audit": Object.entries(PERMISSIONS).filter(([k]) => k.startsWith("audit.")),
    "Dashboard": Object.entries(PERMISSIONS).filter(([k]) => k.startsWith("dash.")),
    "Settings": Object.entries(PERMISSIONS).filter(([k]) => k.startsWith("settings.")),
  };

  return (
    <div>
      {toastMsg && <div style={{ position: "fixed", bottom: 24, right: 24, zIndex: 999 }}><div className={`toast ${toastMsg.type}`}><span>{toastMsg.type === "success" ? <CheckCircle size={14} /> : <XCircle size={14} />}</span>{toastMsg.msg}</div></div>}
      {modal && <UserModal initial={modal === "create" ? null : modal} currentUser={currentUser} orgId={org.id} onSave={handleSave} onClose={() => setModal(null)} />}
      {confirmDel && (
        <div className="mo" onClick={() => setConfirmDel(null)}>
          <div className="md" style={{ width: 380 }} onClick={e => e.stopPropagation()}>
            <div className="md-title">⚠️ Delete User</div>
            <div className="md-sub">Permanently remove <b>{confirmDel.name}</b>?</div>
            <div className="g12"><button className="btn bd" onClick={() => doDelete(confirmDel)}>Yes, Delete</button><button className="btn bg" onClick={() => setConfirmDel(null)}>Cancel</button></div>
          </div>
        </div>
      )}
      <div className="fb mb8">
        <div><div className="page-title">User Management</div><div className="page-sub">{org.name} · {orgUsers.length} user{orgUsers.length !== 1 ? "s" : ""} in this instance</div></div>
        {can(currentUser, "users.create") && <button className="btn bp" onClick={() => setModal("create")}>+ Add User</button>}
      </div>
      <div className="tabs">
        <div className={`tab ${tab === "list" ? "active" : ""}`} onClick={() => setTab("list")}>Team ({orgUsers.length})</div>
        <div className={`tab ${tab === "perms" ? "active" : ""}`} onClick={() => setTab("perms")}>Permission Matrix</div>
      </div>
      {tab === "list" && (
        <>
          <div className="fb mb16"><input placeholder="Search name, email, role…" value={search} onChange={e => setSearch(e.target.value)} style={{ maxWidth: 300 }} /><span className="mono">{filtered.length} users</span></div>
          <div className="ugrid">
            {filtered.map(u => (
              <div key={u.id} className="uc">
                <div className="uch">
                  <Av name={u.name} uid={u.id} size={44} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="uname" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{u.name}</div>
                    <div className="uemail" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{u.email}</div>
                  </div>
                  <span className={`stb st${u.status}`}>{u.status === "ACTIVE" ? "●" : "○"} {u.status}</span>
                </div>
                <div className="umeta">
                  <span className="umk">Role</span><span><RolePill role={u.role} /></span>
                  <span className="umk">Dept</span><span style={{ fontSize: 11 }}>{u.dept || "—"}</span>
                  <span className="umk">Last Login</span><span style={{ fontSize: 10, color: "var(--muted)" }}>{u.lastLogin}</span>
                  <span className="umk">Joined</span><span style={{ fontSize: 10, color: "var(--muted)" }}>{u.createdAt}</span>
                </div>
                <div className="ua">
                  {can(currentUser, "users.edit") && <button className="btn bg sm" onClick={() => setModal({ ...u })}>Edit</button>}
                  {can(currentUser, "users.status") && u.id !== currentUser.id && <button className={`btn sm ${u.status === "ACTIVE" ? "bw" : "bs"}`} onClick={() => toggleStatus(u)}>{u.status === "ACTIVE" ? "Suspend" : "Activate"}</button>}
                  {can(currentUser, "users.delete") && u.id !== currentUser.id && <button className="btn bd sm" onClick={() => setConfirmDel(u)}>Delete</button>}
                  {u.id === currentUser.id && <span style={{ fontSize: 10, color: "var(--muted)" }}>← you</span>}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      {tab === "perms" && (
        <div className="card">
          <div className="card-title">🔐 Role Permission Matrix</div>
          <div style={{ overflowX: "auto" }}>
            <table className="ptbl">
              <thead><tr><th style={{ width: 200 }}>Permission</th>{ROLE_KEYS.map(r => <th key={r} style={{ color: ROLES[r].color }}>{ROLES[r].icon}<br />{ROLES[r].label}</th>)}</tr></thead>
              <tbody>
                {Object.entries(PERM_GROUPS).map(([g, perms]) => [
                  <tr key={g} className="pgh"><td colSpan={ROLE_KEYS.length + 1}>▸ {g}</td></tr>,
                  ...perms.map(([pk, pv]) => (
                    <tr key={pk}>
                      <td>{pv.label}</td>
                      {ROLE_KEYS.map(r => <td key={r}>{pv.roles.includes(r) ? <span style={{ color: "var(--success)" }}>✓</span> : <span style={{ color: "var(--border)" }}>–</span>}</td>)}
                    </tr>
                  ))
                ])}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// OVERRIDE MODAL
// ═══════════════════════════════════════════════════════════════════════════════
function OverrideModal({ result, onSave, onClose }) {
  const [ns, setNs] = useState(result.score), [reason, setReason] = useState("");
  return (
    <div className="mo" onClick={onClose}>
      <div className="md" onClick={e => e.stopPropagation()}>
        <div className="md-title">⚠️ Override Risk Score</div>
        <div className="md-sub">AI Score: <b>{result.score}</b> · Logged in the org's audit trail.</div>
        <div className="fg" style={{ marginBottom: 14 }}><label>NEW SCORE (1–100)</label><input type="number" min={1} max={100} value={ns} onChange={e => setNs(+e.target.value)} /></div>
        <div className="fg" style={{ marginBottom: 20 }}><label>REASON *</label><textarea value={reason} onChange={e => setReason(e.target.value)} placeholder="Justification for overriding…" /></div>
        <div className="g12"><button className="btn bp" disabled={!reason.trim()} onClick={() => onSave(ns, reason)}>Save Override</button><button className="btn bg" onClick={onClose}>Cancel</button></div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// FORENSIC ASSESSMENT DOMAINS
// ═══════════════════════════════════════════════════════════════════════════════
const ASSESSMENT_DOMAINS = [
  { id: "ALL", label: "All Domains (Full Forensic Review)", icon: <Search size={16} />, desc: "Run the complete 6-domain Senior Forensic Auditor framework" },
  { id: "ID", label: "Identity & Background Consistency", icon: <IdCard size={16} />, desc: "Name variations, addresses, phone numbers, NIN/BVN patterns, synthetic identity" },
  { id: "FIN", label: "Financial Capability Verification", icon: <DollarSign size={16} />, desc: "Income cross-reference, bank statement deposits, income layering, circular transfers" },
  { id: "EMP", label: "Employment & Payslip Analysis", icon: <Building2 size={16} />, desc: "Employer legitimacy, payslip anomalies, font/format irregularities, suspicious dates" },
  { id: "CREDIT", label: "Credit & Liability Audit", icon: <BarChart2 size={16} />, desc: "Undisclosed liabilities, credit velocity, credit washing, debt concealment patterns" },
  { id: "COLL", label: "Collateral & Property Review", icon: <Home size={16} />, desc: "Appraised value vs. market data, property history, ownership tenure discrepancies" },
  { id: "BEHAV", label: "Behavioural & Pattern Indicators", icon: <Brain size={16} />, desc: "Straw buyer signals, rapid-fire applications, geographic inconsistencies, news checks" },
];

// ── Domain-specific finding banks ──────────────────────────────────────────────
const DOMAIN_FINDINGS = {
  ID: [
    { sev: "HIGH", domain: "ID", cat: "Synthetic Identity", finding: "Applicant's NIN/BVN combination does not correspond to any verifiable national record. Pattern consistent with fabricated synthetic identity.", evidence: "BVN query returned no match; NIN digit sequence fails mod-10 validation check." },
    { sev: "HIGH", domain: "ID", cat: "Address Discrepancy", finding: "Residential address on form (Lagos Island) conflicts with geolocation of IP used during digital submission (Abuja) and utility bill address (Ikeja).", evidence: "Three distinct addresses across application touchpoints; none independently corroborated." },
    { sev: "MEDIUM", domain: "ID", cat: "Name Variation", finding: "Middle name appears as 'Chibueze' on NIN slip, 'C.' on tax document, and is entirely absent from employer letter — inconsistent with standard KYC documentation practice.", evidence: "Cross-reference of 4 submitted identity documents reveals 3 distinct name presentations." },
    { sev: "MEDIUM", domain: "ID", cat: "Phone Number Risk", finding: "Mobile number provided is registered to a different individual per NIMC telco linkage records. Second contact number is a ported VoIP line.", evidence: "NIMC reverse lookup and NCC portability registry check." },
    { sev: "LOW", domain: "ID", cat: "Signature Inconsistency", finding: "Signature on application form exhibits different baseline angle and pen pressure profile compared to passport and board resolution signatures.", evidence: "Visual forensic comparison of 3 signed documents; baseline deviation >15°." },
  ],
  FIN: [
    { sev: "HIGH", domain: "FIN", cat: "Income Layering", finding: "Bank statements show 4 large round-figure deposits (₦5M, ₦5M, ₦3M, ₦7M) in the 60 days preceding the application, followed by near-equivalent withdrawals within 72 hours — classic income layering pattern.", evidence: "Statement months Jan–Mar 2026; deposits totalling ₦20M, ₦18.4M withdrawn within 3 days each." },
    { sev: "HIGH", domain: "FIN", cat: "Circular Transfer Pattern", finding: "Funds traced through three related accounts (identified via same BVN cluster) returning to originating account within 7–14 days, artificially inflating average balance.", evidence: "Transaction trail: Acct A → Acct B → Acct C → Acct A over 14-day cycles for 3 consecutive months." },
    { sev: "MEDIUM", domain: "FIN", cat: "Income–Deposit Variance", finding: "Stated monthly net income of ₦1.85M does not reconcile with average monthly inflows of ₦4.2M in the most recent 6 months. Unexplained surplus of ₦2.35M/month with no supporting source documentation.", evidence: "Salary credit of ₦1.85M per month; total credits average ₦4.2M — delta unaccounted for." },
    { sev: "MEDIUM", domain: "FIN", cat: "Statement Date Anomaly", finding: "Bank statement submitted covers Jan–Apr 2026 but bears a printing timestamp of 15 Mar 2026, suggesting the document was pre-printed and later altered to extend the date range.", evidence: "PDF metadata; print date 15-Mar-2026 vs. statement end date 30-Apr-2026." },
    { sev: "LOW", domain: "FIN", cat: "DSCR Below Threshold", finding: "Debt Service Coverage Ratio computed at 1.08x based on verified income — below the institution's minimum threshold of 1.25x for this facility type and tenor.", evidence: "Verified net income ÷ (proposed monthly obligation + existing obligations) = 1.08." },
  ],
  EMP: [
    { sev: "HIGH", domain: "EMP", cat: "Employer Legitimacy", finding: "CAC search returns no active registration for 'Apex Technologies Global Ltd' at the stated RC number. Company address is a residential building with no commercial activity history.", evidence: "CAC database RC-1234567 — no record; Google Street View confirms residential property at stated office address." },
    { sev: "HIGH", domain: "EMP", cat: "Payslip Fabrication Indicator", finding: "Three months of payslips from the same stated employer display identical font kerning, pixel-level identical header logo, and identical PAYE deduction figures — despite stated salary increases across the period.", evidence: "Metadata comparison reveals all three PDFs created on the same device within 4 minutes of each other." },
    { sev: "MEDIUM", domain: "EMP", cat: "Employment Verification Gap", finding: "HR contact number on employment letter routes to an unregistered mobile line. Email domain 'apextech-global.ng' was registered 22 days before the application date.", evidence: "WHOIS: domain registration 12 Apr 2026; application submission date 04 May 2026." },
    { sev: "MEDIUM", domain: "EMP", cat: "News / Media Alert", finding: "Employer's sector (Oil & Gas trading) has been subject to CBN enforcement action in Q1 2026 regarding FX violations. Three firms with similar names are under EFCC investigation.", evidence: "CBN circular 2026/FX/003; EFCC press release 18 Feb 2026 — corroborating risk context." },
    { sev: "LOW", domain: "EMP", cat: "Payslip Calculation Error", finding: "PAYE tax deduction on March 2026 payslip is ₦12,400 less than the amount correctly derivable from the stated gross using 2026 PITA rates — suggests manual override or external template.", evidence: "PITA 2026 tax table applied to stated gross ₦1,950,000 yields ₦78,200 tax; payslip shows ₦65,800." },
  ],
  CREDIT: [
    { sev: "HIGH", domain: "CREDIT", cat: "Undisclosed Liabilities", finding: "CRC credit bureau report reveals 2 active personal loans (₦4.5M and ₦2.1M) and a mortgage obligation not declared on the application form's liabilities section.", evidence: "CRC report dated 03 Jun 2026; 3 undisclosed facilities totalling ₦6.6M + mortgage installment." },
    { sev: "HIGH", domain: "CREDIT", cat: "Credit Velocity Alert", finding: "6 new credit enquiries and 4 new account openings recorded in the 90 days preceding this application — pattern consistent with pre-default credit harvesting or 'bust-out' fraud.", evidence: "CRC enquiry log: 6 pulls between 01 Mar–31 May 2026 from 5 different institutions." },
    { sev: "MEDIUM", domain: "CREDIT", cat: "Credit Washing Pattern", finding: "One previously delinquent account (₦1.8M overdue) shows a single large settlement payment exactly 31 days before this application, followed immediately by account closure — consistent with credit profile cleaning.", evidence: "CRC history: Account marked NPL Jan 2026; ₦1.8M settlement 02 May 2026; closed 04 May 2026." },
    { sev: "MEDIUM", domain: "CREDIT", cat: "Debt Concealment", finding: "Monthly obligations from disclosed liabilities total ₦380,000 but CRC-verified total monthly commitments are ₦710,000 — a concealed ₦330,000/month shortfall in the applicant's financial declaration.", evidence: "Difference between self-declared obligations and bureau-verified installment schedule." },
    { sev: "LOW", domain: "CREDIT", cat: "Recent Account Openings", finding: "Two new savings accounts opened at separate commercial banks within 45 days of this application, with minimal transaction history — may indicate account preparation for loan proceeds dispersal.", evidence: "CRC new account flags; accounts at GTB and Access opened Apr 2026." },
  ],
  COLL: [
    { sev: "HIGH", domain: "COLL", cat: "Valuation Inflation", finding: "Submitted property valuation of ₦180M is 47% above the median comparable sale price (₦122M) for similar properties in the stated LGA within the last 12 months. Valuer is not on the institution's approved panel.", evidence: "Land registry comparables (3 sales): ₦115M, ₦125M, ₦126M. Valuer firm not on CBN approved list." },
    { sev: "HIGH", domain: "COLL", cat: "Ownership Tenure Conflict", finding: "Applicant states ownership tenure of 8 years but land registry shows title deed transfer was executed 11 months ago — title history does not support stated long-term ownership.", evidence: "Abuja GIS land registry: Deed of assignment dated 22 Jul 2025; previous owner unrelated to applicant." },
    { sev: "MEDIUM", domain: "COLL", cat: "Encumbrance Non-Disclosure", finding: "A registered mortgage charge on the same property in favour of a microfinance bank (₦12M) was not disclosed in the application. Property cannot serve as unencumbered collateral.", evidence: "Land registry search reveals existing charge — MFB Charge No. ABJ/2024/0087." },
    { sev: "MEDIUM", domain: "COLL", cat: "Security Situation Alert", finding: "Residential address falls within a locality flagged by NIS and DSS in Q1 2026 for elevated kidnapping and civil unrest incidents, increasing asset recovery and enforcement risk.", evidence: "DSS situation report Q1-2026; NIS locality risk rating: ELEVATED (Tier 2)." },
    { sev: "LOW", domain: "COLL", cat: "Insurance Gap", finding: "Property insurance certificate provided expires 7 months before the end of the proposed loan tenor. No continuity clause or automatic renewal provision is evidenced.", evidence: "Policy expiry: 31 Dec 2026; proposed loan end: 31 Jul 2027 — 7-month gap." },
  ],
  BEHAV: [
    { sev: "HIGH", domain: "BEHAV", cat: "Straw Buyer Indicator", finding: "Applicant's stated purpose (personal real estate) conflicts with the property being listed under a third-party corporate entity in records — suggesting applicant may be a front for a beneficial owner.", evidence: "Property search: listed under 'Zenith Properties Ltd'; applicant has no known directorship at this entity." },
    { sev: "HIGH", domain: "BEHAV", cat: "Rapid Application Pattern", finding: "Investigation reveals the applicant submitted near-identical loan applications at two other commercial banks within the preceding 45 days — one was declined and the other withdrawn before decisioning.", evidence: "CRC enquiry trail and shared common data fields with applications at two other institutions." },
    { sev: "MEDIUM", domain: "BEHAV", cat: "Geographic Inconsistency", finding: "Applicant's stated place of work (Victoria Island) and residence (Kano) are approximately 1,100km apart with no secondary accommodation or travel allowance evident in expense claims.", evidence: "Google Maps distance verification; payslip shows no travel or housing allowance." },
    { sev: "MEDIUM", domain: "BEHAV", cat: "Employer News Alert", finding: "A current affairs search reveals the applicant's stated employer is facing a 6-month regulatory shutdown by NAFDAC effective May 2026, casting doubt on continued employment and income.", evidence: "NAFDAC enforcement notice NPL/ENF/2026/041; This Day newspaper 14 May 2026." },
    { sev: "LOW", domain: "BEHAV", cat: "IP / Device Geolocation", finding: "Digital application submitted from an IP address geolocating to Lekki Phase 1, but stated home address is Surulere — minor inconsistency though explainable by mobile/office use.", evidence: "Application submission log; IP: 102.89.xx.xx → Lekki Phase 1 ISP block." },
  ],
};

// ── Follow-up questions per domain ──────────────────────────────────────────────
const DOMAIN_FOLLOWUPS = {
  ID: [
    "Can you account for the three different addresses appearing across your submitted documents?",
    "Please provide the original NIN slip issued by NIMC for in-person biometric verification.",
    "Who is the registered owner of the mobile phone number provided — can you confirm via NIMC telco linkage?",
    "Why does your middle name appear differently across your identity documents?",
  ],
  FIN: [
    "Please explain the four large round-figure deposits in your bank statements and provide the source-of-funds documentation for each.",
    "Can you provide a reconciliation schedule showing how your stated net income of ₦1.85M relates to the average monthly inflows of ₦4.2M?",
    "Who owns the accounts that transferred funds into your account, and what is your relationship to those account holders?",
    "Why does the print date on your bank statement predate the period it purports to cover?",
  ],
  EMP: [
    "Please provide a certified copy of your employer's CAC certificate of incorporation and tax clearance certificate.",
    "Can your HR department produce a signed employment confirmation on official letterhead, delivered directly to this institution?",
    "Explain why three payslips show identical PAYE deductions despite reporting different gross salaries.",
    "Are you aware of any regulatory actions or investigations involving your employer in the past 12 months?",
  ],
  CREDIT: [
    "Why were the two personal loans and mortgage obligation not declared in the liabilities section of this application?",
    "Please explain the six credit enquiries made against your profile in the past 90 days.",
    "Can you explain the timing of the ₦1.8M settlement payment made exactly 31 days before this application?",
    "What is the current status and monthly obligation for each of your undisclosed credit facilities?",
  ],
  COLL: [
    "Your stated 8-year ownership tenure does not align with the land registry showing a title transfer 11 months ago — please explain.",
    "There is an existing registered mortgage charge on the property. Were you aware of this, and can you provide discharge documentation?",
    "Why was the property valuation conducted by a firm not on the institution's approved valuer panel?",
    "Please provide evidence of the continuous insurance coverage for this property up to and including the proposed loan end date.",
  ],
  BEHAV: [
    "Were you aware that near-identical applications were submitted at two other financial institutions in the past 45 days?",
    "Please clarify your living arrangements given that your stated workplace and residence are over 1,100km apart.",
    "What is your relationship to Zenith Properties Ltd, the entity under which the proposed collateral property is listed?",
    "Are you the sole and ultimate beneficiary of this loan facility, or are you applying on behalf of another individual or entity?",
  ],
};

// ── Next steps per severity ───────────────────────────────────────────────────
const NEXT_STEPS = {
  HIGH: [
    { step: "Escalate to Financial Crimes Unit", detail: "All HIGH-severity findings must be referred immediately to the Financial Crimes / Compliance team for independent review before any credit decision is issued." },
    { step: "Regulatory Notification Assessment", detail: "Evaluate whether findings meet STR (Suspicious Transaction Report) filing thresholds under CAMA 2020 and CBN AML/CFT Regulations 2022." },
    { step: "Applicant Interview (Recorded)", detail: "Conduct a formal, recorded interview challenging the applicant on each HIGH-severity finding. Responses must be witnessed by at least two officers." },
    { step: "Document Forensic Verification", detail: "Submit identity documents, payslips, and bank statements to an accredited forensic document examiner for authentication." },
  ],
  MEDIUM: [
    { step: "Senior Credit Officer Review", detail: "All MEDIUM findings require documented review and sign-off by a Senior Credit Officer before progressing to credit committee." },
    { step: "Third-Party Verification", detail: "Independently verify employer, address, and references through direct contact — not through channels or contacts provided by the applicant." },
    { step: "Enhanced Due Diligence (EDD)", detail: "Trigger EDD process: request 24 months of bank statements, 3 years of tax returns, and a signed source-of-funds declaration." },
  ],
  LOW: [
    { step: "Document Gap Resolution", detail: "Request missing or expired documents and re-evaluate once complete. Set a 5-working-day deadline for provision." },
    { step: "Loan Officer Follow-Up", detail: "Loan officer to obtain written clarification from applicant for all LOW-severity items and attach to the credit file." },
  ],
};

// ═══════════════════════════════════════════════════════════════════════════════
// FORENSIC AI ENGINE  —  domain-aware, Senior Forensic Auditor framework
// ═══════════════════════════════════════════════════════════════════════════════
async function runAssessment(meta, onStep) {
  const STEPS = [
    { key: "ingestion", label: "Document Ingestion & OCR", ms: 600 },
    { key: "identity", label: "Identity & Background Check", ms: 900 },
    { key: "financial", label: "Financial Capability Analysis", ms: 1200 },
    { key: "employment", label: "Employment Verification", ms: 900 },
    { key: "credit", label: "Credit & Liability Audit", ms: 800 },
    { key: "collateral", label: "Collateral & Property Review", ms: 700 },
    { key: "behavioural", label: "Behavioural Pattern Analysis", ms: 600 },
    { key: "reporting", label: "Report Compilation", ms: 500 },
  ];

  for (const s of STEPS) {
    await new Promise(r => setTimeout(r, s.ms));
    onStep(s.key, s.label);
  }

  const amount = parseFloat(meta.amount) || 5e6;
  const tenor = parseFloat(meta.tenor) || 36;
  const domains = meta.domains || ["ALL"];
  const runAll = domains.includes("ALL");

  // Determine which domain finding pools to pull from
  const activeDomains = runAll ? ["ID", "FIN", "EMP", "CREDIT", "COLL", "BEHAV"] : domains;

  // Pull 2–4 findings per active domain, weighted by amount/tenor risk
  const redFlags = [];
  for (const d of activeDomains) {
    const pool = DOMAIN_FINDINGS[d] || [];
    // always include HIGH severity if amount > ₦10M or tenor > 24mo
    const filtered = pool.filter(f => {
      if (f.sev === "HIGH" && (amount > 10e6 || tenor > 24)) return Math.random() > 0.25;
      if (f.sev === "MEDIUM") return Math.random() > 0.35;
      return Math.random() > 0.45;
    });
    redFlags.push(...filtered.slice(0, runAll ? 2 : 4));
  }

  // Collateral date inconsistency (cross-domain — always included in full review)
  const collateralInconsistencies = runAll || domains.includes("COLL") || domains.includes("FIN") ? [
    { type: "Date Alignment", detail: "Bank statement print date (15 Mar 2026) precedes the period it covers (to 30 Apr 2026) — document cannot have been legitimately generated before that date.", severity: "HIGH" },
    { type: "Employment vs Bank", detail: "Employment letter is dated 02 May 2026 but bank statements show the salary credit referenced as evidence predates this employment letter by 8 months.", severity: "MEDIUM" },
    { type: "Valuation vs Title", detail: "Valuation report dated 01 Apr 2026 describes improvements (kitchen extension) not reflected in the building plan approved in land registry records.", severity: "MEDIUM" },
  ] : [];

  // Follow-up questions for active domains
  const followUps = [];
  for (const d of activeDomains) {
    const qs = DOMAIN_FOLLOWUPS[d] || [];
    followUps.push(...qs.slice(0, runAll ? 2 : 4));
  }

  // Score: base + domain-weighted risk
  const highCount = redFlags.filter(f => f.sev === "HIGH").length;
  const medCount = redFlags.filter(f => f.sev === "MEDIUM").length;
  const baseScore = Math.min(98, Math.max(10,
    25 + (highCount * 14) + (medCount * 7) +
    (amount > 20e6 ? 8 : 0) + (tenor > 48 ? 5 : 0) +
    Math.floor(Math.random() * 10)
  ));

  const riskLevel = baseScore <= 35 ? "LOW" : baseScore <= 65 ? "MEDIUM" : "HIGH";
  const domainsRun = activeDomains.map(d => ASSESSMENT_DOMAINS.find(x => x.id === d)?.label || d);

  // Build legacy concerns array (for backwards compat with result tabs)
  const concerns = redFlags.map(f => ({ sev: f.sev, cat: `[${f.domain}] ${f.cat}`, text: f.finding }));

  // Next steps based on highest severity found
  const nextSteps = highCount > 0 ? [...NEXT_STEPS.HIGH, ...NEXT_STEPS.MEDIUM, ...NEXT_STEPS.LOW]
    : medCount > 0 ? [...NEXT_STEPS.MEDIUM, ...NEXT_STEPS.LOW]
      : NEXT_STEPS.LOW;

  const recommendations = [
    ...nextSteps.slice(0, 4).map(n => ({ priority: "NEXT STEP", text: `${n.step}: ${n.detail}` })),
    ...followUps.slice(0, 3).map(q => ({ priority: "FOLLOW-UP QUESTION", text: q })),
  ];

  const summary = `Forensic assessment of ${meta.appName || "applicant"} for ${meta.currency || "NGN"} ${Number(meta.amount || 0).toLocaleString()} (${tenor}mo ${meta.loanType || "facility"}). Domains examined: ${domainsRun.join(", ")}. ${highCount} HIGH-severity red flag${highCount !== 1 ? "s" : ""}, ${medCount} MEDIUM, ${redFlags.filter(f => f.sev === "LOW").length} LOW. ${riskLevel === "HIGH" ? "⚠️ Application presents significant forensic risk — refer to Financial Crimes Unit before any credit decision." : riskLevel === "MEDIUM" ? "🔶 Elevated risk — enhanced due diligence and senior credit officer review required before progressing." : "🟢 Residual risk within acceptable parameters — standard credit committee process applies."}`;

  return {
    asmtId: genAsmtId(),
    score: baseScore, riskLevel,
    concerns,        // legacy: shown in Concerns tab
    redFlags,        // full forensic table: domain + finding + evidence
    collateralInconsistencies,
    followUps,
    nextSteps: nextSteps.slice(0, 6),
    recommendations,
    domainsRun,
    summary,
    processedAt: tsNow(),
    promptVersion: "ForensicPrompt_V1_2026",
    model: "Senior Forensic Auditor Framework · gpt-4o (simulated)",
    methodology: "ACFE Fraud Examiners Methodology · CBN AML/CFT Regulations 2022 · FATF Red Flag Indicators",
    pagesAnalyzed: Math.floor(6 + Math.random() * 20),
    wordsExtracted: Math.floor(2200 + Math.random() * 5000),
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// NEW ASSESSMENT WIZARD MODAL
// 3-step popup: Step 1 = Loan Metadata · Step 2 = Document Upload · Step 3 = Domain + Run
// ═══════════════════════════════════════════════════════════════════════════════
function NewAssessmentModal({ currentUser, org, onComplete, addToast, onClose }) {
  const platform = usePlatform();
  const [step, setStep] = useState(1);
  const [file, setFile] = useState(null), [drag, setDrag] = useState(false);
  const [meta, setMeta] = useState({
    appName: "", amount: "", tenor: "", currency: "NGN", loanType: "Term Loan",
    notes: "", domains: ["ALL"],
    applicantAddress: "", employerName: "", employerAddress: "",
    nationalId: "", monthlyIncome: "", collateralDesc: "",
  });
  const [running, setRunning] = useState(false);
  const [pipeState, setPipeState] = useState({});
  const [prog, setProg] = useState(0);
  const [stepLabel, setStepLabel] = useState("");
  const fileRef = useRef();
  const bodyRef = useRef();

  const tier = LICENCE_TIERS[org.tier] || LICENCE_TIERS.STARTER;
  const used = org.assessmentCount || 0;
  const atQuota = tier.limit < 99999 && used >= tier.limit;

  const PIPE_STEPS = [
    { key: "ingestion", name: "Ingestion" },
    { key: "identity", name: "Identity" },
    { key: "financial", name: "Financial" },
    { key: "employment", name: "Employment" },
    { key: "credit", name: "Credit" },
    { key: "collateral", name: "Collateral" },
    { key: "behavioural", name: "Behaviour" },
    { key: "reporting", name: "Report" },
  ];

  // Scroll body to top when step changes
  useEffect(() => { bodyRef.current?.scrollTo({ top: 0, behavior: "smooth" }); }, [step]);

  const setM = (k, v) => setMeta(m => ({ ...m, [k]: v }));

  const handleFile = f => {
    if (!f || !f.name.match(/\.(pdf|doc|docx)$/i)) { addToast("PDF or Word only.", "error"); return; }
    setFile(f);
  };

  const toggleDomain = (id) => {
    setMeta(m => {
      if (id === "ALL") return { ...m, domains: ["ALL"] };
      const cur = m.domains.filter(d => d !== "ALL");
      const next = cur.includes(id) ? cur.filter(d => d !== id) : [...cur, id];
      return { ...m, domains: next.length === 0 ? ["ALL"] : next };
    });
  };

  // Step 1 validation
  const step1Valid = meta.appName.trim() && meta.amount && parseFloat(meta.amount) > 0 && meta.tenor && parseInt(meta.tenor) > 0;
  // Step 2 validation
  const step2Valid = !!file;

  const startRun = async () => {
    if (atQuota) { addToast("Monthly quota reached. Contact your administrator.", "error"); return; }
    setRunning(true); setPipeState({}); setProg(0); setStepLabel("Starting…");
    let done = 0;
    const r = await runAssessment(meta, (key, label) => {
      done++;
      setPipeState(p => ({ ...p, [key]: true }));
      setStepLabel(label);
      setProg(Math.round(done / PIPE_STEPS.length * 100));
    });
    setRunning(false);
    const full = { ...r, id: r.asmtId, orgId: org.id, meta, fileName: file.name, createdBy: currentUser.name, createdById: currentUser.id };
    platform.addAssessment(full);
    platform.audit(org.id, currentUser.name, `Forensic assessment completed: ${r.asmtId}`, `Score:${r.score} Risk:${r.riskLevel} Domains:${r.domainsRun?.join(",")} Applicant:${meta.appName}`);
    addToast(`Assessment ${r.asmtId} complete — ${r.redFlags?.length || 0} red flags identified.`, "success");
    onComplete(full);
    onClose();
  };

  const psStatus = k => {
    const i = PIPE_STEPS.findIndex(s => s.key === k);
    const dc = Object.keys(pipeState).length;
    if (pipeState[k]) return "done";
    if (running && dc === i) return "active";
    return "idle";
  };

  const domainsLabel = meta.domains.includes("ALL")
    ? "All Domains — Full Forensic Review"
    : meta.domains.map(d => ASSESSMENT_DOMAINS.find(x => x.id === d)?.icon + " " + ASSESSMENT_DOMAINS.find(x => x.id === d)?.label.split("(")[0].trim()).join(", ");

  const STEPS_META = [
    { n: 1, label: "Loan details" },
    { n: 2, label: "Document" },
    { n: 3, label: "Domains & run" },
  ];

  const stepStatus = (n) => n < step ? "done" : n === step ? "active" : "idle";

  return (
    <div className="wiz-overlay" onClick={e => { if (!running && e.target === e.currentTarget) onClose(); }}>
      <div className="wiz-card">

        {/* ── HEADER ── */}
        <div className="wiz-header">
          <div className="fb">
            <div>
              <div className="wiz-title">🔬 New Forensic Assessment</div>
              <div className="wiz-sub">Senior Forensic Auditor framework · {org.name} · {tier.label} tier{tier.limit < 99999 ? ` · ${used}/${tier.limit} assessments` : ""}</div>
            </div>
            {!running && <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 20, color: "var(--muted)", lineHeight: 1, padding: "4px 6px", borderRadius: 6 }}>✕</button>}
          </div>
          {/* STEP INDICATORS */}
          {!running && (
            <div className="wiz-steps">
              {STEPS_META.map((s, i) => (
                <div key={s.n} className={`wiz-step ${stepStatus(s.n)}`}>
                  <div className="wiz-step-num">
                    {stepStatus(s.n) === "done" ? "✓" : s.n}
                  </div>
                  <div className="wiz-step-label">{s.label}</div>
                  {i < STEPS_META.length - 1 && <div className="wiz-step-line" />}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── RUNNING STATE (replaces body content) ── */}
        {running ? (
          <div className="wiz-running" ref={bodyRef}>
            <div className="wiz-run-icon">🔍</div>
            <div className="wiz-run-title">Forensic Analysis in Progress</div>
            <div className="wiz-run-sub">{stepLabel}</div>
            <div style={{ width: "100%" }}>
              <div className="pw" style={{ height: 8, marginBottom: 8 }}>
                <div className="pb" style={{ width: `${prog}%` }} />
              </div>
              <div className="mono" style={{ textAlign: "center", marginBottom: 16 }}>{prog}% complete</div>
            </div>
            <div className="wiz-pipe">
              {PIPE_STEPS.map(s => (
                <div key={s.key} className={`wiz-pipe-step ${psStatus(s.key)}`}>
                  {psStatus(s.key) === "done" ? "✓" : psStatus(s.key) === "active" ? "⏳" : "·"}<br />{s.name}
                </div>
              ))}
            </div>
            <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 8, textAlign: "center", lineHeight: 1.6 }}>
              Analysing {meta.appName} · {meta.currency} {Number(meta.amount || 0).toLocaleString()}<br />
              Do not close this window
            </div>
          </div>
        ) : (
          <div className="wiz-body" ref={bodyRef}>

            {/* ─── STEP 1 — LOAN METADATA ─────────────────────────────────────────── */}
            {step === 1 && (
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text)", marginBottom: 14 }}>Core loan details</div>
                {/* Row 1 — Applicant full width */}
                <div className="field-row single">
                  <div className="fg">
                    <label>Applicant / Company Name *</label>
                    <input placeholder="e.g. Greenfield Agro Ltd" value={meta.appName} onChange={e => setM("appName", e.target.value)} autoFocus />
                  </div>
                </div>
                {/* Row 2 — Currency · Amount · Tenor */}
                <div className="field-row triple">
                  <div className="fg">
                    <label>Currency</label>
                    <select value={meta.currency} onChange={e => setM("currency", e.target.value)}>
                      <option>NGN</option><option>USD</option><option>GBP</option><option>EUR</option>
                    </select>
                  </div>
                  <div className="fg">
                    <label>Loan Amount *</label>
                    <input type="number" placeholder="e.g. 15000000" value={meta.amount} onChange={e => setM("amount", e.target.value)} />
                  </div>
                  <div className="fg">
                    <label>Tenor (months) *</label>
                    <input type="number" placeholder="e.g. 36" value={meta.tenor} onChange={e => setM("tenor", e.target.value)} />
                  </div>
                </div>
                {/* Row 3 — Loan type · Stated monthly income */}
                <div className="field-row">
                  <div className="fg">
                    <label>Loan Type</label>
                    <select value={meta.loanType} onChange={e => setM("loanType", e.target.value)}>
                      <option>Term Loan</option><option>Revolving Credit</option><option>Overdraft</option><option>Mortgage</option><option>SME Facility</option>
                    </select>
                  </div>
                  <div className="fg">
                    <label>Stated Monthly Income</label>
                    <input type="number" placeholder="e.g. 1850000" value={meta.monthlyIncome} onChange={e => setM("monthlyIncome", e.target.value)} />
                  </div>
                </div>

                <div style={{ borderTop: "1px solid var(--border)", margin: "16px 0 14px", paddingTop: 14, fontSize: 13, fontWeight: 600, color: "var(--text)" }}>Subject & employer details</div>
                {/* Row 4 — Applicant address full width */}
                <div className="field-row single">
                  <div className="fg">
                    <label>Applicant Home Address</label>
                    <input placeholder="Full residential address" value={meta.applicantAddress} onChange={e => setM("applicantAddress", e.target.value)} />
                  </div>
                </div>
                {/* Row 5 — Employer name · National ID */}
                <div className="field-row">
                  <div className="fg">
                    <label>Employer / Company Name</label>
                    <input placeholder="As on employment letter" value={meta.employerName} onChange={e => setM("employerName", e.target.value)} />
                  </div>
                  <div className="fg">
                    <label>National ID / BVN</label>
                    <input placeholder="NIN or BVN" value={meta.nationalId} onChange={e => setM("nationalId", e.target.value)} />
                  </div>
                </div>
                {/* Row 6 — Employer address · Collateral */}
                <div className="field-row">
                  <div className="fg">
                    <label>Employer Address</label>
                    <input placeholder="Registered business address" value={meta.employerAddress} onChange={e => setM("employerAddress", e.target.value)} />
                  </div>
                  <div className="fg">
                    <label>Collateral Description</label>
                    <input placeholder="e.g. 4-bed duplex, GRA Ikeja, C of O" value={meta.collateralDesc} onChange={e => setM("collateralDesc", e.target.value)} />
                  </div>
                </div>
                {/* Notes */}
                <div className="field-row single">
                  <div className="fg">
                    <label>Additional Context for AI</label>
                    <textarea placeholder="Specific concerns, related parties, sector risks, red flags you've already spotted…" value={meta.notes} onChange={e => setM("notes", e.target.value)} style={{ minHeight: 64 }} />
                  </div>
                </div>
              </div>
            )}

            {/* ─── STEP 2 — DOCUMENT UPLOAD ────────────────────────────────────────── */}
            {step === 2 && (
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text)", marginBottom: 14 }}>Upload the loan application document</div>
                <div
                  className={`wiz-upload${drag ? " drag" : ""}`}
                  onDragOver={e => { e.preventDefault(); setDrag(true) }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={e => { e.preventDefault(); setDrag(false); handleFile(e.dataTransfer.files[0]) }}
                  onClick={() => fileRef.current.click()}
                >
                  <input ref={fileRef} type="file" accept=".pdf,.doc,.docx" onChange={e => handleFile(e.target.files[0])} />
                  {file ? (
                    <>
                      <div style={{ fontSize: 38, marginBottom: 12 }}>📄</div>
                      <div style={{ fontFamily: "var(--fd)", fontSize: 15, fontWeight: 700, marginBottom: 4, color: "var(--text)" }}>{file.name}</div>
                      <div style={{ fontSize: 12, color: "var(--muted)" }}>{(file.size / 1024).toFixed(1)} KB · click or drop to replace</div>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 12, background: "color-mix(in srgb,var(--success) 12%,transparent)", color: "var(--success)", border: "1px solid color-mix(in srgb,var(--success) 28%,transparent)", borderRadius: 999, padding: "4px 12px", fontSize: 11, fontWeight: 600 }}>
                        ✓ Ready for analysis
                      </div>
                    </>
                  ) : (
                    <>
                      <div style={{ fontSize: 44, marginBottom: 14 }}>📁</div>
                      <div style={{ fontFamily: "var(--fd)", fontSize: 16, fontWeight: 700, marginBottom: 6 }}>Drop your loan document here</div>
                      <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 16 }}>or click to browse · PDF or Word · max 25 MB</div>
                      <button className="btn bp sm" onClick={e => { e.stopPropagation(); fileRef.current.click(); }}>Browse files</button>
                    </>
                  )}
                </div>
                {/* Summary of what's been filled in */}
                <div style={{ marginTop: 18, background: "var(--surface2)", borderRadius: 12, padding: "14px 16px", fontSize: 12, color: "var(--muted)", lineHeight: 1.9 }}>
                  <div style={{ fontWeight: 600, color: "var(--text)", marginBottom: 6, fontSize: 13 }}>Assessment summary</div>
                  <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "2px 16px" }}>
                    <span>Applicant</span><span style={{ color: "var(--text)", fontWeight: 500 }}>{meta.appName}</span>
                    <span>Amount</span><span style={{ color: "var(--text)", fontWeight: 500 }}>{meta.currency} {Number(meta.amount || 0).toLocaleString()}</span>
                    <span>Tenor</span><span style={{ color: "var(--text)", fontWeight: 500 }}>{meta.tenor} months · {meta.loanType}</span>
                    {meta.employerName && <><span>Employer</span><span style={{ color: "var(--text)", fontWeight: 500 }}>{meta.employerName}</span></>}
                    <span>Analyst</span><span style={{ color: "var(--accent)", fontWeight: 500 }}>{currentUser.name}</span>
                  </div>
                </div>
              </div>
            )}

            {/* ─── STEP 3 — DOMAIN SELECTOR ────────────────────────────────────────── */}
            {step === 3 && (
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text)", marginBottom: 4 }}>Select assessment domains</div>
                <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 14, lineHeight: 1.6 }}>
                  Choose which forensic domains to investigate. Default is <b style={{ color: "var(--accent)" }}>All Domains</b> for a complete Senior Forensic Auditor review. Select specific domains for a targeted, faster analysis.
                </div>
                {atQuota && <div className="quota-banner" style={{ marginBottom: 14 }}>🚫 Monthly quota reached ({used}/{tier.limit}). Upgrade your licence to continue.</div>}
                <div className="domain-grid">
                  {ASSESSMENT_DOMAINS.map(d => {
                    const active = meta.domains.includes(d.id);
                    return (
                      <div key={d.id} className={`domain-chip${active ? " active" : ""}`} onClick={() => toggleDomain(d.id)}>
                        <span style={{ fontSize: 18, flexShrink: 0 }}>{d.icon}</span>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 13, fontWeight: 600, color: active ? "var(--accent)" : "var(--text)" }}>{d.label}</div>
                          <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2, lineHeight: 1.4 }}>{d.desc}</div>
                        </div>
                        <div className="domain-chip-check">
                          {active && <span style={{ color: "#fff", fontSize: 10, fontWeight: 800 }}>✓</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {/* Selected summary */}
                <div style={{ marginTop: 12, padding: "9px 13px", background: "var(--surface2)", borderRadius: 9, fontSize: 11, color: "var(--muted)", lineHeight: 1.6 }}>
                  <b style={{ color: "var(--accent)" }}>Selected:</b> {domainsLabel}
                </div>
                {/* Final preflight */}
                <div style={{ marginTop: 16, background: "var(--surface2)", borderRadius: 12, padding: "14px 16px", fontSize: 12, lineHeight: 1.9 }}>
                  <div style={{ fontWeight: 600, color: "var(--text)", marginBottom: 6, fontSize: 13 }}>Ready to run</div>
                  <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "2px 16px", color: "var(--muted)" }}>
                    <span>Applicant</span><span style={{ color: "var(--text)" }}>{meta.appName}</span>
                    <span>Amount</span><span style={{ color: "var(--text)" }}>{meta.currency} {Number(meta.amount || 0).toLocaleString()} · {meta.tenor}mo</span>
                    <span>Document</span><span style={{ color: "var(--text)" }}>{file?.name}</span>
                    <span>Org</span><span style={{ color: "var(--accent)" }}>{org.name} ({tier.label})</span>
                    <span>Methodology</span><span style={{ color: "var(--text)" }}>ACFE · CBN AML/CFT 2022 · FATF</span>
                  </div>
                </div>
              </div>
            )}

          </div>
        )}

        {/* ── FOOTER ── */}
        {!running && (
          <div className="wiz-footer">
            <div>
              {step > 1
                ? <button className="btn bg sm" onClick={() => setStep(s => s - 1)}>← Back</button>
                : <button className="btn bg sm" onClick={onClose}>Cancel</button>
              }
            </div>
            <div style={{ fontSize: 11, color: "var(--muted)" }}>Step {step} of 3</div>
            <div>
              {step === 1 && (
                <button className="btn bp sm" disabled={!step1Valid} onClick={() => setStep(2)}>
                  Next: Upload document →
                </button>
              )}
              {step === 2 && (
                <button className="btn bp sm" disabled={!step2Valid} onClick={() => setStep(3)}>
                  Next: Select domains →
                </button>
              )}
              {step === 3 && (
                <button className="btn bp" disabled={atQuota} onClick={startRun}>
                  🔍 Run Forensic Assessment
                </button>
              )}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

// ── Thin placeholder page shown when modal is closed (replaces old full-page form)
function NewAssessmentPage({ currentUser, org, onComplete, addToast, onOpen }) {
  if (!can(currentUser, "assess.create")) return <AccessDenied />;
  const tier = LICENCE_TIERS[org.tier] || LICENCE_TIERS.STARTER;
  const used = org.assessmentCount || 0;
  const atQuota = tier.limit < 99999 && used >= tier.limit;
  // auto-open the modal immediately when this page is "navigated to"
  useEffect(() => { onOpen(); }, []);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: 300, gap: 18, textAlign: "center" }}>
      <div style={{ fontSize: 48, opacity: .35 }}>🔬</div>
      <div style={{ fontFamily: "var(--fd)", fontSize: 20, fontWeight: 800, color: "var(--text)" }}>Forensic Assessment</div>
      <div style={{ fontSize: 13, color: "var(--muted)", maxWidth: 320, lineHeight: 1.6 }}>
        {atQuota
          ? `Monthly quota reached (${used}/${tier.limit}). Contact your administrator to upgrade.`
          : "Click below to start a new forensic assessment."}
      </div>
      {!atQuota && <button className="btn bp" onClick={onOpen}>+ New Assessment</button>}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// RESULT PAGE  — full forensic output
// ═══════════════════════════════════════════════════════════════════════════════
function ResultPage({ result, onRerun, onDelete, addToast, onOverride, currentUser, org }) {
  const platform = usePlatform();
  const [tab, setTab] = useState("overview"), [showOvr, setShowOvr] = useState(false);
  const r = result;
  if (!can(currentUser, "assess.view")) return <AccessDenied />;

  const highFlags = (r.redFlags || r.concerns || []).filter(f => (f.sev || f.severity) === "HIGH");
  const medFlags = (r.redFlags || r.concerns || []).filter(f => (f.sev || f.severity) === "MEDIUM");
  const lowFlags = (r.redFlags || r.concerns || []).filter(f => (f.sev || f.severity) === "LOW");
  const allFlags = r.redFlags || r.concerns || [];
  const collIncons = r.collateralInconsistencies || [];
  const followUps = r.followUps || [];
  const nextSteps = r.nextSteps || [];

  const download = () => {
    if (!can(currentUser, "assess.download")) { addToast("No permission to download.", "error"); return; }
    const sevLine = (f) => `[${f.sev || f.severity}] ${f.domain ? `[${f.domain}] ` : ""}${f.cat || f.category}: ${f.finding || f.text}${f.evidence ? `\n   Evidence: ${f.evidence}` : ""}`;
    const lines = [
      `NOVA ASSESSOR — SENIOR FORENSIC AUDITOR REPORT`, `${"═".repeat(60)}`,
      `Assessment ID : ${r.asmtId}`,
      `Organisation  : ${org.name}`,
      `Analyst       : ${r.createdBy}`,
      `Date          : ${r.processedAt}`,
      `Methodology   : ${r.methodology || "Forensic Auditor Framework"}`,
      `Prompt Version: ${r.promptVersion}`, ``,
      `SUBJECT`,
      `Applicant     : ${r.meta.appName}`,
      `Amount        : ${r.meta.currency} ${Number(r.meta.amount).toLocaleString()}`,
      `Tenor         : ${r.meta.tenor} months`,
      `Loan Type     : ${r.meta.loanType}`,
      ...(r.meta.employerName ? [`Employer      : ${r.meta.employerName}`] : []),
      ...(r.meta.applicantAddress ? [`Address       : ${r.meta.applicantAddress}`] : []),
      ``, `RISK SCORE    : ${r.score}/100 — ${r.riskLevel}`,
      `Domains Run   : ${(r.domainsRun || []).join(", ") || "All Domains"}`, ``,
      `EXECUTIVE SUMMARY`, `${"-".repeat(60)}`, r.summary, ``,
      `RED FLAG SUMMARY TABLE`, `${"-".repeat(60)}`,
      `Severity | Domain         | Category              | Finding`,
      ...allFlags.map(f => `${(f.sev || f.severity || "").padEnd(8)} | ${(f.domain || "").padEnd(14)} | ${(f.cat || f.category || "").padEnd(21)} | ${f.finding || f.text}`), ``,
      highFlags.length > 0 ? `HIGH SEVERITY DETAIL (${highFlags.length})` : "",
      ...highFlags.map(f => sevLine(f)),
      medFlags.length > 0 ? `\nMEDIUM SEVERITY DETAIL (${medFlags.length})` : "",
      ...medFlags.map(f => sevLine(f)), ``,
      collIncons.length > 0 ? `COLLATERAL / DATE INCONSISTENCIES` : "",
      collIncons.length > 0 ? "-".repeat(60) : "",
      ...collIncons.map(c => `[${c.severity}] ${c.type}: ${c.detail}`), ``,
      nextSteps.length > 0 ? `NEXT STEPS & RECOMMENDATIONS` : "",
      nextSteps.length > 0 ? "-".repeat(60) : "",
      ...nextSteps.map((n, i) => `${i + 1}. ${n.step}\n   ${n.detail}`), ``,
      followUps.length > 0 ? `FOLLOW-UP QUESTIONS FOR APPLICANT` : "",
      followUps.length > 0 ? "-".repeat(60) : "",
      ...followUps.map((q, i) => `${i + 1}. ${q}`),
    ].filter(l => l !== undefined && l !== "");
    const b = new Blob([lines.join("\n")], { type: "text/plain" }), url = URL.createObjectURL(b), a = document.createElement("a");
    a.href = url; a.download = `${r.asmtId}_Forensic_Report.txt`; a.click(); URL.revokeObjectURL(url);
    addToast("Forensic report downloaded.", "success");
    platform.audit(org.id, currentUser.name, `Downloaded report: ${r.asmtId}`);
  };

  const TABS = [
    { key: "overview", label: "Overview" },
    { key: "redflags", label: `Red Flags (${allFlags.length})` },
    { key: "collateral", label: `Date & Collateral` },
    { key: "nextsteps", label: `Next Steps` },
    { key: "followup", label: `Follow-Up Questions` },
    { key: "details", label: "Technical" },
  ];

  const SevBadge = ({ sev }) => {
    const s = sev || "LOW";
    return <span className={`csev s${s[0]}`} style={{ fontSize: 10 }}>{s}</span>;
  };

  return (
    <div>
      {showOvr && <OverrideModal result={r} onSave={(ns, reason) => { onOverride(ns, reason); setShowOvr(false); addToast("Override saved.", "success"); }} onClose={() => setShowOvr(false)} />}

      {/* Header */}
      <div className="fb mb8">
        <div>
          <div className="page-title">{r.asmtId}</div>
          <div className="page-sub">{r.meta?.appName} · {r.meta?.currency} {Number(r.meta?.amount || 0).toLocaleString()} · {r.meta?.tenor}mo · {r.createdBy} · {r.processedAt}</div>
        </div>
        <div className="g12">
          {can(currentUser, "assess.rerun") && <button className="btn bg sm" onClick={onRerun}>↺ Rerun</button>}
          {can(currentUser, "assess.download") && <button className="btn bs sm" onClick={download}>⬇ Download Report</button>}
          {can(currentUser, "assess.override") && <button className="btn bg sm" onClick={() => setShowOvr(true)}>✏️ Override</button>}
          {can(currentUser, "assess.delete") && <button className="btn bd sm" onClick={onDelete}>🗑 Delete</button>}
        </div>
      </div>

      {/* KPI tiles */}
      <div className="mrow">
        <div className="mt2"><div className="ml">FORENSIC SCORE</div><div className="mv" style={{ color: r.riskLevel === "LOW" ? "var(--success)" : r.riskLevel === "MEDIUM" ? "var(--warn)" : "var(--danger)" }}>{r.score}</div><div className="ms">{r.riskLevel} risk</div></div>
        <div className="mt2"><div className="ml">HIGH FLAGS</div><div className="mv cd">{highFlags.length}</div><div className="ms">critical — act now</div></div>
        <div className="mt2"><div className="ml">MEDIUM FLAGS</div><div className="mv" style={{ color: "var(--warn)" }}>{medFlags.length}</div><div className="ms">EDD required</div></div>
        <div className="mt2"><div className="ml">DOMAINS RUN</div><div className="mv ca">{r.domainsRun?.length || 6}</div><div className="ms">{lowFlags.length} low severity</div></div>
      </div>

      {/* Tabs */}
      <div className="tabs">
        {TABS.map(t => <div key={t.key} className={`tab ${tab === t.key ? "active" : ""}`} onClick={() => setTab(t.key)}>{t.label}</div>)}
      </div>

      {/* ── OVERVIEW ── */}
      {tab === "overview" && <div className="g2">
        <div className="card">
          <div className="card-title">⚖️ Forensic Assessment Summary</div>
          <div style={{ display: "flex", gap: 24, alignItems: "flex-start" }}>
            <RiskRing score={r.score} riskLevel={r.riskLevel} />
            <div style={{ flex: 1 }}>
              <div className="ch mb8">Final Assessment</div>
              <p style={{ fontSize: 13, lineHeight: 1.7, color: "var(--muted)" }}>{r.summary}</p>
              <div className="mono mt12">
                Methodology: <span className="ca">{r.methodology || "Forensic Auditor Framework"}</span><br />
                Prompt: <span className="ca">{r.promptVersion}</span><br />
                Domains: <span className="ca">{(r.domainsRun || []).join(", ") || "All Domains"}</span><br />
                Analyst: <span className="ca">{r.createdBy}</span>
              </div>
            </div>
          </div>
          {/* Domain coverage badges */}
          {r.domainsRun && r.domainsRun.length > 0 && (
            <div style={{ marginTop: 16, display: "flex", gap: 6, flexWrap: "wrap" }}>
              {r.domainsRun.map(d => {
                const dom = ASSESSMENT_DOMAINS.find(x => x.label.startsWith(d?.split(" ")[0]) || x.label === d);
                return <span key={d} style={{ fontSize: 10, fontWeight: 600, padding: "3px 9px", borderRadius: 999, background: "var(--accent-soft)", color: "var(--accent)", border: "1px solid color-mix(in srgb,var(--accent) 25%,transparent)" }}>{dom?.icon || "🔍"} {d}</span>;
              })}
            </div>
          )}
        </div>
        <div className="card">
          <div className="card-title">📄 Subject Details</div>
          <div className="fc" style={{ marginBottom: 14 }}>📄 {r.fileName}</div>
          <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "7px 16px", fontSize: 12 }}>
            {[
              ["Applicant", r.meta?.appName],
              ["Amount", `${r.meta?.currency} ${Number(r.meta?.amount || 0).toLocaleString()}`],
              ["Tenor", `${r.meta?.tenor}mo`],
              ["Loan Type", r.meta?.loanType],
              ...(r.meta?.employerName ? [["Employer", r.meta.employerName]] : []),
              ...(r.meta?.applicantAddress ? [["Address", r.meta.applicantAddress]] : []),
              ["Analyst", r.createdBy],
              ["Organisation", org.name],
              ["Date", r.processedAt],
              ["Pages Analysed", r.pagesAnalyzed],
            ].map(([k, v], i) => <><span key={k + i + "k"} style={{ color: "var(--muted)", fontWeight: 500 }}>{k}</span><span key={k + i + "v"} style={{ fontWeight: 400 }}>{v}</span></>)}
          </div>
          {/* Quick severity summary */}
          <div style={{ marginTop: 16, display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
            {[{ l: "HIGH", c: highFlags.length, col: "var(--danger)" }, { l: "MEDIUM", c: medFlags.length, col: "var(--warn)" }, { l: "LOW", c: lowFlags.length, col: "var(--success)" }].map(x => (
              <div key={x.l} style={{ background: "var(--surface2)", borderRadius: 10, padding: "10px 12px", textAlign: "center" }}>
                <div style={{ fontFamily: "var(--fd)", fontSize: 22, fontWeight: 800, color: x.col }}>{x.c}</div>
                <div style={{ fontSize: 10, color: "var(--muted)", marginTop: 3 }}>{x.l} severity</div>
              </div>
            ))}
          </div>
        </div>
      </div>}

      {/* ── RED FLAG TABLE ── */}
      {tab === "redflags" && <div className="card">
        <div className="card-title">🚨 Red Flag Summary Table</div>
        <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 14, lineHeight: 1.6 }}>
          Compiled by the Senior Forensic Auditor framework across {r.domainsRun?.length || 6} investigative domains. Each finding is supported by specific evidence identified in the submitted documentation.
        </div>
        {allFlags.length === 0
          ? <div className="empty"><div className="ei">✅</div>No red flags identified in the selected domains.</div>
          : <div style={{ overflowX: "auto" }}>
            <table className="tbl" style={{ minWidth: 700 }}>
              <thead>
                <tr>
                  <th style={{ width: 70 }}>Severity</th>
                  <th style={{ width: 90 }}>Domain</th>
                  <th style={{ width: 160 }}>Category</th>
                  <th>Finding</th>
                  <th>Evidence</th>
                </tr>
              </thead>
              <tbody>
                {["HIGH", "MEDIUM", "LOW"].map(sev =>
                  allFlags.filter(f => (f.sev || f.severity) === sev).map((f, i) => {
                    const domObj = ASSESSMENT_DOMAINS.find(d => d.id === f.domain);
                    return (
                      <tr key={`${sev}-${i}`}>
                        <td><span className={`csev s${sev[0]}`}>{sev}</span></td>
                        <td style={{ fontSize: 11, fontWeight: 600, color: "var(--accent)" }}>{domObj?.icon || ""} {f.domain || "—"}</td>
                        <td style={{ fontSize: 12, fontWeight: 600, color: "var(--text)" }}>{f.cat || f.category || "—"}</td>
                        <td style={{ fontSize: 12, lineHeight: 1.5 }}>{f.finding || f.text}</td>
                        <td style={{ fontSize: 11, color: "var(--muted)", lineHeight: 1.5, fontStyle: "italic" }}>{f.evidence || "—"}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        }
      </div>}

      {/* ── COLLATERAL / DATE INCONSISTENCIES ── */}
      {tab === "collateral" && <div>
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-title">📅 Date & Collateral Inconsistencies</div>
          <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 14, lineHeight: 1.6 }}>
            Cross-document date alignment failures and collateral documentation conflicts. These indicate potential document fabrication or deliberate misrepresentation.
          </div>
          {collIncons.length === 0
            ? <div className="empty"><div className="ei">✅</div>No date or collateral inconsistencies detected.</div>
            : <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {collIncons.map((c, i) => (
                <div key={i} style={{ background: "var(--surface2)", border: `1px solid ${c.severity === "HIGH" ? "color-mix(in srgb,var(--danger) 35%,transparent)" : "color-mix(in srgb,var(--warn) 35%,transparent)"}`, borderRadius: 12, padding: "14px 16px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                    <span className={`csev s${c.severity?.[0] || "M"}`}>{c.severity || "MEDIUM"}</span>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>{c.type}</span>
                  </div>
                  <div style={{ fontSize: 13, lineHeight: 1.6, color: "var(--text)" }}>{c.detail}</div>
                </div>
              ))}
            </div>
          }
        </div>
        {/* Also show concerns from original format if any */}
        {r.concerns && r.concerns.length > 0 && (
          <div className="card">
            <div className="card-title">⚠️ Additional Concerns</div>
            <div className="clist">
              {r.concerns.map((c, i) => (
                <div key={i} className="ci">
                  <span className={`csev s${(c.sev || "L")[0]}`}>{c.sev}</span>
                  <div><div className="ct">{c.text}</div><div className="cc">{c.cat}</div></div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>}

      {/* ── NEXT STEPS ── */}
      {tab === "nextsteps" && <div>
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-title">📋 Recommended Next Steps</div>
          <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 14, lineHeight: 1.6 }}>
            Actions required before any credit decision is issued, ordered by urgency based on the severity profile of findings.
          </div>
          {nextSteps.length === 0 ? <div className="empty"><div className="ei">👍</div>No specific next steps — standard process applies.</div> :
            nextSteps.map((n, i) => (
              <div key={i} style={{ display: "flex", gap: 14, padding: "14px 0", borderBottom: "1px solid var(--border)" }}>
                <div style={{ width: 28, height: 28, borderRadius: "50%", background: "var(--accent-soft)", border: "1px solid color-mix(in srgb,var(--accent) 25%,transparent)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontFamily: "var(--fd)", fontWeight: 800, fontSize: 12, color: "var(--accent)" }}>{i + 1}</div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>{n.step}</div>
                  <div style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.6 }}>{n.detail}</div>
                </div>
              </div>
            ))
          }
        </div>
        {/* recommendations (legacy format) */}
        {r.recommendations && r.recommendations.length > 0 && (
          <div className="card">
            <div className="card-title">💡 Additional Recommendations</div>
            {r.recommendations.map((rc, i) => <div key={i} className="ri"><div className="rp">{rc.priority}</div>{rc.text}</div>)}
          </div>
        )}
      </div>}

      {/* ── FOLLOW-UP QUESTIONS ── */}
      {tab === "followup" && <div className="card">
        <div className="card-title">❓ Follow-Up Questions for Applicant</div>
        <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 16, lineHeight: 1.6 }}>
          These questions are designed to challenge the applicant on specific forensic gaps identified. They should be posed in a formal recorded interview witnessed by at least two officers. Responses must be documented and attached to the credit file.
        </div>
        {followUps.length === 0 ? <div className="empty"><div className="ei">✅</div>No specific follow-up questions generated.</div> :
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {followUps.map((q, i) => {
              // find domain for this question
              const domIdx = Object.keys(DOMAIN_FOLLOWUPS).findIndex(d => DOMAIN_FOLLOWUPS[d].includes(q));
              const domKey = Object.keys(DOMAIN_FOLLOWUPS)[domIdx];
              const domObj = ASSESSMENT_DOMAINS.find(d => d.id === domKey);
              return (
                <div key={i} style={{ background: "var(--surface2)", borderRadius: 12, padding: "14px 16px", display: "flex", gap: 12, alignItems: "flex-start", border: "1px solid var(--border)" }}>
                  <div style={{ width: 24, height: 24, borderRadius: 6, background: "color-mix(in srgb,var(--warn) 18%,transparent)", border: "1px solid color-mix(in srgb,var(--warn) 30%,transparent)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontSize: 11, fontWeight: 800, color: "var(--warn)" }}>{i + 1}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, lineHeight: 1.6, color: "var(--text)" }}>{q}</div>
                    {domObj && <div style={{ fontSize: 10, color: "var(--muted)", marginTop: 5, fontWeight: 600 }}>{domObj.icon} {domObj.label.split("(")[0].trim()}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        }
      </div>}

      {/* ── TECHNICAL ── */}
      {tab === "details" && <div className="card">
        <div className="card-title">🔬 Technical Details</div>
        <div style={{ fontSize: 12, lineHeight: 2 }}>
          {[
            ["Assessment ID", r.asmtId],
            ["Organisation", org.name],
            ["Methodology", r.methodology || "Forensic Auditor Framework"],
            ["Prompt Version", r.promptVersion],
            ["Model", r.model],
            ["Domains Run", (r.domainsRun || []).join(", ") || "All"],
            ["Pages Analysed", r.pagesAnalyzed],
            ["Words Extracted", r.wordsExtracted?.toLocaleString()],
            ["Red Flags Found", allFlags.length],
            ["High Severity", highFlags.length],
            ["Medium Severity", medFlags.length],
            ["Low Severity", lowFlags.length],
            ["Date Anomalies", collIncons.length],
            ["Follow-Up Qs", followUps.length],
            ["Analyst", r.createdBy],
            ["Processed At", r.processedAt],
            ["PII Redaction", "Applied before model ingestion"],
            ["Storage", "az-blob://nova-assessor-prod/"],
          ].map(([k, v], i) => (
            <div key={i} style={{ display: "flex", gap: 16, borderBottom: "1px solid var(--border)", padding: "4px 0" }}>
              <span style={{ color: "var(--muted)", width: 180, flexShrink: 0 }}>{k}</span>
              <span style={{ fontWeight: 500 }}>{v}</span>
            </div>
          ))}
        </div>
      </div>}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// HISTORY PAGE  — reads platform store, siloed by orgId
// ═══════════════════════════════════════════════════════════════════════════════
function HistoryPage({ currentUser, org, onSelect, addToast }) {
  const platform = usePlatform();
  const [search, setSearch] = useState("");
  if (!can(currentUser, "assess.view")) return <AccessDenied />;

  // silo: only this org's assessments
  const orgHistory = platform.assessments.filter(a => a.orgId === org.id);
  // RBAC: dash.full sees all org assessments; others see only their own
  const vis = can(currentUser, "dash.full") ? orgHistory : orgHistory.filter(h => h.createdById === currentUser.id);
  const fil = vis.filter(h =>
    (h.asmtId || "").toLowerCase().includes(search.toLowerCase()) ||
    (h.meta?.appName || "").toLowerCase().includes(search.toLowerCase()) ||
    (h.createdBy || "").toLowerCase().includes(search.toLowerCase())
  );

  const handleDelete = (h) => {
    if (!can(currentUser, "assess.delete")) { addToast("No permission to delete.", "error"); return; }
    platform.deleteAssessment(h.id || h.asmtId);
    platform.audit(org.id, currentUser.name, `Deleted assessment: ${h.asmtId}`, `Applicant: ${h.meta?.appName}`);
    addToast("Assessment deleted.", "success");
  };

  return (
    <div>
      <div className="page-title">Assessment History</div>
      <div className="page-sub">{can(currentUser, "dash.full") ? `All assessments — ${org.name}` : `Your assessments — ${org.name}`}</div>
      <div className="card">
        <div className="fb mb8">
          <input placeholder="Search ID, applicant, analyst…" value={search} onChange={e => setSearch(e.target.value)} style={{ maxWidth: 300 }} />
          <span className="mono">{fil.length} records</span>
        </div>
        {fil.length === 0 ? <div className="empty"><div className="ei">📋</div>No assessments found.</div> : (
          <table className="tbl">
            <thead><tr><th>ID</th><th>Applicant</th><th>Amount</th><th>Score</th><th>Risk</th><th>Analyst</th><th>Date</th><th>Actions</th></tr></thead>
            <tbody>
              {[...fil].reverse().map((h, i) => (
                <tr key={i}>
                  <td>{h.asmtId}</td>
                  <td>{h.meta?.appName}</td>
                  <td style={{ fontSize: 11 }}>{h.meta?.currency} {Number(h.meta?.amount || 0).toLocaleString()}</td>
                  <td><div className="pw" style={{ width: 80, display: "inline-block" }}><div className="pb" style={{ width: `${h.score}%` }} /></div><span style={{ fontSize: 11, marginLeft: 6 }}>{h.score}</span></td>
                  <td><span className={`rb r${h.riskLevel}`}>{h.riskLevel}</span></td>
                  <td style={{ fontSize: 11, color: "var(--muted)" }}>{h.createdBy || "—"}</td>
                  <td style={{ fontSize: 10, color: "var(--muted)" }}>{h.processedAt}</td>
                  <td>
                    <div className="g12">
                      <button className="btn bg sm" onClick={() => onSelect(h)}>View</button>
                      {can(currentUser, "assess.delete") && <button className="btn bd sm" onClick={() => handleDelete(h)}>Delete</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// AUDIT PAGE  — reads platform store, siloed by orgId
// ═══════════════════════════════════════════════════════════════════════════════
function AuditPage({ currentUser, org }) {
  const platform = usePlatform();
  const [search, setSearch] = useState("");
  if (!can(currentUser, "audit.view")) return <AccessDenied />;

  // silo: only this org's audit entries
  const orgLog = platform.auditLog.filter(e => e.orgId === org.id);
  const fil = orgLog.filter(e => (e.actor + e.action + (e.detail || "")).toLowerCase().includes(search.toLowerCase()));

  return (
    <div>
      <div className="page-title">Audit Ledger</div>
      <div className="page-sub">{org.name} — all user and system actions for this instance.</div>
      <div className="card">
        <div className="fb mb16">
          <input placeholder="Search actor, action, detail…" value={search} onChange={e => setSearch(e.target.value)} style={{ maxWidth: 300 }} />
          <span className="mono">{fil.length} entries</span>
        </div>
        {fil.length === 0 ? <div className="empty"><div className="ei">📜</div>No audit entries yet.</div> :
          [...fil].reverse().map((e, i) => (
            <div key={i} className="ae">
              <div className="at">{e.time}</div>
              <div style={{ flex: 1 }}>
                <div><span className="aa">{e.actor}</span> · <span>{e.action}</span></div>
                {e.detail && <div className="mono mt8">{e.detail}</div>}
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// DASHBOARD  — reads platform store, siloed by orgId
// ═══════════════════════════════════════════════════════════════════════════════
function DashboardPage({ currentUser, org }) {
  const platform = usePlatform();
  if (!can(currentUser, "dash.view")) return <AccessDenied />;

  const orgHistory = platform.assessments.filter(a => a.orgId === org.id);
  const vis = can(currentUser, "dash.full") ? orgHistory : orgHistory.filter(h => h.createdById === currentUser.id);
  const total = vis.length, high = vis.filter(h => h.riskLevel === "HIGH").length, medium = vis.filter(h => h.riskLevel === "MEDIUM").length, low = vis.filter(h => h.riskLevel === "LOW").length;
  const avg = total ? Math.round(vis.reduce((a, h) => a + h.score, 0) / total) : 0;

  const orgUsers = platform.users.filter(u => u.orgId === org.id);
  const tier = LICENCE_TIERS[org.tier] || LICENCE_TIERS.STARTER;
  const used = org.assessmentCount || 0;
  const usagePct = tier.limit < 99999 ? Math.min(100, Math.round(used / tier.limit * 100)) : 0;
  const usageCol = usagePct > 85 ? "var(--danger)" : usagePct > 65 ? "var(--warn)" : "var(--success)";

  return (
    <div>
      <div className="fb mb8">
        <div>
          <div className="page-title">Dashboard</div>
          <div className="page-sub">{org.name} · {can(currentUser, "dash.full") ? "Full instance view." : "Your personal overview."}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Av name={currentUser.name} uid={currentUser.id} size={36} />
          <div><div className="ch" style={{ fontSize: 13 }}>Welcome, {currentUser.name.split(" ")[0]}</div><RolePill role={currentUser.role} /></div>
        </div>
      </div>
      <div className="mrow">
        <div className="mt2"><div className="ml">ASSESSMENTS</div><div className="mv">{total}</div><div className="ms">{can(currentUser, "dash.full") ? "all in org" : "yours"}</div></div>
        <div className="mt2"><div className="ml">AVG RISK SCORE</div><div className="mv">{avg || "—"}</div><div className="ms">portfolio avg</div></div>
        <div className="mt2"><div className="ml">HIGH RISK</div><div className="mv cd">{high}</div><div className="ms">urgent review</div></div>
        {can(currentUser, "dash.full")
          ? <div className="mt2"><div className="ml">QUOTA USED</div><div className="mv" style={{ color: usageCol }}>{tier.limit < 99999 ? `${usagePct}%` : "∞"}</div><div className="ms">{tier.limit < 99999 ? `${used}/${tier.limit}` : "Unlimited"}</div></div>
          : <div className="mt2"><div className="ml">CLEARED</div><div className="mv cs">{low}</div><div className="ms">low risk</div></div>}
      </div>
      {total === 0 ? <div className="card"><div className="empty"><div className="ei">📊</div>Run your first assessment to populate analytics.</div></div> : (
        <div className="g2">
          <div className="card"><div className="card-title">📊 Risk Distribution</div>
            {[{ l: "HIGH", c: high, col: "var(--danger)" }, { l: "MEDIUM", c: medium, col: "var(--warn)" }, { l: "LOW", c: low, col: "var(--success)" }].map(x => (
              <div key={x.l} style={{ marginBottom: 14 }}>
                <div className="fb mb8" style={{ fontSize: 11 }}><span style={{ color: x.col }}>{x.l}</span><span style={{ color: "var(--muted)" }}>{x.c} · {total ? Math.round(x.c / total * 100) : 0}%</span></div>
                <div className="pw"><div className="pb" style={{ width: `${total ? Math.round(x.c / total * 100) : 0}%`, background: x.col }} /></div>
              </div>
            ))}
            {can(currentUser, "dash.full") && <>
              <div className="sep" />
              <div className="card-title">Active Users</div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{orgUsers.filter(u => u.status === "ACTIVE").length} <span style={{ fontWeight: 400, color: "var(--muted)" }}>of {orgUsers.length} total</span></div>
            </>}
          </div>
          <div className="card"><div className="card-title">🕐 Recent Activity</div>
            {vis.slice(-5).reverse().map((h, i) => (
              <div key={i} className="ae">
                <div className="at">{h.processedAt}</div>
                <div>
                  <span style={{ fontSize: 11, color: "var(--accent)", fontWeight: 600 }}>{h.asmtId}</span>
                  <span style={{ marginLeft: 8, fontSize: 12, color: "var(--muted)" }}>{h.meta?.appName}</span>
                  <span className={`rb r${h.riskLevel}`} style={{ marginLeft: 8 }}>{h.riskLevel}</span>
                  {can(currentUser, "dash.full") && <span style={{ marginLeft: 8, fontSize: 10, color: "var(--muted)" }}>by {h.createdBy}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// ROOT APP
// ═══════════════════════════════════════════════════════════════════════════════
function NovaInnerApp({ theme, setTheme, toasts, addToast }) {
  const platform = usePlatform();

  const cu = platform._cu;
  const org = platform._org;
  const [page, setPage] = useState("dashboard");
  const [current, setCurrent] = useState(null);


  const [wizOpen, setWizOpen] = useState(false);
  const isLight = theme === "light";



  useEffect(() => {
    if (cu && org) {
      const fresh = platform.orgs.find(o => o.id === org.id);
      if (fresh && JSON.stringify(fresh) !== JSON.stringify(org)) setOrg({ ...fresh });
    }
  });

  const orgSuspended = org && (org.status === "SUSPENDED" || org.status === "CANCELLED");

  const doLogin = (user, orgData) => {
    setCu(user); setOrg(orgData); setPage("dashboard");
    addToast(`Welcome, ${user.name.split(" ")[0]}!`, "success");
  };

  const doLogout = () => { platform.doLogout(); };

  const handleComplete = (r) => { setCurrent(r); setPage("result"); setWizOpen(false); };
  const handleRerun = () => {
    platform.audit(org.id, cu.name, `Rerun: ${current.asmtId}`);
    setWizOpen(true);
    addToast("Edit details and run again.", "info");
  };
  const handleDelete = () => {
    platform.deleteAssessment(current.id || current.asmtId);
    platform.audit(org.id, cu.name, `Deleted: ${current.asmtId}`);
    setCurrent(null); setPage("dashboard"); addToast("Removed.", "success");
  };
  const handleOverride = (ns, reason) => {
    const up = { ...current, score: ns, riskLevel: ns <= 35 ? "LOW" : ns <= 65 ? "MEDIUM" : "HIGH" };
    platform.updateAssessment(up); setCurrent(up);
    platform.audit(org.id, cu.name, `Score override: ${current.asmtId}`, `AI:${current.score}→${ns} | ${reason}`);
  };



  // ORG SUSPENDED WALL (while logged in, Admin changed status)
  if (orgSuspended) return (
    <>
      <style>{CSS}</style>
      <div className={isLight ? "light" : ""} style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg)" }}>
        <div style={{ maxWidth: 440, textAlign: "center", padding: 36, background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 20 }}>
          <div style={{ fontSize: 44, marginBottom: 14 }}>🚫</div>
          <div className="ch" style={{ fontSize: 20, marginBottom: 8 }}>Instance {org.status}</div>
          <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 20, lineHeight: 1.6 }}>{org.name}'s Nova Assessor instance has been {org.status.toLowerCase()}. Contact Nova Assessor support to resolve.</div>
          <button className="btn bd" onClick={doLogout}>Sign Out</button>
        </div>
      </div>
    </>
  );

  // ORG STATS for nav counts
  const orgHistory = platform.assessments.filter(a => a.orgId === org.id);
  const myHistory = orgHistory.filter(h => h.createdById === cu.id);
  const orgUsers = platform.users.filter(u => u.orgId === org.id);
  const orgAudit = platform.auditLog.filter(e => e.orgId === org.id);
  const tier = LICENCE_TIERS[org.tier] || LICENCE_TIERS.STARTER;

  const NAV = [
    {
      group: "Main", items: [
        { key: "dashboard", icon: <BarChart2 size={16} />, label: "Dashboard", show: can(cu, "dash.view") },
        { key: "new", icon: <PlusCircle size={16} />, label: "New Assessment", show: can(cu, "assess.create"), isWizard: true },
        { key: "result", icon: "📋", label: "Current Result", show: can(cu, "assess.view") && !!current },
        {
          key: "history", icon: <History size={16} />, label: "History", show: can(cu, "assess.view"),
          count: can(cu, "dash.full") ? orgHistory.length : myHistory.length
        },
      ]
    },
    {
      group: "Administration", items: [
        { key: "users", icon: <Users size={16} />, label: "User Management", show: can(cu, "users.view"), count: orgUsers.length },
        { key: "audit", icon: <Scroll size={16} />, label: "Audit Ledger", show: can(cu, "audit.view"), count: orgAudit.length },
      ]
    },
  ];

  return (
    <>
      <style>{CSS}</style>
      <div className={isLight ? "light" : ""} style={{ minHeight: "100vh" }}>
        {/* Assessment wizard modal — portal at root so it overlays the whole app */}
        {wizOpen && can(cu, "assess.create") && (
          <NewAssessmentModal
            currentUser={cu} org={org}
            onComplete={handleComplete}
            addToast={addToast}
            onClose={() => setWizOpen(false)}
          />
        )}
        <div className="app">
          <header className="header">
            <div className="logo">
              <img src="/logo.png" alt="Logo" className="logo-mark" style={{ background: "none", boxShadow: "none", borderRadius: 0 }} />
              <span className="logo-wordmark">Nova Assessor</span>
            </div>
            <span className="org-pill" title={org.name}>{org.name}</span>
            <span className="tier-pill" style={{ color: tier.color, background: tier.color + "18", border: `1px solid ${tier.color}35` }}>{tier.label}</span>
            <div className="h-right">
              {current && <div className="asmt-badge">{current.asmtId}</div>}
              {can(cu, "assess.create") && (
                <button className="btn bp sm" onClick={() => setWizOpen(true)} style={{ gap: 6, padding: "7px 14px" }}>
                  <PlusCircle size={14} /> New Assessment
                </button>
              )}
              <button className="theme-btn" onClick={() => setTheme(t => t === "dark" ? "light" : "dark")}>
                <div className="theme-track"><div className="theme-thumb" /></div>
                {isLight ? "Light" : "Dark"}
              </button>
              <div className="user-chip"><Av name={cu.name} uid={cu.id} size={26} /><span className="u-name">{cu.name}</span><RolePill role={cu.role} /></div>
              <button className="logout-btn" onClick={doLogout}>Sign Out</button>
            </div>
          </header>

          <nav className="sidebar">
            {NAV.map(g => (
              <div key={g.group} className="nav-section">
                <div className="nav-label">{g.group}</div>
                {g.items.filter(n => n.show !== false).map(n => (
                  <div
                    key={n.key}
                    className={`nav-item ${(!n.isWizard && page === n.key) ? "active" : ""}`}
                    onClick={() => n.isWizard ? setWizOpen(true) : setPage(n.key)}
                  >
                    <span className="nav-icon">{n.icon}</span>{n.label}
                    {n.count > 0 && <span className="nav-count">{n.count}</span>}
                  </div>
                ))}
              </div>
            ))}
            <div className="sf">

              <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid var(--border)" }}>
                <div className="ca" style={{ fontWeight: 600 }}>{cu.name}</div>
                <div>{ROLES[cu.role]?.icon} {ROLES[cu.role]?.label}</div>
                <div style={{ color: "var(--muted)" }}>{cu.dept || "—"}</div>
                <div style={{ marginTop: 4, opacity: .7 }}>{org.name}</div>
                <div style={{ color: tier.color, fontWeight: 600 }}>{tier.label} tier · {tier.limit < 99999 ? `${org.assessmentCount || 0}/${tier.limit}` : "Unlimited"}</div>
              </div>
            </div>
          </nav>

          <main className="main">
            {page === "dashboard" && <DashboardPage currentUser={cu} org={org} />}
            {page === "result" && current && <ResultPage result={current} onRerun={handleRerun} onDelete={handleDelete} addToast={addToast} onOverride={handleOverride} currentUser={cu} org={org} />}
            {page === "history" && <HistoryPage currentUser={cu} org={org} onSelect={r => { setCurrent(r); setPage("result"); }} addToast={addToast} />}
            {page === "users" && <UsersPage currentUser={cu} org={org} />}
            {page === "audit" && <AuditPage currentUser={cu} org={org} />}
            {!["dashboard", "result", "history", "users", "audit"].includes(page) && <DashboardPage currentUser={cu} org={org} />}
          </main>
        </div>
        <Toast toasts={toasts} />
      </div>
    </>
  );
}

export default function App() {
  const { session, novaUser, novaOrg, authLoading, authError, signIn, signOut } = useNovaAuth();
  const orgData = useOrgData(novaOrg?.id, novaUser?.id);
  const [theme, setTheme] = useState("dark");
  const [toasts, setToasts] = useState([]);

  const addToast = (msg, type = "info") => {
    const id = Date.now();
    setToasts(t => [...t, { id, msg, type }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3500);
  };

  if (authLoading || (session && (!novaUser || !novaOrg))) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', background: 'var(--bg)', color: 'var(--text)', fontFamily: 'sans-serif' }}>
        <style>{CSS}</style>
        <span className="spin" style={{ marginRight: 10 }} /> Loading Platform...
      </div>
    );
  }

  if (!novaUser) {
    return (
      <>
        <style>{CSS}</style>
        <div className={theme === "light" ? "light" : ""} style={{ minHeight: "100vh" }}>
          <LoginPage isLight={theme === "light"} toggleTheme={() => setTheme(t => t === "dark" ? "light" : "dark")} onLogin={signIn} error={authError} />
        </div>
        <Toast toasts={toasts} />
      </>
    );
  }

  const platformBridge = {
    orgs: [novaOrg],
    users: orgData.orgUsers || [],
    assessments: orgData.assessments || [],
    auditLog: orgData.auditLog || [],
    upsertOrg: () => { },
    deleteOrg: () => { },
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
