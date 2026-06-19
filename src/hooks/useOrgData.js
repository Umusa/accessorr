import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'

// Helpers to map between App camelCase and DB snake_case
const mapUserToApp = (u) => ({
  ...u,
  orgId: u.org_id,
  dept: u.department,
  lastLogin: u.last_login ? new Date(u.last_login).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Never',
  createdAt: u.created_at ? new Date(u.created_at).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : ''
});

const mapUserToDB = (u, orgId) => {
  const dbUser = {
    name: u.name,
    email: u.email,
    role: u.role,
    status: u.status,
    department: u.dept,
    org_id: orgId
  };
  // If it's a valid UUID, include it for upserting an existing user
  if (u.id && u.id.length === 36) {
    dbUser.id = u.id;
  }
  return dbUser;
};

const mapAsmtToApp = (a) => ({
  ...a,
  orgId: a.org_id,
  asmtId: a.asmt_id,
  createdBy: a.created_by_name,
  createdById: a.created_by_id,
  fileName: a.file_name,
  meta: {
    applicantName: a.applicant_name,
    currency: a.currency,
    loanAmount: a.loan_amount,
    tenorMonths: a.tenor_months,
    loanType: a.loan_type,
    applicantAddress: a.applicant_address,
    employerName: a.employer_name,
    employerAddress: a.employer_address,
    nationalId: a.national_id_masked,
    income: a.monthly_income,
    collateralDesc: a.collateral_desc,
    analystNotes: a.analyst_notes
  },
  aiStatus: a.ai_status,
  redFlags: a.red_flags,
  collateralIssues: a.collateral_issues,
  followUpQuestions: a.follow_up_questions,
  nextSteps: a.next_steps,
  promptVersion: a.prompt_version,
  modelUsed: a.model_used,
  processedAt: a.processed_at,
  createdAt: a.created_at
});

const mapAuditToApp = (e) => ({
  ...e,
  orgId: e.org_id,
  time: new Date(e.created_at).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
  actor: e.actor_name
});

