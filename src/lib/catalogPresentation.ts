import type { InstalledInstanceInfo, ServerCatalogItem } from "../types/launcher";

interface PresentationPreset {
  tagline?: string;
  tags: string[];
  featured: boolean;
  livePlayers: number;
  maxPlayers: number;
  serverStatus: "online" | "offline" | "unknown";
  iconUrl?: string | null;
  bannerUrl?: string | null;
  discordUrl?: string | null;
  websiteUrl?: string | null;
  descriptionMd: string;
}

const PRESENTATION_PRESETS: Record<string, PresentationPreset> = {
  "cobblemon-1-21-1": {
    tagline: "커스텀 포켓몬, 체육관 배지, 퀘스트가 어우러진 코블몬 어드벤처 서버",
    tags: ["pokemon", "rpg", "survival"],
    featured: true,
    livePlayers: 142,
    maxPlayers: 200,
    serverStatus: "online",
    iconUrl: null,
    bannerUrl: null,
    discordUrl: "https://discord.gg/szz-cobblemon",
    websiteUrl: "https://szz.nz",
    descriptionMd: [
      "# 코블몬 한국 커뮤니티 서버",
      "",
      "넓은 오픈 월드에서 800종 이상의 포켓몬을 포획하고 트레이너 배틀에 도전해 보세요.",
      "",
      "## 주요 즐길 거리",
      "- **시즌 체육관 리그**: 매주 열리는 관장 도전과 랭크 대전",
      "- **생활 & 건축 마을**: 보호 구역 설정 및 유저 상점 운영",
      "- **자동 모드팩 동기화**: 별도 수동 설치 없이 접속하기 한 번으로 바로 시작",
      "",
      "## 기본 안내",
      "| 항목 | 안내 |",
      "| :--- | :--- |",
      "| 초기화 주기 | 장기 시즌제 운영 |",
      "| PvP 규칙 | 배틀 신청·허용 구역만 가능 |",
    ].join("\n"),
  },
  "skyfactory-4-1-12-2": {
    tagline: "단 하나의 나무에서 시작하는 기술 자동화와 차원 개척 스카이블록",
    tags: ["skyblock", "tech"],
    featured: false,
    livePlayers: 64,
    maxPlayers: 120,
    serverStatus: "online",
    iconUrl: null,
    bannerUrl: null,
    discordUrl: "https://discord.gg/szz-skyfactory",
    websiteUrl: null,
    descriptionMd: [
      "# SkyFactory 4 멀티플레이",
      "",
      "자원 나무와 자동화 기계를 발전시키며 프레스티지 트리를 해금하는 협동 스카이블록입니다.",
      "",
      "- 친구 초대 **파티 섬 공유** 지원",
      "- 공허 추락 방지 및 초보자 퀘스트북 내장",
    ].join("\n"),
  },
  "hypixel-26-2": {
    tagline: "최적화된 모던 클라이언트로 즐기는 대규모 미니게임 & 스카이블록 허브",
    tags: ["minigames", "pvp", "skyblock"],
    featured: false,
    livePlayers: 89,
    maxPlayers: 150,
    serverStatus: "online",
    iconUrl: null,
    bannerUrl: null,
    discordUrl: null,
    websiteUrl: "https://hypixel.net",
    descriptionMd: [
      "# Hypixel Modern Hub",
      "",
      "최적화 프리셋이 적용된 환경에서 베드워즈·스카이워즈·스카이블록을 쾌적하게 플레이하세요.",
      "",
      "> 안정적인 프레임을 위해 그래픽 프리셋과 한국어 채팅 환경이 미리 준비되어 있습니다.",
    ].join("\n"),
  },
  "hypixel-1-8-9": {
    tagline: "클래식 1.8.9 PvP 감성과 빠른 매칭을 위한 바닐라 호환 프로필",
    tags: ["pvp", "vanilla", "minigames"],
    featured: false,
    livePlayers: 31,
    maxPlayers: 100,
    serverStatus: "online",
    iconUrl: null,
    bannerUrl: null,
    discordUrl: null,
    websiteUrl: "https://hypixel.net",
    descriptionMd: [
      "# Hypixel Classic 1.8.9",
      "",
      "구버전 전투 판정을 선호하는 플레이어를 위한 가벼운 바닐라 프로필입니다.",
    ].join("\n"),
  },
  "szz-test-fabric": {
    tagline: "야생 탐험과 건축에 집중한 가벼운 커뮤니티 생존 서버",
    tags: ["survival", "vanilla"],
    featured: false,
    livePlayers: 18,
    maxPlayers: 60,
    serverStatus: "online",
    iconUrl: null,
    bannerUrl: null,
    discordUrl: "https://discord.gg/szz",
    websiteUrl: "https://szz.nz",
    descriptionMd: [
      "# SZZ 테스트 야생 서버",
      "",
      "모드 설치부터 실행까지 한 번에 연결되는 기본 체험 서버입니다.",
    ].join("\n"),
  },
};

