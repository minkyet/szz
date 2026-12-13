import type { LauncherBehaviorOnLaunch } from "../types/settings";
import type { ThemeMode } from "../types/theme";

export type SettingsTab = "game" | "java" | "storage" | "launcher" | "system";
export type StorageCategoryKey = "mods" | "runtimes" | "assets" | "libraries";

export const SETTINGS_TABS: Record<SettingsTab, string> = {
  game: "게임",
  java: "자바 및 메모리",
  storage: "저장 공간",
  launcher: "런처 동작",
  system: "시스템 정보",
};

export const SETTINGS_COPY = {
  header: {
    title: "런처 환경설정",
    subtitle: "모든 마인크래프트 서버에 공통 적용되는 화면, 메모리, 저장 공간을 관리합니다.",
  },
  feedback: {
    saved: "환경설정이 안전하게 저장되었습니다.",
    reset: "모든 설정이 기본값으로 초기화되었습니다.",
    cleaned: (formattedSize: string): string =>
      `${formattedSize}의 저장 공간이 성공적으로 확보되었습니다.`,
    unsavedDirty: "저장하지 않은 변경사항이 있습니다.",
    unsavedCloseBlocked:
      "저장하지 않은 변경사항이 있어 창을 닫을 수 없습니다. 설정 저장 또는 되돌리기를 먼저 선택해 주세요.",
  },
  footer: {
    discardChanges: "되돌리기",
    saveChanges: "설정 저장",
    resetToDefaults: "기본값으로 초기화",
  },
  game: {
    resolutionTitle: "게임 창 해상도",
    resolutionDescription:
      "창 모드로 게임을 실행할 때 사용할 기본 가로·세로 해상도를 지정합니다.",
    widthLabel: "가로",
    heightLabel: "세로",
    resolutionPresets: [
      { label: "1280×720", width: 1280, height: 720 },
      { label: "1600×900", width: 1600, height: 900 },
      { label: "1920×1080", width: 1920, height: 1080 },
      { label: "2560×1440", width: 2560, height: 1440 },
    ] as const,
    fullscreenTitle: "전체화면으로 실행",
    fullscreenDescription: "게임이 시작될 때 자동으로 모니터 전체화면 모드로 전환합니다.",
    autoConnectTitle: "서버 자동 접속",
    autoConnectDescription:
      "활성화하면 타이틀 메뉴를 건너뛰고 선택한 서버로 바로 접속합니다. 리소스팩이나 키 설정을 먼저 바꾸려면 비활성화하세요.",
  },
  java: {
    memoryTitle: "최대 힙 메모리 할당",
    memoryDescription:
      "대형 모드팩을 안정적으로 실행하려면 4.0GB~6.0GB 할당을 권장합니다.",
    memoryRangeMin: "최소 1.0 GB",
    memoryRangeRecommended: "권장 4.0 GB ~ 6.0 GB",
    memoryRangeMax: (maxGb: string): string => `최대 ${maxGb} GB`,
    memoryRatioLabel: "시스템 메모리 대비 할당 비율",
    memoryRatioSummary: (totalGb: string, percent: number, availableGb: string): string =>
      `전체 ${totalGb} GB 중 ${percent}% 할당 (사용 가능 ${availableGb} GB)`,
    memoryHighWarning:
      "시스템 전체 메모리의 70%를 초과해 할당하면 운영체제와 다른 앱이 느려질 수 있습니다.",
    runtimePathTitle: "격리된 Java 런타임 경로",
    runtimePathDescription:
      "필요한 Java 런타임은 시스템 환경 변수를 건드리지 않고 ~/.szz/runtimes/ 경로에 자동으로 격리 설치됩니다.",
    jvmArgsTitle: "추가 JVM 실행 인자",
    jvmArgsDescription:
      "가비지 컬렉터 설정 등 고급 사용자를 위한 추가 플래그를 공백으로 구분해 입력합니다.",
    jvmArgsPlaceholder: "예: -XX:+UseG1GC -XX:MaxGCPauseMillis=50",
  },
  storage: {
    runningInstanceWarning: (instanceName?: string | null): string =>
      instanceName
        ? `게임 클라이언트(${instanceName})가 실행 중입니다. 저장소를 정리하려면 먼저 게임을 종료해 주세요.`
        : "게임 클라이언트가 실행 중입니다. 저장소를 정리하려면 먼저 게임을 종료해 주세요.",
    totalUsageLabel: "szz 런처 총 디스크 사용량",
    recalculateTooltip: "용량 다시 계산",
    reclaimableSummary: (formattedSize: string): string =>
      `어떤 서버에서도 사용하지 않는 리소스 ${formattedSize}를 안전하게 정리할 수 있습니다.`,
    cleanSelectedButton: (formattedSize: string): string =>
      `선택 캐시 비우기 (${formattedSize})`,
    emptyReclaimable:
      "정리할 수 있는 미사용 리소스가 없습니다. 모든 캐시가 이미 최적 상태입니다.",
    loadRetryHint: "저장 공간 사용량을 불러오지 못했습니다. 다시 시도해 주세요.",
    instancesLegend: (formattedSize: string): string => `인스턴스 (${formattedSize})`,
    categories: {
      mods: {
        title: "모드 저장소",
        path: "~/.szz/store/",
        legendLabel: (formattedSize: string): string => `모드 (${formattedSize})`,
        itemSummary: (count: number, formattedSize: string): string =>
          `총 ${count}개 모드 (${formattedSize})`,
        reclaimSummary: (count: number): string => `고아 모드 ${count}개`,
      },
      runtimes: {
        title: "Java 런타임",
        path: "~/.szz/runtimes/",
        legendLabel: (formattedSize: string): string => `Java 런타임 (${formattedSize})`,
        itemSummary: (count: number, formattedSize: string): string =>
          `총 ${count}개 버전 (${formattedSize})`,
        reclaimSummary: (count: number): string => `미사용 ${count}개 버전`,
      },
      assets: {
        title: "게임 에셋",
        path: "~/.szz/assets/",
        legendLabel: (formattedSize: string): string => `에셋 (${formattedSize})`,
        itemSummary: (count: number, formattedSize: string): string =>
          `총 ${count}개 파일 (${formattedSize})`,
        reclaimSummary: (count: number): string => `고아 파일 ${count}개`,
      },
      libraries: {
        title: "라이브러리",
        path: "~/.szz/libraries/",
        legendLabel: (formattedSize: string): string => `라이브러리 (${formattedSize})`,
        itemSummary: (count: number, formattedSize: string): string =>
          `총 ${count}개 파일 (${formattedSize})`,
        reclaimSummary: (count: number): string => `정리 가능 ${count}개`,
      },
    } satisfies Record<
      StorageCategoryKey,
      {
        title: string;
        path: string;
        legendLabel: (formattedSize: string) => string;
        itemSummary: (count: number, formattedSize: string) => string;
        reclaimSummary: (count: number) => string;
      }
    >,
    cleanConfirmTitle: "선택한 캐시 정리",
    cleanConfirmBody: (formattedSize: string): string =>
      `선택한 미사용 리소스 ${formattedSize}를 디스크에서 영구 삭제하시겠습니까? 현재 설치된 서버에서 사용 중인 파일은 삭제되지 않습니다.`,
    cleanConfirmAction: "영구 삭제",
  },
  launcher: {
    behaviorTitle: "게임 실행 시 런처 창 동작",
    behaviorDescription:
      "마인크래프트가 시작될 때 데스크톱 런처 창의 상태를 어떻게 유지할지 선택합니다.",
    behaviorOptions: {
      keep_open: {
        title: "런처 창 계속 유지",
        description: "실시간 상태 확인과 관리를 위해 런처 창을 열어 둡니다.",
      },
      minimize: {
        title: "작업 표시줄로 최소화",
        description: "게임 중에는 창을 최소화하고, 게임 종료 시 자동으로 복원합니다.",
      },
      close: {
        title: "런처 즉시 종료",
        description: "시스템 메모리를 아끼기 위해 게임을 실행한 뒤 런처를 닫습니다.",
      },
    } satisfies Record<LauncherBehaviorOnLaunch, { title: string; description: string }>,
    themeTitle: "화면 테마",
    themeDescription: "밝은 화면과 어두운 화면 중 원하는 테마를 선택합니다.",
    themes: {
      latte: {
        title: "말차 라떼",
        description: "부드러운 밝은 화면",
      },
      dark: {
        title: "말차 다크",
        description: "눈이 편한 어두운 화면",
      },
    } satisfies Record<ThemeMode, { title: string; description: string }>,
  },
  system: {
    appTitle: "szz 데스크톱 런처",
    appSubtitle: "마인크래프트 모드 서버 전용 네이티브 런처",
    versionLabel: "v0.2.0",
    architectureLabel: "코어 엔진",
    architectureValue: "szz-core + Tauri v2",
    hostMemoryLabel: "호스트 물리 메모리",
    hostMemoryValue: (totalGb: string, availableGb: string): string =>
      `전체 ${totalGb} GB (사용 가능 ${availableGb} GB)`,
    storageMethodLabel: "모드 저장 방식",
    storageMethodValue: "해시 기반 중앙 저장소 및 하드링크",
    javaProvisioningLabel: "Java 런타임 관리",
    javaProvisioningValue: "Adoptium Temurin 자동 격리",
  },
} as const;
