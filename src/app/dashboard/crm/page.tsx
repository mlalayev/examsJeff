"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { useParams, usePathname, useRouter } from "next/navigation";
import {
  Search,
  Plus,
  Pencil,
  Archive,
  ArchiveRestore,
  Phone,
  Mail,
  X,
  Users,
  Calendar,
  StickyNote,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { AlertModal } from "@/components/modals/AlertModal";
import UnifiedLoading from "@/components/loading/UnifiedLoading";
import { CRM_CONTACT_REASONS, catalogLabel } from "@/lib/portal-catalog";
import {
  CRM_STATUS_OPTIONS,
  MONTH_NAMES,
  type CrmContactStatus,
} from "@/lib/crm";

type CrmContact = {
  id: string;
  firstName: string;
  lastName: string;
  name: string;
  phoneNumber: string;
  contactReason: string;
  contactReasonLabel?: string;
  status: CrmContactStatus;
  email: string | null;
  dateOfBirth: string | null;
  monthlyBudget: number | null;
  uninterestedReason: string | null;
  nextFollowUpAt: string | null;
  notes: string | null;
  archivedAt: string | null;
  firstContactedAt: string;
  createdAt: string;
  createdBy: { id: string; name: string; email: string } | null;
};

type FormState = {
  firstName: string;
  lastName: string;
  phoneNumber: string;
  contactReason: string;
  status: CrmContactStatus;
  email: string;
  dateOfBirth: string;
  firstContactedAt: string;
  monthlyBudget: string;
  uninterestedReason: string;
  nextFollowUpAt: string;
  notes: string;
};

type StatusFilter = "ALL" | CrmContactStatus;
type ArchiveView = "active" | "archived";

type MonthSummary = { month: number; count: number };

const emptyForm: FormState = {
  firstName: "",
  lastName: "",
  phoneNumber: "",
  contactReason: "",
  status: "WRITTEN",
  email: "",
  dateOfBirth: "",
  firstContactedAt: new Date().toISOString().slice(0, 10),
  monthlyBudget: "", uninterestedReason: "", nextFollowUpAt: "",
  notes: "",
};

function toDateInput(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0]?.[0] ?? "?").toUpperCase();
}

function statusLabel(value: CrmContactStatus) {
  return CRM_STATUS_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

function validateForm(form: FormState): string | null {
  if (form.status === "UNINTERESTED" && !form.uninterestedReason.trim()) return "Please enter a reason for being uninterested";
  if (form.monthlyBudget && (!Number.isFinite(Number(form.monthlyBudget)) || Number(form.monthlyBudget) < 0)) return "Enter a valid monthly budget";
  if (!form.firstName.trim()) return "First name is required";
  if (!form.lastName.trim()) return "Last name is required";
  if (form.phoneNumber.trim().length < 7) {
    return "Mobile number is required (min 7 digits)";
  }
  if (!form.contactReason.trim()) {
    return "Contact interest / reason is required";
  }
  if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    return "Invalid email";
  }
  return null;
}

