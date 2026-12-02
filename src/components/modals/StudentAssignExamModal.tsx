"use client";
import {useEffect,useState} from "react";
import {Users,BookOpen,X,ChevronRight,ChevronLeft,Target,FileText,CheckCircle,Check} from "lucide-react";
import {useStudentSubmittedExamIds} from "@/hooks/useStudentSubmittedExamIds";
type Notice = {isOpen:boolean;title:string;message:string;type?:"success"|"error"|"warning"|"info"};
type Exam = {id:string;title:string;category:string;track?:string;isActive:boolean};
export default function StudentAssignExamModal({student:selectedStudent,onClose,onNotice:setAlertModal}:{student:{id:string;name:string|null;email:string};onClose:()=>void;onNotice:(notice:Notice)=>void}) {
  const [exams,setExams] = useState<Exam[]>([]);
  const [assignStep, setAssignStep] = useState(1);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedTrack, setSelectedTrack] = useState("");
  const [selectedExamId, setSelectedExamId] = useState("");
  const [assignData, setAssignData] = useState({
    examId: "",
  });
  const [assigning, setAssigning] = useState(false);
  const jsonExams: Exam[] = [];
  const {submittedExamIds,loading:submittedExamsLoading}=useStudentSubmittedExamIds(selectedStudent.id,assignStep===3);
  useEffect(()=>{const previous=document.body.style.overflow;document.body.style.overflow="hidden";fetchExams();return()=>{document.body.style.overflow=previous};},[]);
  const fetchExams = async () => {
    try {
      // OPTIMIZED: Remove JSON exams API call (legacy, not used anymore)
      const dbRes = await fetch("/api/admin/exams?isActive=true");
      if (dbRes.ok) {
        const dbData = await dbRes.json();
        setExams(dbData.exams || []);
      } else { throw new Error("Failed to load exams"); }
    } catch (error) {
      setAlertModal({isOpen:true,title:"Error",message:"Failed to load exams. Close and try again.",type:"error"});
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

  const closeAssignModal = () => { if (!assigning) onClose(); };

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
      onClose();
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

  return (<>
      {(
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
</>);
}
