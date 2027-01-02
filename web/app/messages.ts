// The website's own text. Vulkan terms and the terms of CONTEXT.md stay English in every language.
import type { Locale } from "@lgbg/content";

const vi = {
  milestone: "Milestone A: tam giác đầu tiên",
  milestoneIntro: "Đi qua từng Lesson theo thứ tự. Đến cuối chặng, chương trình Vulkan của bạn vẽ được tam giác đầu tiên.",
  goal: "Đích: tam giác đầu tiên do chính bạn vẽ",
  lessonList: "Con đường học",
  position: (index: number, count: number) => `Lesson ${index} trên ${count}`,
  previousLesson: "Lesson trước",
  nextLesson: "Lesson sau",
  language: "Ngôn ngữ",
  notFound: "Không tìm thấy Lesson",
  notTranslated: "",
  vietnameseOnly: "",
  correct: "Đúng.",
  incorrect: "Chưa đúng.",
  running: "Đang Run…",
  editableRegion: (id: string) => `Vùng được sửa: ${id}`,
  files: "File",
  errorCount: (count: number) => `${count} lỗi`,
  reset: "Đặt lại code",
  resetQuestion: "Code bạn đã viết cho Challenge này sẽ mất, và Starter Code hiện lại từ đầu.",
  resetConfirm: "Xóa code của tôi",
  cancel: "Giữ lại",
  place: (file: string, line: number) => `${file}, dòng ${line}`,
  passed: "Đạt",
  notPassed: "Chưa đạt",
  status: {
    passed: "Đạt",
    failed: "Chưa đạt",
    shader_error: "Chưa đạt: lỗi shader",
    compile_error: "Chưa đạt: lỗi biên dịch",
    timeout: "Chưa đạt: chạy quá thời gian",
    out_of_memory: "Chưa đạt: dùng quá bộ nhớ",
    system_error: "Hệ thống gặp lỗi",
  },
  explanation: {
    timeout:
      "Run bị dừng vì chạy quá lâu. Nguyên nhân thường gặp: vòng lặp không kết thúc trong C++ hoặc shader, hoặc chờ một fence không bao giờ được signal.",
    out_of_memory:
      "Run bị dừng vì dùng quá 1 GB bộ nhớ. Hãy xem lại kích thước buffer và image, và những chỗ cấp phát bộ nhớ trong vòng lặp.",
    system_error: "Lỗi này không phải do code của bạn. Hãy thử Run lại.",
  } as { [status: string]: string | undefined },
  criterion: {
    image: "Ảnh khớp ảnh mẫu",
    validation: "Không có lỗi validation",
    exit: "Chương trình kết thúc bình thường",
  } as { [id: string]: string | undefined },
  notValidated: "Chưa kiểm tra được validation vì không có lệnh Vulkan nào chạy trọn vẹn.",
  result: "Kết quả",
  resultImage: "Ảnh kết quả của Run",
  sampleImage: "Ảnh mẫu",
  codeErrors: "Lỗi trong code",
  validationErrors: "Lỗi validation",
  log: {
    shader: "Log biên dịch shader",
    compile: "Log biên dịch C++",
    run: "Log chương trình in ra",
  } as { [step: string]: string | undefined },
};

export type Messages = typeof vi;

const en: Messages = {
  milestone: "Milestone A: the first triangle",
  milestoneIntro: "Take the Lessons in order. By the end, your Vulkan program draws its first triangle.",
  goal: "Goal: the first triangle, drawn by you",
  lessonList: "Learning path",
  position: (index, count) => `Lesson ${index} of ${count}`,
  previousLesson: "Previous Lesson",
  nextLesson: "Next Lesson",
  language: "Language",
  notFound: "Lesson not found",
  notTranslated: "This Lesson has not been translated yet, so you are reading the Vietnamese version.",
  vietnameseOnly: "In Vietnamese",
  correct: "Correct.",
  incorrect: "Not quite.",
  running: "Running…",
  editableRegion: (id) => `Editable region: ${id}`,
  files: "Files",
  errorCount: (count) => `${count} ${count === 1 ? "error" : "errors"}`,
  reset: "Reset code",
  resetQuestion: "The code you wrote for this Challenge will be lost, and you start again from the Starter Code.",
  resetConfirm: "Discard my code",
  cancel: "Keep it",
  place: (file, line) => `${file}, line ${line}`,
  passed: "Passed",
  notPassed: "Not passed yet",
  status: {
    passed: "Passed",
    failed: "Not passed yet",
    shader_error: "Not passed yet: shader error",
    compile_error: "Not passed yet: compile error",
    timeout: "Not passed yet: took too long",
    out_of_memory: "Not passed yet: used too much memory",
    system_error: "The system failed",
  },
  explanation: {
    timeout:
      "The Run was stopped because it took too long. Common causes: a loop that never ends in C++ or in a shader, or waiting for a fence that is never signaled.",
    out_of_memory:
      "The Run was stopped because it used more than 1 GB of memory. Check the sizes of your buffers and images, and any memory allocated inside a loop.",
    system_error: "Your code did not cause this. Please Run it again.",
  },
  criterion: {
    image: "The image matches the sample image",
    validation: "No validation errors",
    exit: "The program ends normally",
  },
  notValidated: "Validation could not be checked because no Vulkan call ran to completion.",
  result: "Result",
  resultImage: "Image from the Run",
  sampleImage: "Sample image",
  codeErrors: "Errors in the code",
  validationErrors: "Validation errors",
  log: {
    shader: "Shader compiler log",
    compile: "C++ compiler log",
    run: "Program output",
  },
};

export const MESSAGES: Record<Locale, Messages> = { vi, en };
