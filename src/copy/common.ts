/**
 * Shared action, status, and brand labels used across the launcher and web client.
 * Kept as a dependency-free `as const` dictionary for straightforward 1:1 key extraction.
 */
export const COMMON_COPY = {
  actions: {
    close: "닫기",
    cancel: "취소",
    confirm: "확인",
    save: "저장",
    delete: "삭제",
    retry: "다시 시도",
    reload: "다시 불러오기",
    copy: "복사",
    copied: "복사됨",
    back: "뒤로가기",
    more: "더보기",
    openBrowser: "외부 브라우저로 열기",
    later: "나중에 하기",
    goHome: "홈으로",
    refresh: "새로고침",
  },
  status: {
    loading: "불러오는 중...",
    processing: "처리 중...",
    online: "온라인",
    offline: "오프라인",
    unknown: "상태 미확인",
    checking: "상태 확인 중...",
    completed: "완료됨",
    running: "실행 중",
  },
  brand: {
    name: "szz",
    koreanName: "새짹짹",
  },
} as const;