export function useOrgData(orgId, userId) {
  const [assessments, setAssessments] = useState([])
  const [orgUsers,    setOrgUsers]    = useState([])
  const [auditLog,    setAuditLog]    = useState([])
  const [dataLoading, setDataLoading] = useState(false)

  // ── Initial load ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!orgId) return
    loadAll()

    // ── Realtime subscriptions ───────────────────────────────────────────────
    const assessmentChannel = supabase
      .channel(`org-assessments-${orgId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'assessments', filter: `org_id=eq.${orgId}` }, () => loadAssessments())
      .subscribe()

    const userChannel = supabase
      .channel(`org-users-${orgId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'users', filter: `org_id=eq.${orgId}` }, () => loadOrgUsers())
      .subscribe()

    const auditChannel = supabase
      .channel(`org-audit-${orgId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'audit_log', filter: `org_id=eq.${orgId}` }, () => loadAuditLog())
      .subscribe()

    return () => {
      supabase.removeChannel(assessmentChannel)
      supabase.removeChannel(userChannel)
      supabase.removeChannel(auditChannel)
    }
  }, [orgId])

  const loadAll = async () => {
    setDataLoading(true)
    await Promise.all([loadAssessments(), loadOrgUsers(), loadAuditLog()])
    setDataLoading(false)
  }

  const loadAssessments = async () => {
    const { data, error } = await supabase
      .from('assessments')
      .select('*')
      .eq('org_id', orgId)
      .order('created_at', { ascending: false })
    if (!error) setAssessments((data || []).map(mapAsmtToApp))
  }

  const loadOrgUsers = async () => {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('org_id', orgId)
      .order('created_at', { ascending: true })
    if (error) console.error("loadOrgUsers ERROR:", error)
    if (!error) setOrgUsers((data || []).map(mapUserToApp))
  }

  const loadAuditLog = async () => {
    const { data, error } = await supabase
      .from('audit_log')
      .select('*')
      .eq('org_id', orgId)
      .order('created_at', { ascending: false })
      .limit(500)
    if (!error) setAuditLog((data || []).map(mapAuditToApp))
  }

  // ── Write operations ───────────────────────────────────────────────────────
  const addAuditEntry = useCallback(async (action, detail = '') => {
    await supabase.from('audit_log').insert({
      org_id:     orgId,
      user_id:    userId,
      actor_name: 'System/User', // App UI can override via parameters if needed
      action,
      detail,
    })
    await loadAuditLog()
  }, [orgId, userId])

  const createAssessment = async (fields) => {
    const payload = { ...fields, org_id: orgId }
    if (payload.orgId) delete payload.orgId
    if (payload.asmtId) { payload.asmt_id = payload.asmtId; delete payload.asmtId; }
    if (payload.createdBy) { payload.created_by_name = payload.createdBy; delete payload.createdBy; }
    if (payload.createdById) { payload.created_by_id = payload.createdById; delete payload.createdById; }
    if (payload.fileName) { payload.file_name = payload.fileName; delete payload.fileName; }
    
    if (payload.meta) {
      payload.applicant_name = payload.meta.applicantName || 'Unknown';
      payload.currency = payload.meta.currency || 'NGN';
      payload.loan_amount = parseFloat(payload.meta.loanAmount) || 0;
      payload.tenor_months = parseInt(payload.meta.tenorMonths) || 12;
      payload.loan_type = payload.meta.loanType || 'Term Loan';
      payload.applicant_address = payload.meta.applicantAddress;
      payload.employer_name = payload.meta.employerName;
      payload.employer_address = payload.meta.employerAddress;
      payload.national_id_masked = payload.meta.nationalId;
      payload.monthly_income = parseFloat(payload.meta.income) || 0;
      payload.collateral_desc = payload.meta.collateralDesc;
      payload.analyst_notes = payload.meta.analystNotes;
      delete payload.meta;
    }
    
    const { data, error } = await supabase
      .from('assessments')
      .insert(payload)
      .select()
      .single()
    if (error) throw error
    await loadAssessments()
    return mapAsmtToApp(data)
  }

  const updateAssessment = async (id, updates) => {
    const payload = { ...updates }
    if (payload.aiStatus) { payload.ai_status = payload.aiStatus; delete payload.aiStatus; }
    if (payload.redFlags) { payload.red_flags = payload.redFlags; delete payload.redFlags; }
    if (payload.collateralIssues) { payload.collateral_issues = payload.collateralIssues; delete payload.collateralIssues; }
    if (payload.followUpQuestions) { payload.follow_up_questions = payload.followUpQuestions; delete payload.followUpQuestions; }
    if (payload.nextSteps) { payload.next_steps = payload.nextSteps; delete payload.nextSteps; }
    if (payload.score !== undefined) { payload.score = parseInt(payload.score) || 0; }
    if (payload.processedAt) { payload.processed_at = payload.processedAt; delete payload.processedAt; }
    
    // strip out client-only mapped fields
    delete payload.orgId
    delete payload.asmtId
    delete payload.fileName
    delete payload.createdBy
    delete payload.createdById
    delete payload.createdAt
    delete payload.id

    const { error } = await supabase
      .from('assessments')
      .update(payload)
      .eq('id', id)
      .eq('org_id', orgId)
    if (error) throw error
    await loadAssessments()
  }

  const deleteAssessment = async (id) => {
    const { error } = await supabase
      .from('assessments')
      .delete()
      .eq('id', id)
      .eq('org_id', orgId)
    if (error) throw error
    await loadAssessments()
  }

  const upsertUser = async (userData) => {
    const dbUser = mapUserToDB(userData, orgId);
    const { error } = await supabase
      .from('users')
      .upsert(dbUser)
    if (error) {
      console.error("UPSERT ERROR", error)
      throw error
    }
    await loadOrgUsers()
  }

  const deleteUser = async (id) => {
    if (id && id.length === 36) {
      const { error } = await supabase.from('users').delete().eq('id', id)
      if (error) throw error
    }
    await loadOrgUsers()
  }

  return {
    assessments, orgUsers, auditLog, dataLoading,
    addAuditEntry, createAssessment, updateAssessment, deleteAssessment,
    upsertUser, deleteUser
  }
}
