import type { LoaderType, ServerCatalogItem, ServerManifest } from "../types/launcher";
import { resolveAllowedR2Host } from "./urlPolicy";

interface MockServerSeed {
  id: string;
  name: string;
  tagline: string;
  tags: string[];
  featured: boolean;
  serverStatus: "online" | "offline" | "unknown";
  livePlayers: number | null;
  maxPlayers: number | null;
  discordUrl: string | null;
  websiteUrl: string | null;
  minecraftVersion: string;
  loaderType: LoaderType;
  loaderVersion: string;
  buildDescription: (r2ServerDir: string) => string;
}

const buildR2ServerDir = (id: string): string =>
  `https://${resolveAllowedR2Host()}/servers/${id}`;

const MOCK_SERVER_SEEDS: readonly MockServerSeed[] = [
  {
    id: "test-01",
    name: "두루미 서버",
    tagline:
      "다채로운 농사·낚시·요리 모드와 매주 열리는 생활 콘테스트로 느긋하게 어울리는 반야생 힐링 서버",
    tags: ["survival", "vanilla"],
    featured: true,
    serverStatus: "online",
    livePlayers: 148,
    maxPlayers: 200,
    discordUrl: "https://discord.gg/szz-durumi",
    websiteUrl: "https://szz.nz/servers/test-01",
    minecraftVersion: "1.21.1",
    loaderType: "fabric",
    loaderVersion: "0.16.9",
    buildDescription: (dir) =>
      [
        "# 두루미 서버",
        "",
        "기본 야생의 밸런스를 해치지 않으면서 농사·낚시·요리·건축 편의 모드만 선별해 넣은 생활 중심 반야생 서버입니다.",
        "",
        `![농사·낚시·요리 생활 순환 인포그래픽](${dir}/detail-1.webp)`,
        "",
        "## 핵심 즐길 거리",
        "- **계절별 작물 & 과수원**: 봄·여름·가을·겨울 계절 변화에 맞춘 특산 작물 재배",
        "- **어종 도감 & 월척 낚시**: 강·바다·깊은 동굴별 희귀 어종 수집과 기록 갱신",
        "- **120종 수제 요리**: 재배한 작물과 낚시 재료를 조합해 버프 요리 제작",
        "- **보호 영지 & 상자 잠금**: 분쟁 걱정 없이 개인 농장과 마을을 가꾸는 평화 규칙",
        "",
        `![주간 콘테스트 일정 및 보상 인포그래픽](${dir}/detail-2.webp)`,
        "",
        "## 주간 콘테스트 일정",
        "| 요일 | 콘테스트 | 주요 평가 기준 |",
        "| :--- | :--- | :--- |",
        "| 화요일 21:00 | 월척 낚시대회 | 제한 시간 내 최대 길이·희귀도 합산 |",
        "| 목요일 21:00 | 마스터 셰프 요리 경연 | 지정 테마 코스 요리 완성도 |",
        "| 일요일 20:00 | 이달의 농장·건축 품평회 | 구획 조경 및 커뮤니티 투표 |",
        "",
        "> 생활 콘테스트 수상자에게는 칭호 배지와 두루미 광장 명예 전시권이 지급됩니다.",
        "",
        "## 기본 명령어",
        "```text",
        "/spawn    두루미 중앙 광장으로 이동",
        "/claim    내 영지 보호 구역 지정",
        "/cook     수제 요리 레시피 도감 열기",
        "/contest  이번 주 콘테스트 순위 및 보상 확인",
        "```",
      ].join("\n"),
  },
  {
    id: "test-02",
    name: "올빼미 팩토리",
    tagline:
      "광물 정제부터 전력망까지 모든 자원을 자동화하고, 공정 레벨 미션으로 공장을 확장하는 공업 반야생 서버",
    tags: ["tech", "survival"],
    featured: false,
    serverStatus: "online",
    livePlayers: 88,
    maxPlayers: 120,
    discordUrl: "https://discord.gg/szz-owl",
    websiteUrl: "https://szz.nz/servers/test-02",
    minecraftVersion: "1.21.1",
    loaderType: "neoforge",
    loaderVersion: "21.1.72",
    buildDescription: (dir) =>
      [
        "# 올빼미 팩토리",
        "",
        "채굴기에서 정제·분류·조합 창고까지 전 공정을 자동화하고, 공업화 레벨 미션을 단계별로 달성하는 기술 반야생 서버입니다.",
        "",
        `![자원 자동화 파이프라인 인포그래픽](${dir}/detail-1.webp)`,
        "",
        "## 레벨별 공업화 미션 티어",
        "| 티어 | 공정 단계 | 해금 보상 |",
        "| :--- | :--- | :--- |",
        "| Tier 1 | 목탄·증기 기초 동력 구축 | 기본 청크 로더 1슬롯 |",
        "| Tier 2 | 회전력 기어·자동 농장 연계 | 고속 파이프 및 필터 청사진 |",
        "| Tier 3 | 고속 분쇄·고압 전력 분배 | 공업 지구 추가 3슬롯 |",
        "| Tier 4 | 완전 무인 메가 팩토리 가동 | 전용 엔지니어 칭호·대용량 코어 |",
        "",
        `![공업화 미션 티어 로드맵](${dir}/detail-2.webp)`,
        "",
        "## 운영 안내",
        "- 초보자 튜토리얼 퀘스트북을 통해 복잡한 공업 모드 입문을 지원합니다.",
        "- 과도한 개체 밀집 루프는 서버 안정성을 위해 자동 절전 경고 대상이 됩니다.",
        "",
        "> 사용하지 않는 고속 클럭 회로는 스위치를 꺼 두면 더 많은 유저가 쾌적한 TPS로 공장을 돌릴 수 있습니다.",
        "",
        "## 진단 명령어",
        "```text",
        "/factory mission  현재 공업화 미션 진행도 확인",
        "/chunkinfo        내 구역 TPS 부하 및 로더 슬롯 조회",
        "```",
      ].join("\n"),
  },
  {
    id: "test-03",
    name: "딱따구리 서바이벌",
    tagline:
      "디스코드 화이트리스트 심사를 거쳐 소수 인원이 함께 나무를 베고 집을 짓는 오붓한 소규모 생야생 서버",
    tags: ["survival", "vanilla"],
    featured: false,
    serverStatus: "online",
    livePlayers: 14,
    maxPlayers: 20,
    discordUrl: "https://discord.gg/szz-woodpecker",
    websiteUrl: null,
    minecraftVersion: "1.21.4",
    loaderType: "vanilla",
    loaderVersion: "1.21.4",
    buildDescription: (dir) =>
      [
        "# 딱따구리 서바이벌",
        "",
        "텔레포트나 상점 플러그인 없이 직접 길을 내고 표지판을 세우며 소규모 인원이 오래 어울리는 순수 생야생 서버입니다.",
        "",
        `![화이트리스트 합류 및 야생 에티켓 인포그래픽](${dir}/detail-1.webp)`,
        "",
        "## 화이트리스트 합류 절차",
        "1. 공식 디스코드에 접속해 `#화이트리스트-신청` 채널을 확인합니다.",
        "2. 짧은 자기소개와 좋아하는 야생 플레이 스타일을 남깁니다.",
        "3. 운영진 확인 후 화이트리스트가 등록되면 바로 접속할 수 있습니다.",
        "",
        "## 최소 서버 에티켓",
        "- 타인의 건축물과 상자는 동의 없이 건드리지 않습니다.",
        "- 자원 채취 후 공중 나무나 깊은 1칸 구덩이를 방치하지 않습니다.",
        "- 정원 20명 내외의 아늑한 분위기를 위해 장기간 미접속 시 휴면 안내가 진행됩니다.",
        "",
        "## 화이트리스트 신청 양식",
        "```text",
        "마인크래프트 닉네임: ",
        "주로 접속하는 시간대: ",
        "해보고 싶은 야생 건축/활동: ",
        "```",
      ].join("\n"),
  },
  {
    id: "test-04",
    name: "곤줄박이 RPG",
    tagline:
      "8종의 개성 있는 직업 클래스와 방대한 스토리 라인, 자유도 높은 오픈월드 및 다채로운 치장 아이템을 즐기는 RPG",
    tags: ["rpg", "pvp"],
    featured: false,
    serverStatus: "online",
    livePlayers: 134,
    maxPlayers: 200,
    discordUrl: "https://discord.gg/szz-titmouse",
    websiteUrl: "https://szz.nz/servers/test-04",
    minecraftVersion: "1.21.1",
    loaderType: "fabric",
    loaderVersion: "0.16.9",
    buildDescription: (dir) =>
      [
        "# 곤줄박이 RPG",
        "",
        "광활한 오픈월드 대륙을 탐험하며 메인·서브 스토리를 돌파하고, 8종의 직업과 수많은 치장 컬렉션을 완성하는 자체 모드팩 RPG 서버입니다.",
        "",
        `![8대 직업 클래스 매트릭스 인포그래픽](${dir}/detail-1.webp)`,
        "",
        "## 8대 직업 클래스 안내",
        "| 클래스 | 포지션 | 주 무기 | 특징 |",
        "| :--- | :--- | :--- | :--- |",
        "| 가디언 | 탱커 | 대검 & 방패 | 파티 보호막 및 도발 제어 |",
        "| 버서커 | 근접 딜러 | 양손 도끼 | 체력 비례 광폭화 폭딜 |",
        "| 아크메이지 | 원소 마법 | 마도서 & 스태프 | 광역 빙결·화염 연계 |",
        "| 룬블레이드 | 마검사 | 룬 장검 | 근접 타격과 속성 표식 폭발 |",
        "| 어쌔신 | 기습 딜러 | 쌍단검 | 은신 및 치명타 연쇄 |",
        "| 레인저 | 원거리 | 장궁 & 석궁 | 기동 사격 및 함정 설치 |",
        "| 바드 | 서포터 | 류트 | 아군 공격력·회복 버프 |",
        "| 네크로맨서 | 소환술사 | 낫 & 유물 | 소환수 지휘 및 지속 약화 |",
        "",
        `![오픈월드 스토리 및 치장 아이템 인포그래픽](${dir}/detail-2.webp)`,
        "",
        "## 자유 오픈월드 & 치장 커스터마이징",
        "- **60+종 코스튬 & 날개**: 던전 업적과 탐험으로 해금하는 영구 외형 컬렉션",
        "- **탈것 & 동반 펫**: 대륙 횡단 전용 탈것 및 전투 보조 펫 육성",
        "- **무기 외형 투영**: 성능과 외형을 분리해 원하는 룩 유지",
        "",
        "> 모드팩 전용 리소스 및 커스텀 모델이 포함되어 있으므로 최소 4GB 이상 메모리 할당을 권장합니다.",
      ].join("\n"),
  },
  {
    id: "test-05",
    name: "Flamingo SMP",
    tagline:
      "월드 리셋 없이 기본 지급품 하나 없이 맨손으로 시작해, 최신 마인크래프트 버전과 함께 영구히 이어가는 순수 바닐라",
    tags: ["vanilla", "survival"],
    featured: false,
    serverStatus: "online",
    livePlayers: 53,
    maxPlayers: 100,
    discordUrl: "https://discord.gg/szz-flamingo",
    websiteUrl: null,
    minecraftVersion: "1.21.4",
    loaderType: "vanilla",
    loaderVersion: "1.21.4",
    buildDescription: (dir) =>
      [
        "# Flamingo SMP",
        "",
        "**No Reset · No Starter Kit · Fast Vanilla Updates** 세 가지 원칙을 끝까지 지키는 영구 바닐라 SMP 서버입니다.",
        "",
        `![Flamingo SMP 무리셋 바닐라 정책 인포그래픽](${dir}/detail-1.webp)`,
        "",
        "## 버전 업데이트 정책",
        "| 구분 | 운영 방식 | 월드 데이터 |",
        "| :--- | :--- | :--- |",
        "| 마이너 패치 | 릴리즈 48시간 내 검증 후 즉시 반영 | 전 지역 100% 보존 |",
        "| 메이저 업데이트 | 신규 바이옴 외곽 청크 자동 확장 | 기존 건축물 영구 유지 |",
        "| 초기 지원품 | 미지급 (완전 맨손 시작) | 무작위 안전 좌표 스폰 |",
        "",
        "> 처음 접속하면 아무런 스타터 아이템 없이 무작위 야생 좌표에 스폰됩니다. 살아남아 자신만의 거점을 개척하세요.",
      ].join("\n"),
  },
  {
    id: "test-06",
    name: "비둘기 코블몬",
    tagline:
      "매주 다채로운 포획·레이스 이벤트와 시즌제 리그전이 열리며 시즌 한정 보상을 획득할 수 있는 코블몬 서버",
    tags: ["pokemon", "rpg"],
    featured: false,
    serverStatus: "online",
    livePlayers: 126,
    maxPlayers: 200,
    discordUrl: "https://discord.gg/szz-pigeon",
    websiteUrl: "https://szz.nz/servers/test-06",
    minecraftVersion: "1.21.1",
    loaderType: "fabric",
    loaderVersion: "0.16.9",
    buildDescription: (dir) =>
      [
        "# 비둘기 코블몬",
        "",
        "야생 탐험과 포획의 재미를 넘어 매주 열리는 미니 이벤트와 시즌제 배틀 리그전에서 실력을 겨루는 코블몬 서버입니다.",
        "",
        `![시즌 리그전 승급 구조 인포그래픽](${dir}/detail-1.webp)`,
        "",
        `![주간 이벤트 및 시즌 한정 보상 인포그래픽](${dir}/detail-2.webp)`,
        "",
        "## 시즌 보상 등급표",
        "| 리그 티어 | 승급 조건 | 시즌 한정 보상 |",
        "| :--- | :--- | :--- |",
        "| 브론즈 ~ 실버 | 예선 포인트 1,000pt 달성 | 시즌 참여 배지 · 마스터 볼 조각 |",
        "| 골드 ~ 플래티넘 | 주간 토너먼트 8강 이상 | 시즌 한정 코스튬 · 특제 몬스터볼 |",
        "| 다이아 ~ 챔피언 | 시즌 파이널 결선 진출 | 명예 트로피 조각상 · 전용 칭호 |",
        "",
        "## 배틀 참가 명령어",
        "```text",
        "/league register  이번 시즌 리그전 참가 등록",
        "/party            현재 배틀 파티 개체치 요약",
        "/dex              포획 도감 및 주간 타겟 확인",
        "```",
      ].join("\n"),
  },
  {
    id: "test-07",
    name: "물까치 온라인",
    tagline:
      "유저 간 자유 거래는 물론 중앙 거래소에서 주식과 파생상품까지 매매하며 부를 축적하는 본격 경제 반야생 서버",
    tags: ["survival", "rpg"],
    featured: false,
    serverStatus: "online",
    livePlayers: 95,
    maxPlayers: 150,
    discordUrl: "https://discord.gg/szz-magpie",
    websiteUrl: "https://szz.nz/servers/test-07",
    minecraftVersion: "1.21.1",
    loaderType: "fabric",
    loaderVersion: "0.16.9",
    buildDescription: (dir) =>
      [
        "# 물까치 온라인",
        "",
        "상인·광부·생산직이 만들어 내는 100% 유저 주도 시장 위에 중앙 거래소의 주식과 선물·파생상품 거래 시스템을 더한 본격 경제 반야생 서버입니다.",
        "",
        `![물까치 중앙 거래소 경제 구조 인포그래픽](${dir}/detail-1.webp)`,
        "",
        "## 중앙 거래소 금융 상품",
        "| 상품군 | 기초 자산 | 거래 특징 |",
        "| :--- | :--- | :--- |",
        "| 현물 자유 시장 | 광물·작물·제작품 | 유저 간 직접 시세 및 개인 상점 |",
        "| 길드 상장 주식 | 대형 상단·공방 지분 | 주간 실적에 따른 배당 및 주가 변동 |",
        "| 파생상품/선물 | 시즌 자원 지수 | 롱·숏 포지션 및 증거금 레버리지 |",
        "",
        `![주식 및 파생상품 리스크 가이드 인포그래픽](${dir}/detail-2.webp)`,
        "",
        "> 레버리지 파생상품 거래 시 증거금 부족으로 강제 청산이 발생할 수 있습니다. 투자 전 거래소 시세판을 확인하세요.",
        "",
        "## 거래 명령어",
        "```text",
        "/market           중앙 거래소 호가창 열기",
        "/trade <플레이어>  1:1 안전 직거래 신청",
        "/stock buy        상장 주식 및 선물 매수",
        "/portfolio        내 자산 및 증거금 비율 조회",
        "```",
      ].join("\n"),
  },
  {
    id: "test-08",
    name: "멧도요타운",
    tagline:
      "계획된 도시 구획 속에서 나만의 지정 플롯을 분양받아 제한 없이 개성 있는 건물을 완성하는 도시건축 서버",
    tags: ["survival", "vanilla"],
    featured: false,
    serverStatus: "online",
    livePlayers: 67,
    maxPlayers: 120,
    discordUrl: "https://discord.gg/szz-snipe",
    websiteUrl: "https://szz.nz/servers/test-08",
    minecraftVersion: "1.21.1",
    loaderType: "fabric",
    loaderVersion: "0.16.9",
    buildDescription: (dir) =>
      [
        "# 멧도요타운",
        "",
        "모던 다운타운, 구시가지, 해안 리조트, 한옥 마을까지 테마별로 구획된 도시에서 개인 플롯을 분양받아 자유롭게 건축을 뽐내는 서버입니다.",
        "",
        `![멧도요타운 지구 구획 및 플롯 규격 인포그래픽](${dir}/detail-1.webp)`,
        "",
        "## 플롯 규격 및 등급",
        "| 플롯 등급 | 면적 | 분양 조건 |",
        "| :--- | :--- | :--- |",
        "| 스타터 플롯 | `32×32` | 최초 입주시 무료 1구획 지급 |",
        "| 스탠다드 플롯 | `64×64` | 건축물 1채 완공 심사 통과 |",
        "| 랜드마크 구역 | `128×128` | 월간 우수 건축가 추천 분양 |",
        "",
        "## 건축 편의 기능",
        "- 플롯 내부 전용 가상 에디트 브러시 및 대칭 복사 지원",
        "- 2,000+종 인테리어 머리 블록 라이브러리 카탈로그 제공",
        "- 건축 감상용 쉐이더 프리셋·시네마틱 카메라 뷰 모드 지원",
      ].join("\n"),
  },
  {
    id: "test-09",
    name: "뻐꾸기 아일랜드 (시즌 비공개)",
    tagline:
      "비행기 불시착으로 무인도에 표류한 8인의 크리에이터들이 탈출과 숨겨진 비밀을 파헤치는 기간 한정 스토리 비공개 서버",
    tags: ["rpg", "survival"],
    featured: false,
    serverStatus: "offline",
    livePlayers: null,
    maxPlayers: 8,
    discordUrl: null,
    websiteUrl: null,
    minecraftVersion: "1.21.1",
    loaderType: "fabric",
    loaderVersion: "0.16.9",
    buildDescription: (dir) =>
      [
        "# 뻐꾸기 아일랜드",
        "",
        "태풍 속 비행기 불시착 사고로 외딴 무인도에 표류한 8명의 크리에이터·스트리머들이 14일간 생존하며 섬의 비밀을 밝혀 나가는 한정 스토리 서버입니다.",
        "",
        `![뻐꾸기 아일랜드 표류 지도 및 스토리 타임라인 인포그래픽](${dir}/detail-1.webp)`,
        "",
        "## 프로젝트 설정 및 진행 규칙",
        "| 항목 | 세부 규칙 |",
        "| :--- | :--- |",
        "| 참여 정원 | `8명` 고정 (초청 크리에이터 전용) |",
        "| 음성 환경 | 근거리 프록시 보이스챗 필수 적용 |",
        "| 스토리 진행 | Day 1 ~ Day 14 일차별 미스터리 유적 해금 |",
        "",
        "> 본 서버는 사전 초청된 크리에이터 화이트리스트 전용이며, 일반 플레이어는 방송 아카이브를 통해 스토리를 감상할 수 있습니다.",
      ].join("\n"),
  },
  {
    id: "test-10",
    name: "갈매기 월드",
    tagline:
      "24시간 멈추지 않는 영토 확장 PVP, 매일 달라지는 랜덤 월드 이벤트, 신규 정착 지원 보상이 있는 국가전쟁 서버",
    tags: ["pvp", "rpg"],
    featured: false,
    serverStatus: "online",
    livePlayers: 112,
    maxPlayers: 200,
    discordUrl: "https://discord.gg/szz-gull",
    websiteUrl: "https://szz.nz/servers/test-10",
    minecraftVersion: "1.21.1",
    loaderType: "fabric",
    loaderVersion: "0.16.9",
    buildDescription: (dir) =>
      [
        "# 갈매기 월드",
        "",
        "24시간 멈추지 않는 국가 간 영토 쟁탈전과 공성전, 그리고 매일 예고 없이 판도를 뒤집는 랜덤 월드 이벤트가 펼쳐지는 PVP 전쟁 서버입니다.",
        "",
        `![24시간 영토 확장 및 공성전 인포그래픽](${dir}/detail-1.webp)`,
        "",
        "## 매일 바뀌는 랜덤 월드 이벤트",
        "| 이벤트 | 발생 조건 | 주요 보상 |",
        "| :--- | :--- | :--- |",
        "| 해상 보급선 투하 | 무작위 해안 좌표 상륙 | 고등급 공성 무기 및 화약 상자 |",
        "| 심해 크라켄 토벌 | 주간 대양 중앙 소환 | 국가 버프 유물 및 대량 전리품 |",
        "| 황금 광맥 폭주 | 지정 산맥 채굴량 3배 | 군자금 금괴 급속 확보 |",
        "| 혈월 야습 타임 | 특정 야간 공성 방어 약화 | 적 성채 외곽 돌파 기회 |",
        "",
        `![일일 랜덤 이벤트 및 신규 유저 정착 보상 인포그래픽](${dir}/detail-2.webp)`,
        "",
        "## 신규 유저 최초 접속 보상",
        "- **초보자 48시간 PVP 보호막**: 초기 거점 정착과 장비 준비 시간 보장",
        "- **정착 스타터 키트**: 철 방어구 세트·전투 식량·초기 국가 가입 지원금 지급",
        "- **신규 국가 가입 보너스**: 추천 국가 합류 시 추가 회복 포션·이동 스크롤 제공",
        "",
        "## 국가·전쟁 명령어",
        "```text",
        "/nation create  새 국가 건국 및 수도 선포",
        "/nation claim   인접 영토 깃발 점령 신청",
        "/siege status   진행 중인 공성전·방어전 현황",
        "/starterkit     신규 유저 최초 접속 보상 수령",
        "```",
      ].join("\n"),
  },
];

