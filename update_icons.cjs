const fs = require('fs');

let content = fs.readFileSync('src/App.jsx', 'utf8');

// Add Lucide React import
if (!content.includes('lucide-react')) {
  content = content.replace(
    'import React, { useState, useRef, useEffect, createContext, useContext } from "react";',
    'import React, { useState, useRef, useEffect, createContext, useContext } from "react";\nimport { Crown, Key, Landmark, ClipboardList, Microscope, Scroll, Eye, BarChart2, PlusCircle, History, Users, Search, IdCard, DollarSign, Building2, Home, Brain, CheckCircle, XCircle, AlertTriangle, Info, Lock } from "lucide-react";'
  );
}

// Replace emojis in ROLES
content = content.replace('icon:"👑"', 'icon:<Crown size={14}/>');
content = content.replace('icon:"🔑"', 'icon:<Key size={14}/>');
content = content.replace('icon:"🏦"', 'icon:<Landmark size={14}/>');
content = content.replace('icon:"📋"', 'icon:<ClipboardList size={14}/>');
content = content.replace('icon:"🔬"', 'icon:<Microscope size={14}/>');
content = content.replace('icon:"📜"', 'icon:<Scroll size={14}/>');
content = content.replace('icon:"👁"', 'icon:<Eye size={14}/>');

// Replace emojis in NAV
content = content.replace('icon:"📊"', 'icon:<BarChart2 size={16}/>');
content = content.replace('icon:"➕"', 'icon:<PlusCircle size={16}/>');
content = content.replace('icon:"🗂"', 'icon:<History size={16}/>');
content = content.replace('icon:"👥"', 'icon:<Users size={16}/>');
content = content.replace('icon:"📜"', 'icon:<Scroll size={16}/>');

// Replace emojis in ASSESSMENT_DOMAINS
content = content.replace('icon:"🔍"', 'icon:<Search size={16}/>');
content = content.replace('icon:"🪪"', 'icon:<IdCard size={16}/>');
content = content.replace('icon:"💰"', 'icon:<DollarSign size={16}/>');
content = content.replace('icon:"🏢"', 'icon:<Building2 size={16}/>');
content = content.replace('icon:"📊"', 'icon:<BarChart2 size={16}/>');
content = content.replace('icon:"🏠"', 'icon:<Home size={16}/>');
content = content.replace('icon:"🧠"', 'icon:<Brain size={16}/>');

// Replace emojis in Toast
content = content.replace(
  '{t.type==="success"?"✅":t.type==="error"?"❌":t.type==="warn"?"⚠️":"ℹ️"}',
  '{t.type==="success"?<CheckCircle size={14} color="var(--success)"/>:t.type==="error"?<XCircle size={14} color="var(--danger)"/>:t.type==="warn"?<AlertTriangle size={14} color="var(--warn)"/>:<Info size={14} color="var(--accent)"/>}'
);

// Replace padlock in AccessDenied
content = content.replace('<div className="di">🔒</div>', '<div className="di"><Lock size={48}/></div>');

// Replace RiskRing emoji string
content = content.replace(
  '{riskLevel==="LOW"?"🟢":riskLevel==="MEDIUM"?"🟡":"🔴"}',
  '<span style={{width:10,height:10,borderRadius:5,background:riskLevel==="LOW"?"var(--success)":riskLevel==="MEDIUM"?"var(--warn)":"var(--danger)",display:"inline-block"}}/>'
);

// Replace text emojis everywhere else, e.g., the simple toast calls "✅" and "❌"
content = content.replace(
  '<span>{toastMsg.type==="success"?"✅":"❌"}</span>',
  '<span>{toastMsg.type==="success"?<CheckCircle size={14}/>:<XCircle size={14}/>}</span>'
);

// Replace simple text occurrences of emojis
content = content.replace('➕ New Assessment', '<PlusCircle size={14}/> New Assessment');

// Add mobile responsiveness to CSS
if (!content.includes('@media (max-width: 768px)')) {
  content = content.replace(
    '::-webkit-scrollbar-thumb{background:var(--border);border-radius:5px;}',
    '::-webkit-scrollbar-thumb{background:var(--border);border-radius:5px;}\n  @media (max-width: 768px) {\n    .app { grid-template-columns: 1fr; grid-template-areas: "header" "main"; }\n    .sidebar { display: none; }\n    .header { padding: 0 16px; }\n    .main { padding: 16px; }\n    .form-grid { grid-template-columns: 1fr; }\n    .mrow { grid-template-columns: 1fr; }\n    .ugrid { grid-template-columns: 1fr; }\n    .wiz-card { width: 95vw; }\n    .login-card { width: 90vw; padding: 24px; }\n    .field-row { grid-template-columns: 1fr; }\n    .field-row.triple { grid-template-columns: 1fr; }\n    .md { width: 95vw; }\n    .tbl { display: block; overflow-x: auto; }\n  }'
  );
}

// Replace Logo in LoginPage
content = content.replace(
  '<div className="login-logo-mark">N</div>',
  '<img src="/logo.png" alt="Logo" className="login-logo-mark" style={{background: "none", boxShadow: "none", borderRadius: 0}} />'
);

// Replace Logo in App header
content = content.replace(
  '<div className="logo-mark">N</div>',
  '<img src="/logo.png" alt="Logo" className="logo-mark" style={{background: "none", boxShadow: "none", borderRadius: 0}} />'
);

fs.writeFileSync('src/App.jsx', content);
console.log("App.jsx updated successfully.");
