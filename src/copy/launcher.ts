import type { InstanceLifecycleStatus, LaunchStep } from "../types/launcher";
import { normalizeStatus } from "../types/launcher";

export const LAUNCH_STEP_LABELS = [
  { num: 1, label: "인스턴스" },
  { num: 2, label: "런타임" },
  { num: 3, label: "모드" },
  { num: 4, label: "에셋" },
  { num: 5, label: "클래스패스" },
  { num: 6, label: "준비 완료" },
] as const;

export const STEP_TITLES: Record<LaunchStep, string> = {
  preparingInstance: "인스턴스 폴더 준비 중",
  checkingJavaRuntime: "격리된 Java 런타임 확인 중",
  syncingMods: "모드 파일 동기화 중",
  assemblingClasspath: "라이브러리 및 에셋 구성 중",
  spawningClient: "마인크래프트 클라이언트 실행 중",
  complete: "실행 준비 완료",
};

export function getPipelineTitleByStatus(status: InstanceLifecycleStatus): string {
  const norm = normalizeStatus(status);
  if (norm === "Installing") {
    return "사전 동기화 파이프라인";
  }
  if (norm === "Updating") {
    return "증분 업데이트 파이프라인";
  }
  return "클라이언트 실행 파이프라인";
}

export function getPrimaryActionLabel(params: {
  canManageLocal: boolean;
  status: InstanceLifecycleStatus;
  isOperating: boolean;
}): string {
  if (!params.canManageLocal) {
    return params.isOperating ? "szz 런처 연결 확인 중..." : "플레이";
  }
  const norm = normalizeStatus(params.status);
  if (norm === "NotInstalled" || norm === "Installing") {
    return params.isOperating || norm === "Installing" ? "설치 진행 중..." : "설치";
  }
  if (norm === "UpdateAvailable" || norm === "Updating") {
    return params.isOperating || norm === "Updating" ? "업데이트 진행 중..." : "업데이트";
  }
  if (norm === "Running") {
    return "실행 중";
  }
  return params.isOperating ? "실행 준비 중..." : "접속하기";
}

