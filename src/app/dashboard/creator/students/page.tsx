"use client";

import {useStudentConfirmation} from "@/hooks/useStudentConfirmation";
import {ShieldOff} from "lucide-react";
import { bakuMonth } from "@/lib/student-directory-month";
import StudentBioButton from "@/components/modals/StudentBioButton";
import UserDirectoryTable, { UserDirectoryRow, DirectoryActions, DirectoryProgram } from "@/components/dashboard/UserDirectoryTable";

import EditAccountModal from "@/components/modals/EditAccountModal";
import { Pencil } from "lucide-react";
import UserDetailsButton from "@/components/modals/UserDetailsButton";
import { useEffect, useState } from "react";
import { Users, Search, BookOpen, X, ChevronRight, ChevronLeft, Target, FileText, CheckCircle, ListChecks, Check, DollarSign, Trash2, Phone, Pause, Play, Coins } from "lucide-react";
import { AlertModal } from "@/components/modals/AlertModal";
import StudentExamsModal from "@/components/dashboard/StudentExamsModal";
import StudentPaymentsModal from "@/components/modals/StudentPaymentsModal";
import ManualCoinModal from "@/components/coins/ManualCoinModal";
import StudentAssignExamModal from "@/components/modals/StudentAssignExamModal";

interface Student {
  id: string;
  name: string | null;
  firstName?: string | null;
  lastName?: string | null;
  email: string;
  approved: boolean;
  createdAt: string;
  branchId: string | null;
  branch: {
    id: string;
    name: string;
  } | null;
  phoneNumber?: string | null;
  dateOfBirth?: string | null;
  program?: string | null;
  studyTypes?: string[];
  lessonModes?: string[];
  monthlyFee?: number | null;
  lessonsStopped?: boolean;
  lessonsStoppedAt?: string | null;
  coinBalance?: number;
  currentMonth?: {
    year: number;
    month: number;
    status: "PAID" | "UNPAID" | "NO_RECORD" | string;
    amount: number | null;
    paidAt: string | null;
  };
}

interface Exam {
  id: string;
  title: string;
  category: string;
  isActive: boolean;
}