function seedToCatalogItem(seed: MockServerSeed): ServerCatalogItem {
  const dir = buildR2ServerDir(seed.id);
  return {
    id: seed.id,
    name: seed.name,
    manifestPath: `/servers/${seed.id}.json`,
    manifest: seedToManifestStub(seed),
    tagline: seed.tagline,
    status: "NotInstalled",
    tags: [...seed.tags],
    livePlayers: seed.livePlayers,
    maxPlayers: seed.maxPlayers,
    serverStatus: seed.serverStatus,
    featured: seed.featured,
    iconUrl: `${dir}/icon.webp`,
    bannerUrl: `${dir}/banner.webp`,
    discordUrl: seed.discordUrl,
    websiteUrl: seed.websiteUrl,
    descriptionMd: seed.buildDescription(dir),
  };
}

function seedToManifestStub(seed: MockServerSeed): ServerManifest {
  return {
    serverId: seed.id,
    name: seed.name,
    serverAddress: "play.szz.nz",
    minecraftVersion: seed.minecraftVersion,
    loader: {
      type: seed.loaderType,
      version: seed.loaderVersion,
    },
    manifestVersion: 1,
    mods: [],
  };
}

function findSeed(serverIdOrPath: string): MockServerSeed | undefined {
  return MOCK_SERVER_SEEDS.find(
    (seed) =>
      seed.id === serverIdOrPath ||
      serverIdOrPath.includes(`/${seed.id}.json`) ||
      serverIdOrPath.endsWith(`/${seed.id}`)
  );
}

/**
 * Returns the 10-server mock catalog used by the web preview without mutating frozen fixtures.
 */
export function getMockCatalogServers(): ServerCatalogItem[] {
  return MOCK_SERVER_SEEDS.map(seedToCatalogItem);
}

/**
 * Looks up a single mock catalog item by server ID.
 */
export function getMockCatalogServer(serverId: string): ServerCatalogItem | null {
  const found = MOCK_SERVER_SEEDS.find((seed) => seed.id === serverId);
  return found ? seedToCatalogItem(found) : null;
}

/**
 * Builds a minimal valid ServerManifest preview stub for a mock server ID or manifest path.
 */
export function getMockManifestStub(serverIdOrPath: string): ServerManifest | null {
  const found = findSeed(serverIdOrPath);
  return found ? seedToManifestStub(found) : null;
}
