import React, { useState } from "react";
import clsx from "clsx";
import {
  ArrowLeft,
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  HardDrive,
  Monitor,
  ShieldCheck,
  Terminal,
  Zap,
} from "lucide-react";
import { DetectedOS, OsReleaseAsset, useOsDetector } from "../hooks/useOsDetector";
import { Button } from "../components/ui";

export interface DownloadLandingPageProps {
  onBack?: () => void;
}

export const DownloadLandingPage: React.FC<DownloadLandingPageProps> = ({ onBack }) => {
  const { os: detectedOs, primaryAsset, allAssets } = useOsDetector();
  const [selectedOs, setSelectedOs] = useState<DetectedOS>(
    detectedOs !== "unknown" ? detectedOs : "windows"
  );

  const handleBack = () => {
    onBack?.();
  };

  const currentAsset: OsReleaseAsset =
    allAssets.find((a) => a.os === selectedOs) || primaryAsset;

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-10 flex flex-col items-center font-pixel text-szz-text">
      <div className="max-w-4xl w-full flex flex-col items-center gap-10">
        {/* Top Navigation Bar */}
        <div className="w-full flex items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleBack}
            className="text-szz-subtext-1 hover:text-szz-text"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-szz-matcha shrink-0" aria-hidden="true" />
            <span>웹 카탈로그로 돌아가기</span>
          </Button>

          <a
            href="https://github.com/minkyet/szz"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-szz-subtext-1 hover:text-szz-text rounded-lg px-2 py-1 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha"
          >
            <span>GitHub v0.2.0</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        </div>

        {/* Hero Section */}
        <div className="flex flex-col items-center text-center gap-4 max-w-2xl">
          <h1 className="text-[32px] font-bold text-szz-text leading-tight">
            모드팩 설치와 서버 접속을 <br className="hidden sm:inline" />
            <span className="text-szz-matcha">1-클릭</span>으로 완료하세요
          </h1>

          <p className="text-base text-szz-subtext-1 max-w-xl mx-auto leading-relaxed">
            복잡한 자바 수동 설치와 모드팩 압축 해제, 중복 다운로드로 인한 디스크 낭비 없이
            웹 브라우저나 데스크톱 런처에서 한 번에 마인크래프트 서버에 접속합니다.
          </p>

          {/* OS Switcher Tabs */}
          <div
            role="tablist"
            aria-label="운영체제 선택"
            className="flex items-center gap-1 p-1 rounded-xl bg-szz-surface-1 mt-2"
          >
            {allAssets.map((asset) => {
              const isSelected = asset.os === selectedOs;
              const isDetected = asset.os === detectedOs;
              return (
                <button
                  key={asset.os}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedOs(asset.os)}
                  className={clsx(
                    "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha",
                    isSelected
                      ? "bg-szz-matcha text-szz-matcha-text"
                      : "text-szz-subtext-1 hover:text-szz-text hover:bg-szz-surface-2"
                  )}
                >
                  <span>{asset.osName}</span>
                  {isDetected && (
                    <span className="text-xs font-normal">(감지됨)</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Primary Download CTA */}
          <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto mt-2">
            <a
              href={currentAsset.downloadUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-lg bg-szz-matcha hover:bg-szz-matcha/90 text-szz-matcha-text font-bold text-xs min-h-[40px] transition-colors duration-150 cursor-pointer w-full sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha focus-visible:ring-offset-2 focus-visible:ring-offset-szz-base"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{currentAsset.osName}용 szz 다운로드</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </a>

            <Button
              variant="secondary"
              size="md"
              onClick={handleBack}
              className="w-full sm:w-auto"
            >
              웹에서 서버 먼저 둘러보기
            </Button>
          </div>

          {/* Target File details & Protocol note */}
          <div className="flex flex-col items-center gap-1 text-xs text-szz-subtext-1">
            <p>
              파일: <span className="text-szz-text font-mono select-text">{currentAsset.filename}</span> ({currentAsset.badge})
            </p>
            <p className="text-szz-matcha">
              설치 시 웹 브라우저에서 szz:// 1-클릭 실행 프로토콜이 자동 등록됩니다.
            </p>
          </div>
        </div>

        {/* Desktop UI Mockup */}
        <div className="w-full rounded-2xl bg-szz-mantle border border-szz-border overflow-hidden flex flex-col">
          <div className="px-4 py-2.5 bg-szz-crust border-b border-szz-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-szz-berry inline-block" />
              <span className="w-3 h-3 rounded-full bg-szz-amber inline-block" />
              <span className="w-3 h-3 rounded-full bg-szz-matcha inline-block" />
            </div>
            <div className="flex items-center gap-2 text-xs text-szz-subtext-1 font-mono">
              <Monitor className="w-3.5 h-3.5 text-szz-matcha shrink-0" aria-hidden="true" />
              <span>szz 데스크톱 런처 미리보기</span>
            </div>
            <div className="text-xs text-szz-subtext-1 font-mono">v0.2.0</div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 min-h-[260px]">
            <div className="md:col-span-4 p-4 bg-szz-crust border-r border-szz-border flex flex-col gap-2">
              <div className="text-xs font-bold text-szz-subtext-1 mb-1">
                서버 라이브러리
              </div>
              <div className="p-2.5 rounded-lg bg-szz-surface-1 flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-szz-matcha/15 text-szz-matcha flex items-center justify-center font-bold text-xs shrink-0">
                  CB
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-szz-text truncate">Cobblemon Official</div>
                  <div className="text-xs text-szz-matcha truncate">준비 완료</div>
                </div>
              </div>

              <div className="p-2.5 rounded-lg flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-szz-surface-2 text-szz-subtext-1 flex items-center justify-center font-bold text-xs shrink-0">
                  PP
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-szz-text truncate">Paper 26.3 SMP</div>
                  <div className="text-xs text-szz-subtext-0 truncate">설치됨</div>
                </div>
              </div>

              <div className="p-2.5 rounded-lg flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-szz-surface-2 text-szz-subtext-1 flex items-center justify-center font-bold text-xs shrink-0">
                  SF
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-szz-text truncate">SkyFactory 4</div>
                  <div className="text-xs text-szz-subtext-0 truncate">업데이트 가능</div>
                </div>
              </div>
            </div>

            <div className="md:col-span-8 p-6 flex flex-col justify-between bg-szz-base">
              <div className="flex flex-col gap-3">
                <h3 className="text-xl font-bold text-szz-text">Cobblemon Adventure Server</h3>
                <p className="text-base text-szz-subtext-1 leading-relaxed">
                  포켓몬과 마인크래프트의 만남. 전용 커스텀 모드 48종과 텍스처팩이 매니페스트로 완벽하게 관리됩니다.
                </p>
              </div>

              <div className="flex flex-col gap-3 mt-6">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-szz-matcha text-szz-matcha-text font-bold text-xs">
                    <Zap className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
                    <span>QuickPlay 1-클릭 플레이</span>
                  </div>
                  <div className="text-xs text-szz-matcha flex items-center gap-1 font-mono">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>최신 모드팩 동기화 완료</span>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-szz-surface-1 text-xs font-mono text-szz-subtext-1 flex flex-col gap-1">
                  <div className="flex items-center gap-1.5 text-szz-text">
                    <Terminal className="w-3.5 h-3.5 text-szz-matcha shrink-0" aria-hidden="true" />
                    <span>CAS 하드링크로 48개 모드 JAR 매핑 완료 (중복 복사 0 MB)</span>
                  </div>
                  <div>
                    Adoptium OpenJDK 17 JRE 자동 격리 (~/.szz/runtimes/java-17)
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Feature Grid (4 1-level Tonal Cards) */}
        <div className="w-full flex flex-col gap-4">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-szz-text">왜 szz인가요?</h2>
            <p className="text-xs text-szz-subtext-1 mt-1">
              마인크래프트 플레이어와 서버 관리자를 위한 4대 핵심 기술
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full text-left">
            <div className="p-5 rounded-2xl bg-szz-surface-1 flex flex-col gap-2.5">
              <div className="flex items-center gap-2.5 text-szz-text font-bold text-base">
                <div className="p-2 rounded-lg bg-szz-matcha/15 text-szz-matcha shrink-0">
                  <Zap className="w-4 h-4" aria-hidden="true" />
                </div>
                <span>원클릭 로비 직행 (QuickPlay)</span>
              </div>
              <p className="text-xs text-szz-subtext-1 leading-relaxed">
                웹이나 런처에서 버튼 하나만 누르면 필요한 모드 다운로드부터 마인크래프트 실행, 서버 주소 입력 없이 멀티플레이어 로비 자동 접속까지 원스톱으로 처리합니다.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-szz-surface-1 flex flex-col gap-2.5">
              <div className="flex items-center gap-2.5 text-szz-text font-bold text-base">
                <div className="p-2 rounded-lg bg-szz-matcha/15 text-szz-matcha shrink-0">
                  <HardDrive className="w-4 h-4" aria-hidden="true" />
                </div>
                <span>디스크 용량 50%+ 절감 (CAS 하드링크)</span>
              </div>
              <p className="text-xs text-szz-subtext-1 leading-relaxed">
                여러 서버 인스턴스를 설치해도 동일한 모드 파일은 중앙 저장소(<code className="text-szz-text font-mono">~/.szz/store</code>)에 단 한 번만 캐시되고 OS 하드링크로 연결되어 SSD 용량을 획기적으로 아낍니다.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-szz-surface-1 flex flex-col gap-2.5">
              <div className="flex items-center gap-2.5 text-szz-text font-bold text-base">
                <div className="p-2 rounded-lg bg-szz-amber/15 text-szz-amber shrink-0">
                  <Cpu className="w-4 h-4" aria-hidden="true" />
                </div>
                <span>자바 수동 설치 제로 (Adoptium 자동 격리)</span>
              </div>
              <p className="text-xs text-szz-subtext-1 leading-relaxed">
                마인크래프트 버전에 따라 요구되는 Java 8, 17, 21을 런처가 자동 감지하여 격리된 전용 디렉터리에 설치합니다. 복잡한 환경 변수(PATH) 설정이 전혀 필요 없습니다.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-szz-surface-1 flex flex-col gap-2.5">
              <div className="flex items-center gap-2.5 text-szz-text font-bold text-base">
                <div className="p-2 rounded-lg bg-szz-surface-2 text-szz-subtext-1 shrink-0">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                </div>
                <span>표준 모드팩 지원 &amp; szz:// 프로토콜</span>
              </div>
              <p className="text-xs text-szz-subtext-1 leading-relaxed">
                Modrinth(<code className="text-szz-text font-mono">.mrpack</code>) 및 CurseForge 표준 매니페스트를 지원하며, <code className="text-szz-text font-mono">szz://launch/&lt;id&gt;</code> 프로토콜을 OS에 등록하여 웹과 데스크톱이 끊김 없이 연결됩니다.
              </p>
            </div>
          </div>
        </div>

        {/* System Requirements Footer */}
        <div className="w-full p-6 rounded-2xl bg-szz-surface-1 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-szz-subtext-1">
          <div className="flex flex-col gap-1 text-center sm:text-left">
            <div className="font-bold text-szz-text text-base">시스템 요구 사양</div>
            <p>Windows 10/11 (64-bit) • macOS 11+ (Apple Silicon/Intel) • Linux (Ubuntu/Debian/Arch)</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="px-2.5 py-1 rounded-lg bg-szz-surface-2 text-xs font-mono text-szz-text">
              szz-core • Tauri v2
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