function buildDefaultDescription(item: ServerCatalogItem): string {
  return [
    `# ${item.name}`,
    "",
    item.tagline || "지금 런처에서 바로 설치하고 플레이할 수 있습니다.",
  ].join("\n");
}

/**
 * Fills missing presentation fields from local presets without overwriting values already
 * returned by the remote catalog API.
 */
export function enrichServerPresentation(item: ServerCatalogItem): ServerCatalogItem {
  const preset = PRESENTATION_PRESETS[item.id];
  // An item that already carries a live server status came from the real catalog API;
  // its null/empty live fields are authoritative and must not be replaced by mock presets.
  const isRemoteBacked = item.serverStatus !== undefined;
  const tags = isRemoteBacked
    ? item.tags ?? []
    : item.tags && item.tags.length > 0
    ? item.tags
    : preset?.tags ?? ["survival"];
  const tagline = item.tagline || preset?.tagline || "";

  return {
    ...item,
    tagline,
    tags,
    livePlayers: isRemoteBacked
      ? item.livePlayers ?? null
      : item.livePlayers !== undefined
      ? item.livePlayers
      : preset?.livePlayers ?? null,
    maxPlayers: item.maxPlayers !== undefined ? item.maxPlayers : preset?.maxPlayers ?? null,
    serverStatus: item.serverStatus ?? preset?.serverStatus ?? "unknown",
    featured: item.featured ?? preset?.featured ?? false,
    iconUrl: item.iconUrl !== undefined ? item.iconUrl : preset?.iconUrl ?? null,
    bannerUrl: item.bannerUrl !== undefined ? item.bannerUrl : preset?.bannerUrl ?? null,
    discordUrl: item.discordUrl !== undefined ? item.discordUrl : preset?.discordUrl ?? null,
    websiteUrl: item.websiteUrl !== undefined ? item.websiteUrl : preset?.websiteUrl ?? null,
    descriptionMd:
      item.descriptionMd !== undefined
        ? item.descriptionMd
        : preset?.descriptionMd ?? buildDefaultDescription(item),
  };
}

export interface MergedDesktopCatalog {
  catalog: ServerCatalogItem[];
  libraryServers: ServerCatalogItem[];
}

/**
 * Merges the remote catalog (single source of truth by server id) with locally installed
 * instances so Desktop sidebar library shows every installed server, including unlisted ones.
 */
export function mergeCatalogWithInstalledInstances(
  remoteCatalog: readonly ServerCatalogItem[],
  installedInstances: readonly InstalledInstanceInfo[]
): MergedDesktopCatalog {
  const installedById = new Map<string, InstalledInstanceInfo>(
    installedInstances.map((inst) => [inst.instanceId, inst])
  );

  const enrichedCatalog = remoteCatalog.map((item) => {
    const installed = installedById.get(item.id);
    const enriched = enrichServerPresentation(item);
    if (!installed) {
      return enriched;
    }
    return {
      ...enriched,
      status: item.status && item.status !== "NotInstalled" ? item.status : installed.status,
      isInstalledOnly: false,
    };
  });

  const catalogById = new Map<string, ServerCatalogItem>(
    enrichedCatalog.map((item) => [item.id, item])
  );

  const unlistedItems: ServerCatalogItem[] = [];
  for (const inst of installedInstances) {
    if (catalogById.has(inst.instanceId)) {
      continue;
    }
    const synthetic = enrichServerPresentation({
      id: inst.instanceId,
      name: inst.serverName || inst.instanceId,
      manifestPath: "",
      tagline: "로컬에 설치된 커스텀 서버 인스턴스",
      status: inst.status,
      isInstalledOnly: true,
    });
    catalogById.set(synthetic.id, synthetic);
    unlistedItems.push(synthetic);
  }

  const libraryServers: ServerCatalogItem[] = [];
  for (const inst of installedInstances) {
    const resolved = catalogById.get(inst.instanceId);
    if (resolved) {
      libraryServers.push(resolved);
    }
  }

  return {
    catalog: [...enrichedCatalog, ...unlistedItems],
    libraryServers,
  };
}