export default function CreatorStudentsPage() {
  const [editUserId,setEditUserId] = useState<string|null>(null);
  const [branches,setBranches] = useState<{id:string;name:string}[]>([]);
  useEffect(()=>{fetch("/api/branches").then(r=>r.json()).then(d=>setBranches(d.branches||[])).catch(()=>{});},[]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const {ask,confirmation}=useStudentConfirmation();
  const [selectedMonth,setSelectedMonth]=useState(bakuMonth());
  const [paymentFilter,setPaymentFilter]=useState("ALL");
  const [historyUnavailable,setHistoryUnavailable]=useState(false);
  const [filterApproved, setFilterApproved] = useState<boolean | null>(null);
  const [updating, setUpdating] = useState<string | null>(null);
  const [selectedStudent,setSelectedStudent] = useState<Student|null>(null);
  const [alertModal, setAlertModal] = useState<{ isOpen: boolean; title: string; message: string; type?: "success" | "error" | "warning" | "info" }>({
    isOpen: false,
    title: "",
    message: "",
    type: "info",
  });
  const [examsModalStudent, setExamsModalStudent] = useState<Student | null>(null);
  const [paymentsModalStudent, setPaymentsModalStudent] = useState<Student | null>(null);
  const [coinModalStudent, setCoinModalStudent] = useState<Student | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [lessonUpdating, setLessonUpdating] = useState<string | null>(null);

  const handleToggleLessons = async (student: Student) => {
    const nextStopped = !student.lessonsStopped;
    const confirmMsg = nextStopped
      ? `Pause this student's lessons?\n\n${student.name || student.email}\n\nThey will move to the Paused students list.`
      : `Mark this student's lessons as CONTINUING?\n\n${student.name || student.email}`;
    if (!await ask({title:nextStopped?"Pause lessons?":"Resume lessons?",message:confirmMsg,confirmText:nextStopped?"Yes, pause lessons":"Yes, resume lessons",type:nextStopped?"danger":"info"})) return;

    setLessonUpdating(student.id);
    try {
      const res = await fetch(`/api/admin/students/${student.id}/lesson-status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stopped: nextStopped }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAlertModal({ isOpen: true, title: "Error", message: data.error || "Failed to update lesson status", type: "error" });
        return;
      }
      if (nextStopped) {
        setStudents((prev) => prev.filter((s) => s.id !== student.id));
      } else {
        setStudents((prev) =>
          prev.map((s) =>
            s.id === student.id
              ? { ...s, lessonsStopped: false, lessonsStoppedAt: null }
              : s
          )
        );
      }
    } catch {
      setAlertModal({ isOpen: true, title: "Error", message: "Failed to update lesson status", type: "error" });
    } finally {
      setLessonUpdating(null);
    }
  };

  const handleMarkFinished = async (student: Student) => {
    if (!await ask({title:"Finish course?",message:`Are you sure you want to mark ${student.name || student.email} as finished? They will move to the Finished students list.`,confirmText:"Yes, mark as finished",type:"info"})) return;
    setLessonUpdating(student.id);
    try {
      const res = await fetch(`/api/admin/users/${student.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile: { studyStatus: "FINISHED" } }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAlertModal({
          isOpen: true,
          title: "Error",
          message: data.error || "Failed to mark as finished",
          type: "error",
        });
        return;
      }
      setStudents((prev) => prev.filter((s) => s.id !== student.id));
    } catch {
      setAlertModal({
        isOpen: true,
        title: "Error",
        message: "Failed to mark as finished",
        type: "error",
      });
    } finally {
      setLessonUpdating(null);
    }
  };

  const handleDelete = async (student: Student) => {
    if (!await ask({title:"Delete student?",message:`Are you sure you want to delete ${student.name || student.email}? This cannot be undone.`,confirmText:"Yes, delete student",type:"danger"})) return;
    setDeleting(student.id);
    try {
      const res = await fetch(`/api/admin/users/${student.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAlertModal({ isOpen: true, title: "Error", message: data.error || "Failed to delete student", type: "error" });
        return;
      }
      setStudents((prev) => prev.filter((s) => s.id !== student.id));
    } catch {
      setAlertModal({ isOpen: true, title: "Error", message: "Failed to delete student", type: "error" });
    } finally {
      setDeleting(null);
    }
  };

  useEffect(() => {
    // Optimize: fetch both in parallel
    fetchStudents();
  }, [filterApproved, selectedMonth]);

  const fetchStudents = async () => {
    try {
      const params = new URLSearchParams();
      params.append("bucket", "ACTIVE");
      params.append("month",selectedMonth);
      if (filterApproved !== null) {
        params.append("approved", filterApproved.toString());
      }
      const res = await fetch(`/api/admin/students?${params}`);
      if (res.ok) {
        const data = await res.json();
        setStudents(data.students || []);
        setHistoryUnavailable(!!data.historyUnavailable);
      }
    } catch (error) {
      console.error("Error fetching students:", error);
    } finally {
      setLoading(false);
    }
  };



  const handleApprove = async (studentId: string, approve: boolean) => {
    if (!approve && !await ask({title:"Revoke approval?",message:"Are you sure you want to revoke this student\'s approval?",confirmText:"Yes, revoke approval",type:"warning"})) return;
    setUpdating(studentId);
    try {
      const res = await fetch(`/api/admin/students/${studentId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approved: approve })
      });

      if (res.ok) {
        await fetchStudents();
        if (approve) {
          setAlertModal({ isOpen: true, title: "Success", message: "Student approved! They should logout and login again to access their dashboard.", type: "success" });
        }
      } else {
        const data = await res.json();
        setAlertModal({ isOpen: true, title: "Error", message: data.error || "Failed to update approval status", type: "error" });
      }
    } catch (error) {
      console.error("Error updating approval:", error);
      setAlertModal({ isOpen: true, title: "Error", message: "Failed to update approval status", type: "error" });
    } finally {
      setUpdating(null);
    }
  };

  const openAssignModal = (student:Student) => setSelectedStudent(student);

  const filteredStudents = students.filter(student => {
    if(paymentFilter !== "ALL" && (student.currentMonth?.status === "PAID" ? "PAID" : "UNPAID") !== paymentFilter) return false;
    const matchesSearch =
      student.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      student.email.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSearch;
  });

  const pendingCount = students.filter(s => !s.approved).length;
  const approvedCount = students.filter(s => s.approved).length;

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      {/* Minimal Header */}
      <div className="mb-8 sm:mb-12">
        <h1 className="text-xl sm:text-2xl font-medium text-gray-900">Active Students</h1>
        <p className="text-gray-500 mt-1 text-sm sm:text-base">Manage students currently enrolled in courses</p>
      </div>

      {/* Compact Stats Row */}
      <div className="flex flex-wrap items-center gap-4 sm:gap-8 mb-6 sm:mb-8 text-sm">
        <div className="flex items-center gap-2">
          <span className="text-gray-500">Total Students:</span>
          <span className="font-medium">{students.length}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-gray-500">Pending Approval:</span>
          <span className="font-medium">{pendingCount}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-gray-500">Approved:</span>
          <span className="font-medium">{approvedCount}</span>
        </div>
      </div>

      {/* Simple Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by name or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-md text-sm focus:outline-none focus:border-gray-400"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setFilterApproved(null)}
            className={`px-3 py-2 text-sm font-medium rounded-md border transition ${
              filterApproved === null
                ? "text-white"
                : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
            }`}
            style={filterApproved === null ? { backgroundColor: "#303380", borderColor: "#303380" } : {}}
            onMouseEnter={(e) => {
              if (filterApproved === null) {
                e.currentTarget.style.backgroundColor = "#252a6b";
                e.currentTarget.style.borderColor = "#252a6b";
              }
            }}
            onMouseLeave={(e) => {
              if (filterApproved === null) {
                e.currentTarget.style.backgroundColor = "#303380";
                e.currentTarget.style.borderColor = "#303380";
              }
            }}
          >
            All
          </button>
          <button
            onClick={() => setFilterApproved(false)}
            className={`px-3 py-2 text-sm font-medium rounded-md border transition ${
              filterApproved === false
                ? "text-white"
                : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
            }`}
            style={filterApproved === false ? { backgroundColor: "#303380", borderColor: "#303380" } : {}}
            onMouseEnter={(e) => {
              if (filterApproved === false) {
                e.currentTarget.style.backgroundColor = "#252a6b";
                e.currentTarget.style.borderColor = "#252a6b";
              }
            }}
            onMouseLeave={(e) => {
              if (filterApproved === false) {
                e.currentTarget.style.backgroundColor = "#303380";
                e.currentTarget.style.borderColor = "#303380";
              }
            }}
          >
            Pending
          </button>
          <button
            onClick={() => setFilterApproved(true)}
            className={`px-3 py-2 text-sm font-medium rounded-md border transition ${
              filterApproved === true
                ? "text-white"
                : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
            }`}
            style={filterApproved === true ? { backgroundColor: "#303380", borderColor: "#303380" } : {}}
            onMouseEnter={(e) => {
              if (filterApproved === true) {
                e.currentTarget.style.backgroundColor = "#252a6b";
                e.currentTarget.style.borderColor = "#252a6b";
              }
            }}
            onMouseLeave={(e) => {
              if (filterApproved === true) {
                e.currentTarget.style.backgroundColor = "#303380";
                e.currentTarget.style.borderColor = "#303380";
              }
            }}
          >
            Approved
          </button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-4">
        <label className="text-sm">Month <input aria-label="Student month" type="month" value={selectedMonth} max={bakuMonth()} onChange={e=>{if(e.target.value)setSelectedMonth(e.target.value);}} className="ml-2 rounded-lg border p-2"/></label>
        <label className="text-sm">Payment <select value={paymentFilter} onChange={e=>setPaymentFilter(e.target.value)} className="ml-2 rounded-lg border p-2"><option value="ALL">All payments</option><option value="PAID">Paid</option><option value="UNPAID">Unpaid</option></select></label>
        <span className="text-sm font-medium">{students.length} students · {filteredStudents.length} shown</span>
        {historyUnavailable && <p role="status" className="text-sm text-amber-700">History was not recorded for this month.</p>}
      </div>
      <UserDirectoryTable feeLabel="Payment" loading={loading} empty={filteredStudents.length === 0} emptyMessage="No students found">
        {filteredStudents.map((student) => {

          return <UserDirectoryRow key={student.id} name={student.name} email={student.email}
            program={<DirectoryProgram program={student.program} studyTypes={student.studyTypes} lessonModes={student.lessonModes}/>} branch={student.branch?.name}
            fee={<button type="button" disabled={selectedMonth < bakuMonth()} onClick={()=>setPaymentsModalStudent(student)} aria-label="View student payments" className="rounded-full text-xs font-medium disabled:cursor-default"><span className={`rounded-full px-2 py-1 text-xs ${student.currentMonth?.status === "PAID" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{student.currentMonth?.status === "PAID" ? "Paid" : "Unpaid"}</span></button>}
            status={<>
                        <span
                          className={`px-2 py-1 text-xs font-medium rounded-full ${
                            student.lessonsStopped
                              ? "bg-red-100 text-red-700"
                              : "bg-emerald-100 text-emerald-700"
                          }`}
                        >
                          {student.lessonsStopped ? "Paused" : "Continues"}
                        </span>
                        {student.lessonsStopped && student.lessonsStoppedAt && (
                          <span className="ml-2 text-xs text-gray-500">
                            since {new Date(student.lessonsStoppedAt).toLocaleDateString()}
                          </span>
                        )}

                        <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                          student.approved
                            ? "bg-green-100 text-green-700"
                            : "bg-orange-100 text-orange-700"
                        }`}>
                          {student.approved ? "Approved" : "Pending"}
                        </span>

                        <span className="inline-flex items-center gap-1 text-sm font-semibold text-amber-700">
                          <Coins className="w-3.5 h-3.5" />
                          {student.coinBalance ?? 0}
                        </span>
                      </>} joined={student.createdAt}
            actions={selectedMonth < bakuMonth() ? <span className="text-xs text-slate-400">Historical record</span> : <DirectoryActions>
                          <UserDetailsButton userId={student.id} />
                          <button type="button" onClick={()=>setEditUserId(student.id)} className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700"><Pencil className="h-3 w-3"/>Edit</button>
                          <StudentBioButton studentId={student.id} />
                          <button
                            type="button"
                            onClick={() => setCoinModalStudent(student)}
                            className="px-2 py-1 text-xs font-medium text-amber-700 bg-amber-50 rounded hover:bg-amber-100 flex items-center gap-1"
                            title="Add coins"
                          >
                            <Coins className="w-3 h-3" />
                            Coins
                          </button>
                          <button
                            type="button"
                            onClick={() => setPaymentsModalStudent(student)}
                            className="px-2 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 rounded hover:bg-emerald-100 flex items-center gap-1"
                            title="Manage monthly payments"
                          >
                            <DollarSign className="w-3 h-3" />
                            Payments
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleLessons(student)}
                            disabled={lessonUpdating === student.id}
                            className={`px-2 py-1 text-xs font-medium rounded flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed ${
                              student.lessonsStopped
                                ? "text-emerald-700 bg-emerald-50 hover:bg-emerald-100"
                                : "text-red-700 bg-red-50 hover:bg-red-100"
                            }`}
                            title={student.lessonsStopped ? "Resume lessons" : "Pause lessons"}
                          >
                            {student.lessonsStopped ? (
                              <>
                                <Play className="w-3 h-3" />
                                {lessonUpdating === student.id ? "Saving..." : "Resume"}
                              </>
                            ) : (
                              <>
                                <Pause className="w-3 h-3" />
                                {lessonUpdating === student.id ? "Saving..." : "Pause"}
                              </>
                            )}
                          </button>
                          {!student.lessonsStopped && (
                            <button
                              type="button"
                              onClick={() => handleMarkFinished(student)}
                              disabled={lessonUpdating === student.id}
                              className="px-2 py-1 text-xs font-medium text-blue-700 bg-blue-50 rounded hover:bg-blue-100 flex items-center gap-1 disabled:opacity-50"
                              title="Mark course as finished"
                            >
                              <CheckCircle className="w-3 h-3" />
                              Finished
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setExamsModalStudent(student)}
                            className="px-2 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded hover:bg-slate-200 flex items-center gap-1"
                          >
                            <ListChecks className="w-3 h-3" />
                            Exams
                          </button>
                          {student.approved ? (
                            <>
                              <button
                                onClick={() => openAssignModal(student)}
                                className="px-2 py-1 text-xs font-medium text-blue-700 bg-blue-50 rounded hover:bg-blue-100 flex items-center gap-1"
                              >
                                <BookOpen className="w-3 h-3" />
                                Assign Exam
                              </button>
                              <button
                                onClick={() => handleApprove(student.id, false)}
                                disabled={updating === student.id}
                                className="px-2 py-1 text-xs font-medium text-amber-700 bg-amber-50 rounded hover:bg-amber-100 inline-flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                <ShieldOff className="w-3 h-3" />
                                {updating === student.id ? "Updating..." : "Revoke"}
                              </button>
                            </>
                          ) : (
                            <button
                              onClick={() => handleApprove(student.id, true)}
                              disabled={updating === student.id}
                              className="px-2 py-1 text-xs font-medium text-green-700 bg-green-50 rounded hover:bg-green-100 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {updating === student.id ? "Updating..." : "Approve"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(student)}
                            disabled={deleting === student.id}
                            className="px-2 py-1 text-xs font-medium text-red-700 bg-red-50 rounded hover:bg-red-100 disabled:opacity-50 flex items-center gap-1"
                            title="Delete student"
                          >
                            <Trash2 className="w-3 h-3" />
                            {deleting === student.id ? "Deleting..." : "Delete"}
                          </button>
                        </DirectoryActions>}
          />;
        })}
      </UserDirectoryTable>

      <StudentExamsModal
        open={!!examsModalStudent}
        onClose={() => setExamsModalStudent(null)}
        student={examsModalStudent}
      />

      {paymentsModalStudent && (
        <StudentPaymentsModal
          studentId={paymentsModalStudent.id}
          studentName={paymentsModalStudent.name || paymentsModalStudent.email}
          open={!!paymentsModalStudent}
          onClose={() => setPaymentsModalStudent(null)}
          onChanged={() => {
            fetchStudents();
          }}
        />
      )}

      {coinModalStudent && (
        <ManualCoinModal
          open={!!coinModalStudent}
          studentId={coinModalStudent.id}
          studentName={coinModalStudent.name || coinModalStudent.email}
          initialBalance={coinModalStudent.coinBalance ?? 0}
          onClose={() => setCoinModalStudent(null)}
          onSuccess={(balance) => {
            setStudents((prev) =>
              prev.map((s) =>
                s.id === coinModalStudent.id ? { ...s, coinBalance: balance } : s
              )
            );
            setCoinModalStudent(null);
            setAlertModal({
              isOpen: true,
              title: "Coins added",
              message: `Balance updated to ${balance} coins.`,
              type: "success",
            });
          }}
        />
      )}

      {selectedStudent && <StudentAssignExamModal key={selectedStudent.id} student={selectedStudent} onClose={()=>setSelectedStudent(null)} onNotice={setAlertModal}/>}

      <EditAccountModal open={!!editUserId} userId={editUserId} branches={branches} onClose={()=>setEditUserId(null)} onSaved={fetchStudents}/>
      {confirmation}
      {/* Alert Modal */}
      <AlertModal
        isOpen={alertModal.isOpen}
        onClose={() => setAlertModal({ isOpen: false, title: "", message: "", type: "info" })}
        title={alertModal.title}
        message={alertModal.message}
        type={alertModal.type}
      />
    </div>
  );
}
