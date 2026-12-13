import type { AccountType } from "../types/auth";

export const AUTH_COPY = {
  loginModal: {
    title: "Microsoft 계정으로 로그인",
    subtitle: "Minecraft Java Edition 계정을 연결합니다",
    tabs: {
      loopback: "브라우저 로그인",
      devicecode: "기기 코드 로그인",
    },
    loopback: {
      description:
        "기본 웹 브라우저에서 Microsoft 공식 로그인 페이지를 엽니다. 로그인을 완료하면 런처로 자동으로 돌아옵니다.",
      startButton: "브라우저로 로그인 열기",
      waitingTitle: "로그인 확인 중...",
      waitingDescription:
        "열린 브라우저 창에서 로그인을 완료해 주세요. 인증이 끝나면 자동으로 연결됩니다.",
    },
    deviceCode: {
      requesting: "Microsoft 기기 인증 코드를 요청하는 중입니다...",
      verificationHostLabel: "microsoft.com/link",
      steps: [
        "브라우저에서 microsoft.com/link 주소로 이동하세요.",
        "아래의 8자리 인증 코드를 입력하고 Microsoft 계정으로 로그인하세요.",
        "브라우저에서 인증을 완료하면 이 창에서 자동으로 로그인이 완료됩니다.",
      ] as const,
      copyCode: "코드 복사",
      copiedCode: "복사됨",
      reissueCode: "인증 코드 다시 받기",
      openVerificationPage: "브라우저에서 인증 페이지 열기",
      pollingStatus: "브라우저에서 로그인 완료를 기다리는 중입니다...",
    },
  },
  header: {
    manageAccountsLabel: "계정 관리",
    offlinePlayerName: "오프라인 플레이어",
    accountSubtitle: "계정",
    accountTypeBadge: (accountType: AccountType): string =>
      accountType === "microsoft" ? "Microsoft" : "개발자",
  },
  dropdown: {
    accountCountLabel: (count: number): string => `계정 (${count})`,
    emptyState: "등록된 계정이 없습니다.",
    accountTypeLabel: (accountType: AccountType): string =>
      accountType === "microsoft" ? "Microsoft 계정" : "개발자 오프라인 계정",
    activeLabel: "사용 중",
    signIn: "로그인",
    signOut: "로그아웃",
    switchAccount: "계정 전환",
    removeAccount: "계정 삭제",
    removeAccountTooltip: (username: string): string => `${username} 계정 삭제`,
    removeAccountTitle: "계정 삭제",
    removeAccountConfirmBody: (username: string): string =>
      `'${username}' 계정을 런처에서 삭제하시겠습니까?`,
    addMicrosoftAccount: "Microsoft 계정 추가",
    addDevAccount: "개발자 오프라인 계정 추가",
    devUsernamePlaceholder: "개발자 닉네임 입력",
    createDevAccount: "추가",
  },
  webLoginNotice: {
    title: "웹 로그인 안내",
    body: "웹 브라우저 로그인과 라이브러리 동기화 기능은 다음 업데이트에서 제공될 예정입니다.",
  },
} as const;
