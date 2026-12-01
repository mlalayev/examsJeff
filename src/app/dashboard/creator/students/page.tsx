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
import { useStudentSubmittedExamIds } from "@/hooks/useStudentSubmittedExamIds";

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
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const {ask,confirmation}=useStudentConfirmation();
  const [selectedMonth,setSelectedMonth]=useState(bakuMonth());
  const [paymentFilter,setPaymentFilter]=useState("ALL");
  const [historyUnavailable,setHistoryUnavailable]=useState(false);
  const [filterApproved, setFilterApproved] = useState<boolean | null>(null);
  const [updating, setUpdating] = useState<string | null>(null);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [assignStep, setAssignStep] = useState(1);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedTrack, setSelectedTrack] = useState("");
  const [selectedExamId, setSelectedExamId] = useState("");
  const [assignData, setAssignData] = useState({
    examId: "",
  });
  const [assigning, setAssigning] = useState(false);
  const [jsonExams, setJsonExams] = useState<any[]>([]);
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

  const assignExamStepActive =
    showAssignModal && assignStep === 3 && !!selectedStudent;
  const { submittedExamIds, loading: submittedExamsLoading } =
    useStudentSubmittedExamIds(selectedStudent?.id ?? null, assignExamStepActive);

  useEffect(() => {
    // Optimize: fetch both in parallel
    Promise.all([fetchStudents(), fetchExams()]);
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

  const fetchExams = async () => {
    try {
      // OPTIMIZED: Remove JSON exams API call (legacy, not used anymore)
      const dbRes = await fetch("/api/admin/exams?isActive=true");
      if (dbRes.ok) {
        const dbData = await dbRes.json();
        setExams(dbData.exams || []);
      }
    } catch (error) {
      console.error("Error fetching exams:", error);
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

  const categories = [
    { id: "GENERAL_ENGLISH", name: "General English", tracks: ["A1", "A2", "B1", "B1+", "B2", "C1", "C2"] },
    { id: "IELTS", name: "IELTS" },
    { id: "TOEFL", name: "TOEFL" },
    { id: "SAT", name: "SAT" },
    { id: "KIDS", name: "Kids" },
    { id: "MATH", name: "Math" },
    { id: "PLACEMENT", name: "Placement Test", tracks: ["A1", "A2", "B1", "B1+", "B2"] },
  ];

  const openAssignModal = (student: Student) => {
    setSelectedStudent(student);
    setAssignStep(1);
    setSelectedCategory("");
    setSelectedTrack("");
    setSelectedExamId("");
    setAssignData({
      examId: "",
    });
    setShowAssignModal(true);
    document.body.style.overflow = 'hidden';
  };

  const closeAssignModal = () => {
    setShowAssignModal(false);
    setSelectedStudent(null);
    setAssignStep(1);
    setSelectedCategory("");
    setSelectedTrack("");
    setSelectedExamId("");
    setAssignData({
      examId: "",
    });
    document.body.style.overflow = 'unset';
  };

  const handleCategorySelect = (categoryId: string) => {
    setSelectedCategory(categoryId);
    setSelectedTrack("");
    setSelectedExamId("");
    const category = categories.find(c => c.id === categoryId);
    if (category?.tracks && category.tracks.length > 0) {
      setAssignStep(2);
    } else {
      setAssignStep(3);
    }
  };

  const handleTrackSelect = (track: string) => {
    setSelectedTrack(track);
    setSelectedExamId("");
    setAssignStep(3);
  };

  const handleExamSelect = (examId: string) => {
    setSelectedExamId(examId);
    setAssignData({ ...assignData, examId });
    setAssignStep(4); // Skip schedule step, go directly to confirm
  };

  const handleBack = () => {
    if (assignStep <= 1) return;
    if (assignStep === 2) {
      setSelectedCategory("");
      setSelectedTrack("");
      setAssignStep(1);
    } else if (assignStep === 3) {
      const category = categories.find(c => c.id === selectedCategory);
      setSelectedTrack("");
      setSelectedExamId("");
      if (category?.tracks && category.tracks.length > 0) {
        setAssignStep(2);
      } else {
        setSelectedCategory("");
        setAssignStep(1);
      }
    } else if (assignStep === 4) {
      setSelectedExamId("");
      setAssignStep(3);
    }
  };

  const handleAssignExam = async () => {
    if (!selectedStudent) return;
    if (!assignData.examId) {
      setAlertModal({ isOpen: true, title: "Validation Error", message: "Please select an exam", type: "error" });
      return;
    }

    setAssigning(true);
    try {
      const selectedExam = [...exams, ...jsonExams].find(e => e.id === assignData.examId);
      const isJsonExam = jsonExams.some(e => e.id === assignData.examId);
      const apiPath = isJsonExam ? "/api/bookings/json" : "/api/bookings";

      const response = await fetch(apiPath, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: selectedStudent.id,
          examId: assignData.examId,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        let errorMsg = data.error || "Failed to assign exam";
        setAlertModal({ isOpen: true, title: "Error", message: errorMsg, type: "error" });
        return;
      }

      const retakeNote =
        data.studentHasCompletedThisExamBefore === true
          ? "\n\nThis student had already submitted this exam before — this assignment is a new attempt (retake)."
          : "";

      setAlertModal({
        isOpen: true,
        title: "Success",
        message: `Exam assigned successfully to ${selectedStudent.name || selectedStudent.email}.${retakeNote}`,
        type: "success",
      });
      closeAssignModal();
    } catch (error) {
      console.error("Error assigning exam:", error);
      setAlertModal({ isOpen: true, title: "Error", message: "Failed to assign exam", type: "error" });
    } finally {
      setAssigning(false);
    }
  };

  const selectedCategoryData = categories.find(c => c.id === selectedCategory);
  const allExamsList = [...exams.map(e => ({ ...e, source: 'db' })), ...jsonExams.map(e => ({ ...e, source: 'json' }))];
  const filteredExams = allExamsList.filter(exam => {
    if (selectedCategory && exam.category !== selectedCategory) return false;
    if (selectedTrack && exam.track?.toUpperCase() !== selectedTrack) return false;
    return true;
  });
  const selectedExamData = filteredExams.find(e => e.id === selectedExamId);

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

      {/* Assign Exam Modal */}
      {showAssignModal && selectedStudent && (
        <div className="student-modal-overlay">
          <div className="student-modal-panel w-full max-w-2xl">
            {/* Header */}
            <div className="student-modal-header bg-slate-50">
              <div className="flex items-center gap-4">
                <div className="w-11 h-11 rounded-xl bg-[#303380]/10 flex items-center justify-center flex-shrink-0">
                  <BookOpen className="w-5 h-5 text-[#303380]" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">Assign Exam</h2>
                  <p className="text-sm text-gray-500 mt-0.5">
                    {selectedStudent.name || selectedStudent.email}
                  </p>
                </div>
              </div>
              <button
                onClick={closeAssignModal}
                className="p-2 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Progress - stepper line */}
            <div className="px-6 pt-3 pb-2 border-b border-gray-100">
              <div className="flex items-center justify-between gap-3 text-[11px] font-medium text-gray-500">
                {/* Step 1: Category */}
                <div className="flex flex-col items-center flex-1 min-w-0">
                  <div
                    className={`flex h-7 w-7 items-center justify-center rounded-full border text-[11px] ${
                      assignStep >= 1 ? 'bg-[#303380] border-[#303380] text-white' : 'border-gray-300 text-gray-500'
                    }`}
                  >
                    {assignStep > 1 ? '✓' : '1'}
                  </div>
                  <span className="mt-1">Category</span>
                </div>

                {/* Connector 1 */}
                <div
                  className={`h-px flex-1 ${
                    assignStep >= (selectedCategoryData?.tracks ? 2 : 3) ? 'bg-[#303380]' : 'bg-gray-200'
                  }`}
                />

                {/* Step 2: Level (only if tracks exist) */}
                {selectedCategoryData?.tracks && (
                  <>
                    <div className="flex flex-col items-center flex-1 min-w-0">
                      <div
                        className={`flex h-7 w-7 items-center justify-center rounded-full border text-[11px] ${
                          assignStep >= 2 ? 'bg-[#303380] border-[#303380] text-white' : 'border-gray-300 text-gray-500'
                        }`}
                      >
                        {assignStep > 2 ? '✓' : '2'}
                      </div>
                      <span className="mt-1">Level</span>
                    </div>
                    <div
                      className={`h-px flex-1 ${assignStep >= 3 ? 'bg-[#303380]' : 'bg-gray-200'}`}
                    />
                  </>
                )}

                {/* Step 3: Exam */}
                <div className="flex flex-col items-center flex-1 min-w-0">
                  <div
                    className={`flex h-7 w-7 items-center justify-center rounded-full border text-[11px] ${
                      assignStep >= 3 ? 'bg-[#303380] border-[#303380] text-white' : 'border-gray-300 text-gray-500'
                    }`}
                  >
                    {assignStep > 3 ? '✓' : selectedCategoryData?.tracks ? '3' : '2'}
                  </div>
                  <span className="mt-1">Exam</span>
                </div>

                {/* Connector 3 */}
                <div
                  className={`h-px flex-1 ${assignStep >= 4 ? 'bg-[#303380]' : 'bg-gray-200'}`}
                />

                {/* Step 4: Confirm */}
                <div className="flex flex-col items-center flex-1 min-w-0">
                  <div
                    className={`flex h-7 w-7 items-center justify-center rounded-full border text-[11px] ${
                      assignStep >= 4 ? 'bg-[#303380] border-[#303380] text-white' : 'border-gray-300 text-gray-500'
                    }`}
                  >
                    {selectedCategoryData?.tracks ? '4' : '3'}
                  </div>
                  <span className="mt-1">Confirm</span>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="px-6 py-6 min-h-[320px] overflow-y-auto flex-1">
              {assignStep === 1 && (
                <div>
                  <h3 className="text-base font-medium text-gray-900 mb-1">Select exam category</h3>
                  <p className="text-sm text-gray-500 mb-5">Choose the type of exam you want to assign</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {categories.map((category) => (
                      <button
                        key={category.id}
                        onClick={() => handleCategorySelect(category.id)}
                        className="p-4 rounded-xl border border-gray-200 bg-white hover:border-[#303380]/40 hover:bg-[#303380]/5 transition text-left group"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-gray-100 group-hover:bg-[#303380]/10 flex items-center justify-center flex-shrink-0 transition">
                            <BookOpen className="w-5 h-5 text-gray-600 group-hover:text-[#303380]" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <h4 className="font-medium text-sm text-gray-900">{category.name}</h4>
                            {category.tracks && (
                              <p className="text-xs text-gray-500 mt-0.5">{category.tracks.length} levels</p>
                            )}
                          </div>
                          <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-[#303380] flex-shrink-0" />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {assignStep === 2 && selectedCategoryData?.tracks && (
                <div>
                  <h3 className="text-base font-medium text-gray-900 mb-1">Select difficulty level</h3>
                  <p className="text-sm text-gray-500 mb-5">{selectedCategoryData.name} — choose the level</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                    {selectedCategoryData.tracks.map((track, index) => (
                      <button
                        key={track}
                        onClick={() => handleTrackSelect(track)}
                        className="p-3 rounded-xl border border-gray-200 bg-white hover:border-[#303380]/40 hover:bg-[#303380]/5 transition text-center font-medium text-sm text-gray-900"
                      >
                        {track}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {assignStep === 3 && (
                <div>
                  <h3 className="text-base font-medium text-gray-900 mb-1">Select exam</h3>
                  <div className="mb-5">
                    <p className="text-sm text-gray-500">
                      {selectedCategoryData?.name}
                      {selectedTrack && ` • ${selectedTrack}`}
                    </p>
                    {submittedExamsLoading && (
                      <p className="text-xs text-gray-400 mt-1">
                        Checking which exams this student already completed…
                      </p>
                    )}
                  </div>
                  {filteredExams.length === 0 ? (
                    <div className="text-center py-16 rounded-xl bg-gray-50">
                      <FileText className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                      <p className="text-gray-500 text-sm">No exams available for this category</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {filteredExams.map((exam) => {
                        const alreadySubmitted = submittedExamIds.has(exam.id);
                        return (
                          <button
                            key={exam.id}
                            type="button"
                            onClick={() => handleExamSelect(exam.id)}
                            className={`w-full text-left p-4 rounded-xl border transition group ${
                              alreadySubmitted
                                ? "border-emerald-200 bg-emerald-50/90 hover:bg-emerald-50 hover:border-emerald-300"
                                : "border-gray-200 bg-white hover:border-[#303380]/40 hover:bg-[#303380]/5"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-3 flex-1 min-w-0">
                                <div
                                  className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 transition ${
                                    alreadySubmitted
                                      ? "bg-emerald-100 group-hover:bg-emerald-100"
                                      : "bg-gray-100 group-hover:bg-[#303380]/10"
                                  }`}
                                >
                                  <FileText
                                    className={`w-4 h-4 ${
                                      alreadySubmitted
                                        ? "text-emerald-700"
                                        : "text-gray-600 group-hover:text-[#303380]"
                                    }`}
                                  />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <h4 className="font-medium text-sm text-gray-900 truncate">{exam.title}</h4>
                                  {exam.track && (
                                    <p className="text-xs text-gray-500 mt-0.5">Level: {exam.track}</p>
                                  )}
                                  {alreadySubmitted && (
                                    <p className="text-xs text-emerald-700/90 mt-1 font-medium">
                                      Student already submitted this exam
                                    </p>
                                  )}
                                </div>
                              </div>
                              {alreadySubmitted ? (
                                <Check
                                  className="w-5 h-5 text-emerald-600 flex-shrink-0"
                                  strokeWidth={2.5}
                                  aria-hidden
                                />
                              ) : (
                                <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-[#303380] flex-shrink-0" />
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {assignStep === 4 && (
                <div>
                  <h3 className="text-base font-medium text-gray-900 mb-1">Confirm assignment</h3>
                  <p className="text-sm text-gray-500 mb-5">Review before assigning</p>
                  <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-5 space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-white border border-gray-200 flex items-center justify-center flex-shrink-0">
                        <Users className="w-4 h-4 text-gray-600" />
                      </div>
                      <div>
                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Student</p>
                        <p className="text-sm font-medium text-gray-900">{selectedStudent.name || selectedStudent.email}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-white border border-gray-200 flex items-center justify-center flex-shrink-0">
                        <FileText className="w-4 h-4 text-gray-600" />
                      </div>
                      <div>
                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Exam</p>
                        <p className="text-sm font-medium text-gray-900 truncate">{selectedExamData?.title}</p>
                        {selectedExamData?.track && (
                          <p className="text-xs text-gray-500 mt-0.5">{selectedCategoryData?.name} • {selectedExamData.track}</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between gap-3">
              <button
                onClick={assignStep === 1 ? closeAssignModal : handleBack}
                className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition flex items-center gap-2"
                disabled={assigning}
              >
                <ChevronLeft className="w-4 h-4" />
                Back
              </button>
              <button
                onClick={handleAssignExam}
                disabled={assignStep !== 4 || assigning || !selectedExamId}
                className="px-5 py-2.5 text-sm font-medium text-white rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                style={{ backgroundColor: "#303380" }}
                onMouseEnter={(e) => {
                  if (!e.currentTarget.disabled) e.currentTarget.style.backgroundColor = "#252a6b";
                }}
                onMouseLeave={(e) => {
                  if (!e.currentTarget.disabled) e.currentTarget.style.backgroundColor = "#303380";
                }}
              >
                {assigning ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></div>
                    Assigning...
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-4 h-4" />
                    Assign Exam
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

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
