'use client';

import React, { useState } from 'react';

interface PhotoGuideViewProps {
  onBack: () => void;
  onOpenPrivacy: () => void;
}

type GuideTab = 'all' | 'venue' | 'receipt' | 'arrival';

export default function PhotoGuideView({ onBack, onOpenPrivacy }: PhotoGuideViewProps) {
  const [activeTab, setActiveTab] = useState<GuideTab>('all');

  const showVenue = activeTab === 'all' || activeTab === 'venue';
  const showReceipt = activeTab === 'all' || activeTab === 'receipt';
  const showArrival = activeTab === 'all' || activeTab === 'arrival';

  return (
    <main className="pb-12 bg-[#f4f7fc] min-h-screen">
      {/* 상단 다크 블루 브리핑 헤더 (기존과 차별화) */}
      <section className="bg-gradient-to-br from-[#0F2A5C] via-[#17428F] to-[#1D54B5] text-white px-5 pt-5 pb-6">
        <div className="flex items-center justify-between mb-3">
          <span className="bg-[#FFD117] text-[#0F2A5C] text-[10px] font-black px-2 py-0.5 rounded tracking-wide">
            인증 가이드
          </span>
          <button
            onClick={onBack}
            className="text-xs font-bold text-white/85 hover:text-white border border-white/30 px-2.5 py-1 rounded-full transition"
          >
            ← 돌아가기
          </button>
        </div>
        <h2 className="text-[20px] font-black tracking-tight">증빙 사진·영수증 제출 기준</h2>
        <p className="text-xs text-white/80 mt-1.5 leading-relaxed">
          투명한 학생총회 교통비 지원을 위해 아래 <strong>3가지 증빙 자료</strong>를 제출해 주세요.
          개인정보(주민번호·카드번호·타인 얼굴)는 반드시 가린 뒤 업로드합니다.
        </p>

        {/* 탭 필터 */}
        <div className="grid grid-cols-4 gap-1.5 mt-4 bg-white/10 p-1 rounded-xl">
          {[
            { id: 'all', label: '전체 보기' },
            { id: 'venue', label: '01 현장' },
            { id: 'receipt', label: '02 영수증' },
            { id: 'arrival', label: '03 도착' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as GuideTab)}
              className={`py-1.5 rounded-lg text-[11px] font-bold transition ${
                activeTab === t.id
                  ? 'bg-white text-[#103575] shadow-sm'
                  : 'text-white/80 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      <div className="px-4 -mt-3 space-y-4">
        {/* STEP 01. 현장 인증 */}
        {showVenue && (
          <section className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#103575] text-white font-black text-xs flex items-center justify-center shrink-0">
                01
              </div>
              <div>
                <h3 className="text-[15px] font-extrabold text-slate-900">총회 현장 인증샷</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  성결대학교 학생총회 행사장임을 알 수 있는 사진 1장
                </p>
              </div>
            </div>

            {/* 새로 제작한 SVG 모던 다이어그램 */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
              <svg viewBox="0 0 320 120" className="w-full h-auto" aria-label="현장 인증 가이드 예시">
                <rect x="0" y="0" width="320" height="120" rx="10" fill="#e8eef7" />
                <rect x="20" y="18" width="280" height="64" rx="8" fill="#17428F" />
                <rect x="44" y="28" width="232" height="32" rx="4" fill="#103575" stroke="#FFD117" strokeWidth="2" strokeDasharray="5 3" />
                <text x="160" y="49" textAnchor="middle" fill="#FFD117" fontSize="13" fontWeight="900">
                  2027 성결대학교 학생총회
                </text>
                <rect x="115" y="66" width="90" height="10" rx="2" fill="#ffffff" opacity="0.85" />
                <g fill="#334155">
                  <circle cx="55" cy="100" r="9" />
                  <circle cx="95" cy="100" r="9" />
                  <circle cx="135" cy="100" r="9" />
                  <circle cx="175" cy="100" r="9" />
                  <circle cx="215" cy="100" r="9" />
                  <circle cx="255" cy="100" r="9" />
                </g>
                <rect x="214" y="8" width="96" height="18" rx="9" fill="#059669" />
                <text x="262" y="20" textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="700">
                  ✓ 현수막 포함 촬영
                </text>
              </svg>
            </div>

            <div className="grid grid-cols-1 gap-2 text-xs">
              <div className="flex items-start gap-2 bg-emerald-50/70 border border-emerald-200 rounded-xl p-2.5 text-emerald-900">
                <span className="font-black">O</span>
                <p><strong>원본 사진 권장:</strong> 현수막·무대·안내판이 선명하게 보이도록 직접 촬영한 사진</p>
              </div>
              <div className="flex items-start gap-2 bg-red-50/70 border border-red-200 rounded-xl p-2.5 text-red-900">
                <span className="font-black">X</span>
                <p><strong>반려 대상:</strong> 타인 사진 재사용, 타인의 얼굴이 정면으로 식별되는 사진</p>
              </div>
            </div>
          </section>
        )}

        {/* STEP 02. 결제 영수증 */}
        {showReceipt && (
          <section className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#103575] text-white font-black text-xs flex items-center justify-center shrink-0">
                02
              </div>
              <div>
                <h3 className="text-[15px] font-extrabold text-slate-900">교통비 결제 영수증</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  실제 결제 완료된 내역만 인정 (예상 요금 화면 불가)
                </p>
              </div>
            </div>

            {/* 3대 필수 확인 항목 뱃지 */}
            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                { title: '결제 금액', sub: '지원 요청액과 일치' },
                { title: '결제 시각', sub: '행사 당일/인정 기간' },
                { title: '승인·차량번호', sub: '중복 사용 방지' },
              ].map((item) => (
                <div key={item.title} className="bg-blue-50 border border-blue-200 rounded-xl p-2.5">
                  <p className="text-[11.5px] font-extrabold text-[#103575]">{item.title}</p>
                  <p className="text-[9.5px] text-slate-500 mt-0.5">{item.sub}</p>
                </div>
              ))}
            </div>

            {/* 새로 제작한 SVG 영수증 마스킹 예시 */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
              <svg viewBox="0 0 320 132" className="w-full h-auto" aria-label="영수증 필수 확인 및 가림 영역">
                <rect x="0" y="0" width="320" height="132" rx="10" fill="#f1f5f9" />
                <rect x="14" y="14" width="142" height="104" rx="8" fill="#ffffff" stroke="#059669" strokeWidth="1.5" />
                <text x="85" y="34" textAnchor="middle" fill="#059669" fontSize="11" fontWeight="900">
                  ✓ 인정: 결제 완료 영수증
                </text>
                <rect x="26" y="44" width="118" height="16" rx="3" fill="#ecfdf5" stroke="#10b981" strokeDasharray="3 2" />
                <text x="85" y="55" textAnchor="middle" fill="#065f46" fontSize="9.5" fontWeight="700">
                  금액 18,400원 / 승인번호
                </text>
                <rect x="26" y="66" width="118" height="16" rx="3" fill="#ecfdf5" stroke="#10b981" strokeDasharray="3 2" />
                <text x="85" y="77" textAnchor="middle" fill="#065f46" fontSize="9.5" fontWeight="700">
                  결제 시각 / 출발→도착
                </text>
                <rect x="26" y="89" width="118" height="16" rx="3" fill="#cbd5e1" />
                <text x="85" y="100" textAnchor="middle" fill="#475569" fontSize="9" fontWeight="700">
                  카드번호·전화번호 가림
                </text>

                <rect x="164" y="14" width="142" height="104" rx="8" fill="#ffffff" stroke="#dc2626" strokeWidth="1.5" />
                <text x="235" y="34" textAnchor="middle" fill="#dc2626" fontSize="11" fontWeight="900">
                  ✕ 반려: 예상 요금·목록
                </text>
                <text x="235" y="62" textAnchor="middle" fill="#64748b" fontSize="11" fontWeight="700">
                  예상 약 18,000원
                </text>
                <rect x="192" y="76" width="86" height="22" rx="6" fill="#e2e8f0" />
                <text x="235" y="90" textAnchor="middle" fill="#64748b" fontSize="9.5" fontWeight="700">
                  호출하기 버튼 화면
                </text>
              </svg>
            </div>
          </section>
        )}

        {/* STEP 03. 도착 인증 */}
        {showArrival && (
          <section className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#103575] text-white font-black text-xs flex items-center justify-center shrink-0">
                03
              </div>
              <div>
                <h3 className="text-[15px] font-extrabold text-slate-900">하차·도착 지점 인증</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  역명·정류장·도로 표지판 등 하차 위치를 알 수 있는 사진
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
              <svg viewBox="0 0 320 96" className="w-full h-auto" aria-label="도착 사진 가이드">
                <rect x="0" y="0" width="320" height="96" rx="10" fill="#1e293b" />
                <rect x="20" y="20" width="128" height="44" rx="6" fill="#1B56B8" stroke="#FFD117" strokeWidth="1.5" />
                <text x="84" y="40" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="900">
                  명학역 1번 출구
                </text>
                <text x="84" y="55" textAnchor="middle" fill="#dbeafe" fontSize="8.5">
                  성결대학교 방면
                </text>
                <text x="172" y="34" fill="#34d399" fontSize="10" fontWeight="800">
                  ✓ 권장: 역명·정류장·큰 간판
                </text>
                <text x="172" y="52" fill="#f87171" fontSize="10" fontWeight="800">
                  ✕ 주의: 본인 집 동·호수 노출
                </text>
                <text x="172" y="70" fill="#f87171" fontSize="10" fontWeight="800">
                  ✕ 주의: 어두워 식별 불가 사진
                </text>
              </svg>
            </div>
          </section>
        )}

        {/* 반려·지연 사유 요약 & 개인정보 안내 */}
        <section className="bg-amber-50 rounded-2xl p-4 border border-amber-200 space-y-2 text-xs text-amber-950">
          <p className="font-extrabold text-sm">제출 전 마지막 체크</p>
          <ul className="list-disc list-inside space-y-1 leading-relaxed">
            <li>동일한 영수증으로 중복 신청 시 먼저 등록된 1건만 승인됩니다.</li>
            <li>위·변조 또는 허위 영수증 제출 시 계정이 영구 제한됩니다.</li>
            <li>제출 사진은 행사 종료 후 개인정보 처리방침에 따라 지체 없이 파기됩니다.</li>
          </ul>
          <button
            onClick={onOpenPrivacy}
            className="mt-1 inline-block text-xs font-bold text-[#103575] underline underline-offset-2"
          >
            개인정보 처리방침 확인하기 →
          </button>
        </section>
      </div>
    </main>
  );
}