export default function CrmPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams();
  const stage = CRM_STATUS_OPTIONS.find(o => o.value === params?.stage)?.value || "ALL";
  const archiveView: ArchiveView = pathname?.includes("/archive")
    ? "archived"
    : "active";
  const [contacts, setContacts] = useState<CrmContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(stage);
  useEffect(() => setStatusFilter(stage), [stage]);
  const [reasonFilter, setReasonFilter] = useState("ALL");
  const [filterYear, setFilterYear] = useState<number | "ALL">("ALL");
  const [filterMonth, setFilterMonth] = useState<number | "ALL">("ALL");
  const [summaryYear, setSummaryYear] = useState(new Date().getFullYear());
  const [monthlySummary, setMonthlySummary] = useState<MonthSummary[]>([]);
  const [summaryTotal, setSummaryTotal] = useState(0);
  const [statusSavingId, setStatusSavingId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CrmContact | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [alert, setAlert] = useState({
    isOpen: false,
    title: "",
    message: "",
    type: "info" as "success" | "error" | "info",
  });

  const role = (session?.user as { role?: string } | undefined)?.role;
  const allowed = role === "ADMIN" || role === "BOSS" || role === "CREATOR";

  const loadSummary = useCallback(async (year: number) => {
    try {
      const res = await fetch(`/api/crm/contacts?summary=1&year=${year}`);
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setMonthlySummary(data.months ?? []);
        setSummaryTotal(data.total ?? 0);
      }
    } catch (e) {
      console.error("Load CRM summary:", e);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (reasonFilter !== "ALL") params.set("contactReason", reasonFilter);
      params.set("archive", archiveView);
      if (filterYear !== "ALL" && filterMonth !== "ALL") {
        params.set("year", String(filterYear));
        params.set("month", String(filterMonth));
      }

      const res = await fetch(`/api/crm/contacts?${params}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoadError(
          data.error ||
            `Failed to load contacts (${res.status}). Restart the server and refresh.`
        );
        setContacts([]);
        return;
      }
      setContacts(data.contacts ?? []);
    } catch (e) {
      console.error("Load CRM contacts:", e);
      setLoadError(
        "Failed to load contacts. Check the network tab / server logs for details."
      );
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, reasonFilter, archiveView, filterYear, filterMonth]);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/auth/login");
      return;
    }
    if (status === "authenticated" && !allowed) {
      router.push("/auth/login?error=unauthorized");
      return;
    }
    if (status === "authenticated" && allowed) {
      load();
      loadSummary(summaryYear);
    }
  }, [status, allowed, load, loadSummary, summaryYear, router]);

  const stats = useMemo(
    () =>
      CRM_STATUS_OPTIONS.map((option) => ({
        ...option,
        count: contacts.filter((c) => c.status === option.value).length,
      })),
    [contacts]
  );

  const yearOptions = useMemo(() => {
    const current = new Date().getFullYear();
    return Array.from({ length: 6 }, (_, i) => current - i);
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...emptyForm,
      firstContactedAt: new Date().toISOString().slice(0, 10),
    });
    setFormError("");
    setModalOpen(true);
  };

  const openEdit = (contact: CrmContact) => {
    setEditing(contact);
    setForm({
      firstName: contact.firstName,
      lastName: contact.lastName,
      phoneNumber: contact.phoneNumber,
      contactReason: contact.contactReason,
      status: contact.status,
      email: contact.email ?? "",
      dateOfBirth: toDateInput(contact.dateOfBirth),
      firstContactedAt: toDateInput(contact.firstContactedAt || contact.createdAt),
      monthlyBudget: contact.monthlyBudget == null ? "" : String(contact.monthlyBudget),
      uninterestedReason: contact.uninterestedReason ?? "",
      nextFollowUpAt: toDateInput(contact.nextFollowUpAt),
      notes: contact.notes ?? "",
    });
    setFormError("");
    setModalOpen(true);
  };

  const closeModal = (force = false) => {
    if (saving && !force) return;
    setModalOpen(false);
    setEditing(null);
    setForm(emptyForm);
    setFormError("");
  };

  const saveContact = async () => {
    const clientError = validateForm(form);
    if (clientError) {
      setFormError(clientError);
      return;
    }

    setFormError("");
    setSaving(true);
    try {
      const payload = {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        phoneNumber: form.phoneNumber.trim(),
        contactReason: form.contactReason.trim(),
        status: form.status,
        email: form.email.trim(),
        dateOfBirth: form.dateOfBirth,
        firstContactedAt: form.firstContactedAt,
        monthlyBudget: form.monthlyBudget === "" ? null : Number(form.monthlyBudget),
        uninterestedReason: form.uninterestedReason || null,
        nextFollowUpAt: form.nextFollowUpAt || null,
        notes: form.notes,
      };

      const res = await fetch(
        editing ? `/api/crm/contacts/${editing.id}` : "/api/crm/contacts",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Failed to save contact");
        return;
      }

      const saved = data.contact as CrmContact | undefined;

      // After create: stay on active contacts list
      if (!editing && archiveView === "archived") {
        router.push("/dashboard/crm");
      }

      closeModal(true);

      if (saved && !editing && archiveView === "active") {
        setContacts((prev) => [saved, ...prev.filter((c) => c.id !== saved.id)]);
      }

      await load();
      await loadSummary(summaryYear);

      setAlert({
        isOpen: true,
        title: "Success",
        message: editing ? "Contact updated" : "Contact added",
        type: "success",
      });
    } catch {
      setFormError("An unexpected error occurred");
    } finally {
      setSaving(false);
    }
  };

  const updateContactStatus = async (
    contact: CrmContact,
    nextStatus: CrmContactStatus
  ) => {
    if (nextStatus === contact.status) return;
    if (nextStatus === "UNINTERESTED") { openEdit(contact); setForm(f => ({...f, status: nextStatus})); return; }
    setStatusSavingId(contact.id);
    try {
      const res = await fetch(`/api/crm/contacts/${contact.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAlert({
          isOpen: true,
          title: "Error",
          message: data.error || "Failed to update stage",
          type: "error",
        });
        return;
      }
      await load();
    } catch {
      setAlert({
        isOpen: true,
        title: "Error",
        message: "Failed to update stage",
        type: "error",
      });
    } finally {
      setStatusSavingId(null);
    }
  };

  const setArchived = async (contact: CrmContact, archived: boolean) => {
    const verb = archived ? "Archive" : "Restore";
    if (
      !confirm(
        `${verb} ${contact.name}?\n\n${
          archived
            ? "They will move to Archive and keep their history."
            : "They will return to the active Contacts list."
        }`
      )
    ) {
      return;
    }

    try {
      const res = await fetch(`/api/crm/contacts/${contact.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archived }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAlert({
          isOpen: true,
          title: "Error",
          message: data.error || `Failed to ${verb.toLowerCase()}`,
          type: "error",
        });
        return;
      }
      await load();
      await loadSummary(summaryYear);
      setAlert({
        isOpen: true,
        title: "Success",
        message: archived ? "Contact archived" : "Contact restored",
        type: "success",
      });
    } catch {
      setAlert({
        isOpen: true,
        title: "Error",
        message: `Failed to ${verb.toLowerCase()} contact`,
        type: "error",
      });
    }
  };

  if (status === "loading" || (status === "authenticated" && !allowed)) {
    return <UnifiedLoading type="spinner" variant="spinner" size="md" />;
  }

  const visibleStages=statusFilter === "ALL" ? CRM_STATUS_OPTIONS : CRM_STATUS_OPTIONS.filter(o=>o.value===statusFilter);
  const stageColors=["bg-indigo-50 text-indigo-700","bg-blue-50 text-blue-700","bg-amber-50 text-amber-700","bg-emerald-50 text-emerald-700","bg-rose-50 text-rose-700"];
  const maxMonth=Math.max(1,...monthlySummary.map(m=>m.count));
  return (
    <div className="min-h-screen min-w-0 bg-slate-50 p-4 sm:p-6 lg:p-8 text-slate-900">
      <header className="mb-4 flex flex-wrap items-center gap-3"><div className="mr-auto"><p className="text-sm text-slate-500">JEFF · Relationships</p><h1 className="mt-1 text-2xl font-semibold">{archiveView==="archived"?"CRM Archive":stage==="ALL"?"CRM dashboard":statusLabel(stage)}</h1></div><Link href="/dashboard/crm/archive" className="rounded-xl bg-white px-4 py-2.5 text-sm">Archive</Link><button onClick={openCreate} className="flex items-center gap-2 rounded-xl bg-[#303380] hover:bg-[#252a6b] px-4 py-3 text-sm text-white shadow-sm"><Plus size={16}/>Add contact</button></header>
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white shadow-sm p-3"><Search size={18} className="ml-1 text-slate-500"/><input aria-label="Search contacts" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search contact" className="min-w-40 flex-1 bg-transparent text-sm outline-none"/><select aria-label="Filter stage" value={statusFilter} onChange={e=>{const value=e.target.value;router.push(value==="ALL"?"/dashboard/crm":`/dashboard/crm/stages/${value}`);}} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"><option value="ALL">All stages</option>{CRM_STATUS_OPTIONS.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select><select aria-label="Filter interest" value={reasonFilter} onChange={e=>setReasonFilter(e.target.value)} className="max-w-48 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"><option value="ALL">All interests</option>{CRM_CONTACT_REASONS.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}</select></div>
      {stage==="ALL"&&archiveView==="active"&&<div className="mb-6 grid gap-3 lg:grid-cols-[1fr_1fr_.65fr]">
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm p-4"><div className="flex items-center justify-between"><h2 className="text-sm font-medium">New contacts</h2><select aria-label="Chart year" value={summaryYear} onChange={e=>setSummaryYear(Number(e.target.value))} className="bg-transparent text-xs">{Array.from({length:6},(_,i)=>new Date().getFullYear()-i).map(y=><option key={y}>{y}</option>)}</select></div><div className="mt-5 flex h-32 items-end gap-1.5" role="img" aria-label={`Monthly contacts in ${summaryYear}, total ${summaryTotal}`}>{Array.from({length:12},(_,i)=>{const count=monthlySummary.find(m=>m.month===i+1)?.count||0;return <div key={i} className="flex h-full min-w-0 flex-1 flex-col justify-end items-center gap-2"><span title={`${MONTH_NAMES[i]}: ${count}`} style={{height:`${Math.max(2,count/maxMonth*100)}%`}} className="w-full rounded-t bg-[#303380]"/><span className="text-[10px] text-slate-500">{MONTH_NAMES[i]?.slice(0,1)}</span></div>})}</div><p className="mt-2 text-xs text-slate-500">First contacts · includes archived contacts</p></section>
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm p-4"><h2 className="text-sm font-medium">Contact activity</h2><p className="mt-1 text-xs text-slate-500">Last 28 days · current filters</p><div className="mt-5 grid grid-cols-7 gap-2">{Array.from({length:28},(_,i)=>{const date=new Date();date.setDate(date.getDate()-27+i);const key=date.toLocaleDateString("en-CA",{timeZone:"Asia/Baku"});const count=contacts.filter(c=>new Date(c.firstContactedAt).toLocaleDateString("en-CA",{timeZone:"Asia/Baku"})===key).length;return <div key={i} title={`${key}: ${count} contacts`} aria-label={`${key}: ${count} contacts`} className={`h-6 rounded ${count>2?"bg-[#303380]":count?"bg-indigo-200":"bg-slate-100"}`}/>})}</div></section>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-1"><section className="rounded-xl border border-slate-200 bg-white shadow-sm p-4"><h2 className="text-sm">Open contacts</h2><p className="mt-3 text-3xl font-semibold tabular-nums">{contacts.filter(c=>c.status!=="ENROLLED"&&c.status!=="UNINTERESTED").length}</p></section><section className="rounded-xl border border-slate-200 bg-white shadow-sm p-4"><h2 className="text-sm">Joined classes</h2><p className="mt-3 text-3xl font-semibold tabular-nums">{contacts.filter(c=>c.status==="ENROLLED").length}</p></section></div>
      </div>}
      {loadError&&<p role="alert" className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{loadError}</p>}
      {loading?<p role="status" className="py-12 text-center text-slate-500">Loading contacts...</p>:!loadError&&<div className={`grid items-start gap-4 ${visibleStages.length>1?"md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5":"grid-cols-1"}`}>
      {visibleStages.map(option=>{const index=CRM_STATUS_OPTIONS.findIndex(o=>o.value===option.value);const rows=contacts.filter(c=>c.status===option.value);return <section key={option.value} className="min-w-0"><header className="mb-3 flex items-center gap-2"><Link href={`/dashboard/crm/stages/${option.value}`} className="text-sm font-medium">{option.label}</Link><span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-[#303380] px-1.5 text-xs text-white">{rows.length}</span></header><div className={visibleStages.length===1?"grid gap-3 md:grid-cols-2 xl:grid-cols-3":"space-y-3"}>{rows.map(contact=><article key={contact.id} className={`rounded-xl border border-slate-200 p-4 shadow-sm transition-shadow hover:shadow-md bg-white`}><div className="mb-3 flex items-center justify-between gap-2"><span className={`rounded-md px-2 py-1 text-xs font-medium ${stageColors[index]}`}>{option.label}</span><button aria-label={`Edit ${contact.name}`} onClick={()=>openEdit(contact)} className="rounded-md px-2 text-lg leading-none hover:bg-slate-100">···</button></div><button onClick={()=>openEdit(contact)} className="text-left text-sm font-semibold hover:underline">{contact.name}</button><p className="mt-2 text-xs leading-5 text-slate-600">{contact.contactReasonLabel||catalogLabel(contact.contactReason)}</p><p className="mt-2 text-xs font-medium text-[#303380]">Monthly budget: {contact.monthlyBudget == null ? "Not specified" : `${contact.monthlyBudget.toFixed(2)} AZN`}</p>{contact.nextFollowUpAt&&<p className="mt-2 text-xs text-slate-500">Follow-up: {toDateInput(contact.nextFollowUpAt)}</p>}{contact.status==="UNINTERESTED"&&<p className="mt-2 text-xs text-rose-700">{contact.uninterestedReason}</p>}{(contact.status==="WRITTEN"||contact.status==="UNINTERESTED")&&<button disabled={statusSavingId===contact.id} onClick={()=>updateContactStatus(contact,"CONSULTATION_BOOKED")} className="mt-3 rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-700">Interested → Consultation booked</button>}{contact.notes&&<p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs leading-5 text-slate-500">{contact.notes}</p>}<div className="mt-4 flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-[#303380] text-xs font-semibold">{initials(contact.createdBy?.name||contact.name)}</span><div className="min-w-0"><p className="truncate text-xs">{contact.createdBy?.name||"Unassigned"}</p><p className="text-xs text-slate-400">Contact owner</p></div></div><div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600"><span className="flex items-center gap-1"><Calendar size={13}/>{new Date(contact.firstContactedAt).toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"Asia/Baku"})}</span><a aria-label={`Call ${contact.name}`} href={`tel:${contact.phoneNumber}`}><Phone size={14}/></a>{contact.email&&<a aria-label={`Email ${contact.name}`} href={`mailto:${contact.email}`}><Mail size={14}/></a>}<button aria-label={archiveView==="archived"?"Restore contact":"Archive contact"} onClick={()=>setArchived(contact,archiveView!=="archived")}><Archive size={14}/></button></div><select aria-label={`Stage for ${contact.name}`} disabled={statusSavingId===contact.id} value={contact.status} onChange={e=>updateContactStatus(contact,e.target.value as CrmContactStatus)} className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs">{CRM_STATUS_OPTIONS.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></article>)}{!rows.length&&<div className="rounded-xl border border-dashed border-slate-300/70 p-6 text-center text-xs text-slate-500">No contacts in this stage</div>}</div></section>})}</div>}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
              <h2 className="text-lg font-semibold text-gray-900">
                {editing ? "Edit contact" : "Add contact"}
              </h2>
              <button
                onClick={() => closeModal()}
                className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <FormField label="First name *">
                  <input
                    value={form.firstName}
                    onChange={(e) =>
                      setForm({ ...form, firstName: e.target.value })
                    }
                    className={inputClass}
                  />
                </FormField>
                <FormField label="Last name *">
                  <input
                    value={form.lastName}
                    onChange={(e) =>
                      setForm({ ...form, lastName: e.target.value })
                    }
                    className={inputClass}
                  />
                </FormField>
              </div>

              <FormField label="Mobile number *">
                <input
                  value={form.phoneNumber}
                  onChange={(e) =>
                    setForm({ ...form, phoneNumber: e.target.value })
                  }
                  className={inputClass}
                  placeholder="+994 XX XXX XX XX"
                />
              </FormField>

              <FormField label="Contact interest / reason *">
                <select
                  value={form.contactReason}
                  onChange={(e) =>
                    setForm({ ...form, contactReason: e.target.value })
                  }
                  className={inputClass}
                >
                  <option value="">What did they contact JEFF about?</option>
                  <optgroup label="Subjects / Lessons">
                    {CRM_CONTACT_REASONS.filter((i) => i.kind === "subject").map(
                      (item) => (
                        <option key={item.id} value={item.label}>
                          {item.label}
                        </option>
                      )
                    )}
                  </optgroup>
                  <optgroup label="Services">
                    {CRM_CONTACT_REASONS.filter((i) => i.kind === "service").map(
                      (item) => (
                        <option key={item.id} value={item.label}>
                          {item.label}
                        </option>
                      )
                    )}
                  </optgroup>
                  {form.contactReason &&
                  !CRM_CONTACT_REASONS.some(
                    (item) =>
                      item.label === form.contactReason ||
                      item.id === form.contactReason
                  ) ? (
                    <option value={form.contactReason}>
                      {catalogLabel(form.contactReason)}
                    </option>
                  ) : null}
                </select>
              </FormField>

              <div className="grid grid-cols-2 gap-4">
                <FormField label="Stage">
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        status: e.target.value as CrmContactStatus,
                      })
                    }
                    className={inputClass}
                  >
                    {CRM_STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="When First Contacted *">
                  <input
                    type="date"
                    value={form.firstContactedAt}
                    onChange={(e) =>
                      setForm({ ...form, firstContactedAt: e.target.value })
                    }
                    className={inputClass}
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <FormField label="Email address">
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className={inputClass}
                  />
                </FormField>
                <FormField label="Date of birth">
                  <input
                    type="date"
                    value={form.dateOfBirth}
                    onChange={(e) =>
                      setForm({ ...form, dateOfBirth: e.target.value })
                    }
                    className={inputClass}
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <FormField label="Monthly budget (AZN)"><input type="number" min="0" max="1000000" step="0.01" value={form.monthlyBudget} onChange={e=>setForm({...form,monthlyBudget:e.target.value})} className={inputClass}/></FormField>
                <FormField label="Next follow-up"><input type="date" value={form.nextFollowUpAt} onChange={e=>setForm({...form,nextFollowUpAt:e.target.value})} className={inputClass}/></FormField>
              </div>
              {form.status === "UNINTERESTED" && <FormField label="Uninterested reason *"><textarea value={form.uninterestedReason} onChange={e=>setForm({...form,uninterestedReason:e.target.value})} className={inputClass} rows={3}/></FormField>}
              <FormField label="Notes">
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  rows={3}
                  className={inputClass}
                  placeholder="Follow-up details..."
                />
              </FormField>

              {editing && (
                <p className="text-xs text-gray-500">
                  Current stage: {statusLabel(editing.status)}
                  {editing.archivedAt ? " · Archived" : ""}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-gray-200 px-5 py-4">
              <button
                onClick={() => closeModal()}
                disabled={saving}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={saveContact}
                disabled={saving}
                className="rounded-lg bg-[#303380] px-4 py-2 text-sm font-medium text-white hover:bg-[#252a6b] disabled:opacity-50"
              >
                {saving ? "Saving…" : editing ? "Save" : "Add contact"}
              </button>
            </div>
          </div>
        </div>
      )}

      <AlertModal
        isOpen={alert.isOpen}
        title={alert.title}
        message={alert.message}
        type={alert.type}
        onClose={() => setAlert({ ...alert, isOpen: false })}
      />
    </div>
  );
}

function FormField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-gray-700">
        {label}
      </span>
      {children}
    </label>
  );
}

const inputClass =
  "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-[#303380] focus:ring-2 focus:ring-[#303380]/30";