export const LAUNCHER_COPY = {
  progressBar: {
    completedTitle: "완료됨",
    completedMessage: "동기화가 완료되었습니다.",
    defaultMessage: "실행 준비를 진행하고 있습니다...",
    defaultStepTitle: "처리 중",
    stepTitle: (stepNumber: number, totalSteps: number, stepTitle: string): string =>
      `${stepNumber}/${totalSteps}단계: ${stepTitle}`,
  },
  sidebar: {
    home: "홈",
    download: "런처 다운로드",
    studio: "스튜디오",
    offlineMode: "오프라인 캐시 모드",
    offlineModeTooltip:
      "서버 목록을 불러올 수 없어 로컬에 저장된 오프라인 캐시를 사용 중입니다.",
    libraryAriaLabel: "서버 라이브러리",
    updateAvailable: "업데이트 가능",
    switchToLatteTheme: "밝은 테마로 전환",
    switchToDarkTheme: "어두운 테마로 전환",
    themeToggle: "테마 전환",
    login: "로그인",
    settings: "환경설정",
    settingsSubtitle: "Java · 테마 · 저장공간",
  },
  home: {
    emptyTitle: "현재 등록된 서버가 없습니다.",
    emptySubtitle:
      "잠시 후 다시 확인하거나 좌측 라이브러리에서 설치된 서버를 선택해 주세요.",
  },
  detail: {
    loading: "서버 정보를 불러오는 중입니다...",
    notFound: "요청한 서버를 찾을 수 없습니다.",
    backAriaLabel: "뒤로가기",
    backTitle: "홈으로 돌아가기",
    liveStatus: {
      pinging: "상태 확인 중...",
      online: "온라인",
      offline: "오프라인",
      unknown: "상태 미확인",
      playerCountOnly: (count: number): string => `${count}명`,
      playerCountWithMax: (online: number, max: number): string => `${online}/${max}`,
    },
    offlineInlineNotice:
      "현재 서버가 오프라인이거나 응답하지 않을 수 있습니다. 실행 시 연결 상태를 확인한 뒤 접속을 시도합니다.",
    whitelistApplyCta: "화이트리스트 신청",
    whitelistUnavailableCta: "신청 링크 준비 중",
    whitelistUnavailableNotice:
      "화이트리스트 서버이지만 유효한 화이트리스트 신청 링크가 등록되지 않아 접속이 비활성화되었습니다.",
    previewBanner:
      "현재 플레이어 시점 미리보기 중입니다. 변경사항은 저장·공개 전환 전까지 외부에 반영되지 않습니다.",
    previewBackToEditor: "편집으로 돌아가기",
    previewPlayDisabledNotice:
      "미리보기 화면에서는 실제 게임 실행 및 szz:// 딥링크가 호출되지 않습니다.",
    moreAriaLabel: "더보기",
    sharePage: "페이지 공유",
    shareCopied: "링크 복사됨",
    uninstallInstance: "인스턴스 삭제",
    externalLinks: {
      discord: "디스코드",
      website: "웹사이트",
    },
    unverifiedWarning: {
      title: "미검증 외부 모드 보안 경고",
      confirmLabel: (action: "install" | "update"): string =>
        action === "update" ? "신뢰하고 업데이트 진행" : "신뢰하고 설치 진행",
      description: (customModCount: number): string =>
        `이 서버에는 공식 저장소에서 검증되지 않은 외부 모드 ${customModCount}개가 포함되어 있습니다. 신뢰할 수 있는 서버 운영자가 배포한 경우에만 설치를 진행해 주세요.`,
      sourceLabel: (source: string): string => `출처: ${source}`,
    },
    offlineWarning: {
      title: "서버 오프라인 경고",
      confirmLabel: "무시하고 실행",
      statusNotice: (serverName: string): string =>
        `${serverName} 서버가 현재 오프라인 상태로 확인되었습니다.`,
      detailNotice:
        "방화벽 설정이나 일시적인 응답 지연으로 오프라인으로 표시될 수 있습니다. 계속 게임을 실행해 접속을 시도하시겠습니까?",
    },
    externalLinkWarning: {
      title: "외부 링크 이동 경고",
      confirmLabel: "외부 브라우저로 열기",
      description: "신뢰할 수 있는 공식 커뮤니티 또는 웹사이트인지 확인한 뒤 이동해 주세요.",
      hostLabel: "이동 대상 호스트",
    },
    updateRequiredBeforeLaunch:
      "최신 버전의 서버 매니페스트가 있습니다. 게임을 실행하기 전에 먼저 업데이트를 완료해 주세요.",
    missingManifestForUpdate: (serverName: string): string =>
      `'${serverName}' 서버의 최신 매니페스트 정보가 없어 업데이트할 수 없습니다.`,
  },
  installModal: {
    defaultServerName: "마인크래프트 서버",
    title: "데스크톱 런처가 감지되지 않았습니다",
    subtitle: "원클릭 실행을 위해 szz 런처가 필요합니다",
    targetServerLabel: "플레이 대상 서버",
    description:
      "웹 브라우저에서는 게임과 Java 런타임을 직접 실행할 수 없습니다. szz 데스크톱 런처를 설치하면 클릭 한 번으로 모드와 런타임이 자동으로 준비됩니다.",
    features: {
      quickPlayTitle: "원클릭 서버 직행",
      quickPlayDesc: "모드팩 압축 해제 없이 바로 서버 로비로 입장합니다.",
      javaIsolationTitle: "Java 자동 격리",
      javaIsolationDesc: "필요한 Java 버전을 자동으로 내려받아 안전하게 격리 실행합니다.",
      storageDedupeTitle: "디스크 공간 절약",
      storageDedupeDesc: "중복되는 모드 파일을 공유해 저장 공간 낭비를 줄입니다.",
    },
    downloadCta: "szz 런처 다운로드",
  },
  upgradeModal: {
    defaultMinVersion: "최신 버전",
    bannerTitle: "런처 업데이트 필요",
    bannerAction: "업데이트",
    bannerSummary: (currentVersion: string, minVersionLabel: string): string =>
      `현재 버전 v${currentVersion} (최소 지원 버전 ${minVersionLabel}). 기설치 서버 실행은 가능하지만 신규 설치와 업데이트는 런처 업데이트 후 이용할 수 있습니다.`,
    title: "런처 업데이트가 필요합니다",
    subtitle: "현재 버전으로는 신규 설치 및 업데이트를 진행할 수 없습니다",
    currentVersionLabel: "현재 런처 버전",
    minVersionLabel: "최소 지원 버전",
    downloadCta: "다운로드 페이지 열기",
    openBrowserErrorTitle: (errorMessage: string): string =>
      `브라우저를 자동으로 열지 못했습니다 (${errorMessage})`,
    manualDownloadGuide: "아래 주소로 직접 이동해 최신 런처를 다운로드해 주세요.",
  },
  uninstallConfirmTitle: "인스턴스 삭제",
  uninstallConfirmBody: (serverName: string): string =>
    `'${serverName}' 인스턴스를 삭제하시겠습니까? 다른 인스턴스에서 사용하지 않는 모드 파일은 자동으로 정리됩니다.`,
  uninstallRunningWarning: (serverName: string): string =>
    `'${serverName}' 인스턴스가 현재 실행 중입니다. 삭제하려면 먼저 게임을 종료해 주세요.`,
} as const;
