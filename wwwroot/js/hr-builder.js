// ============================================================
// HR DASHBOARD - ADVANCED COURSE BUILDER & DOCUMENT LIBRARY JS
// ============================================================

// Global variables for HR Builder
let hrDocumentLibraryData = { courses: [], modules: [], lessons: [], exams: [], questions: [] };
let hrCurrentLibraryTab = 'modules';
let hrLastGeneratedQuestions = [];
let hrIsLessonVideoDeleted = false;
let hrAllQuestionPoolData = [];
let hrCurrentQuestionTypeFilter = 'all';
let hrCurrentContentCourseId = null;
let hrCurrentModuleId = null;
let hrCurrentCourseContentParams = { modules: [], exams: [] };
let hrBuilderActiveExamQuestions = [];
let hrBuilderExamId = null;
let hrLoadedExamsList = [];
let hrExamDragData = null;
let hrDragData = null;
let hrLoadedDepartmentsList = [];
let hrCurrentPreviewModuleId = null;
let hrCurrentPreviewCourseId = null;

// Helper functions

