'use client';

import React from 'react';

interface PhotoGuideViewProps {
  onBack: () => void;
  onOpenPrivacy: () => void;
}

export default function PhotoGuideView({ onBack, onOpenPrivacy }: PhotoGuideViewProps) {
  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <main className="p-4 space-y-4 pb-10">
      {/* 상단 안내 카드 & 빠른 이동 탭 */}
      <section className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[#103575]">영수증·사진 안내</h2>
          <button
            onClick={onBack}
            className="text-xs font-bold text-slate-500 hover:text-slate-800"
          >
            ← 돌아가기
          </button>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          교통비 지원을 위해 <strong>결제 영수증</strong>, <strong>도착 사진</strong>,{' '}
          <strong>학생총회 현장 사진</strong>이 한 장씩 필요합니다. 현장 사진은 학생총회 장소에서 미리
          찍고, 영수증은 택시나 대중교통 하차 전에 받아 두세요.
        </p>

        <div className="grid grid-cols-3 gap-2 pt-1">
          <button
            onClick={() => scrollToSection('guide-venue')}
            className="py-2 rounded-xl bg-slate-100 hover:bg-blue-50 hover:text-[#1B56B8] text-xs font-bold text-slate-700 transition"
          >
            현장
          </button>
          <button
            onClick={() => scrollToSection('guide-receipt')}
            className="py-2 rounded-xl bg-slate-100 hover:bg-blue-50 hover:text-[#1B56B8] text-xs font-bold text-slate-700 transition"
          >
            영수증
          </button>
          <button
            onClick={() => scrollToSection('guide-arrival')}
            className="py-2 rounded-xl bg-slate-100 hover:bg-blue-50 hover:text-[#1B56B8] text-xs font-bold text-slate-700 transition"
          >
            도착
          </button>
        </div>
      </section>

      {/* 1. 학생총회 현장 사진 */}
      <section
        id="guide-venue"
        className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4 scroll-mt-16"
      >
        <div>
          <h3 className="text-base font-extrabold text-slate-900">학생총회 현장 사진</h3>
          <p className="text-xs text-slate-500 mt-1">
            현수막, 무대, 안내판처럼 성결대학교 학생총회 장소가 보이게 찍어 주세요.
          </p>
        </div>

        {/* 일러스트 박스 */}
        <div className="bg-slate-100 rounded-2xl p-5 flex flex-col items-center">
          <div className="w-full max-w-[260px] h-32 bg-[#2f3b52] rounded-xl relative overflow-hidden flex flex-col items-center justify-center p-3">
            <div className="border-2 border-dashed border-emerald-400 bg-[#1B56B8] text-white text-xs font-extrabold px-4 py-1.5 rounded-lg">
              성결대 학생총회
            </div>
            <div className="mt-3 w-28 h-5 bg-slate-300 rounded-sm" />
            <div className="absolute bottom-0 inset-x-0 h-5 bg-emerald-900/70 flex justify-around items-center px-4">
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="w-3.5 h-3.5 rounded-full bg-slate-900" />
              ))}
            </div>
          </div>
          <p className="mt-3 text-xs font-bold text-emerald-700 flex items-center gap-1">
            <span className="inline-flex w-4 h-4 rounded-full bg-emerald-600 text-white items-center justify-center text-[10px]">
              ✓
            </span>
            현수막과 무대가 보이고 얼굴은 안 보이게
          </p>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <p className="font-extrabold text-slate-900">위치 정보가 있는 원본을 골라 주세요</p>
            <p className="text-slate-500 mt-0.5 leading-relaxed">
              메신저로 받거나 캡처한 사진에는 촬영 위치 정보가 없습니다. 위치가 없어도 올릴 수 있지만,
              총회 장소가 아닌 곳에서 찍은 사진은 받지 않아요.
            </p>
          </div>
          <div>
            <p className="font-extrabold text-slate-900">얼굴은 빼 주세요</p>
            <p className="text-slate-500 mt-0.5">다른 참석자의 얼굴이 나오지 않게 찍거나 가려 주세요.</p>
          </div>
          <div>
            <p className="font-extrabold text-slate-900">직접 찍은 사진만 올려요</p>
            <p className="text-slate-500 mt-0.5">다른 사람이 이미 올린 사진은 쓸 수 없어요.</p>
          </div>
        </div>
      </section>

      {/* 2. 택시·교통 영수증 */}
      <section
        id="guide-receipt"
        className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4 scroll-mt-16"
      >
        <div>
          <h3 className="text-base font-extrabold text-slate-900">택시·교통 영수증</h3>
          <p className="text-xs text-slate-600 mt-1">
            세 가지가 한 장에 보여야 해요. <strong>금액, 결제 시각, 차량번호나 승인번호</strong>
          </p>
          <p className="text-xs text-slate-500 mt-1">
            학생총회 당일(또는 지정된 기간)에 결제한 영수증만 받을 수 있어요. 다른 날짜의 영수증은
            자동으로 반려돼요.
          </p>
        </div>

        {/* 영수증 예시 카드 */}
        <div className="bg-slate-100 rounded-2xl p-4 flex justify-center">
          <div className="w-full max-w-[230px] bg-white rounded-xl p-4 shadow-sm border border-slate-200 text-[11px] space-y-2">
            <p className="text-center font-extrabold text-slate-900 text-xs pb-1 border-b border-dashed">
              택시 영수증
            </p>
            <div className="flex justify-between text-slate-500">
              <span>승차 / 하차</span>
              <span>22:41 / 23:05</span>
            </div>
            <div className="flex justify-between border border-dashed border-emerald-500 bg-emerald-50 px-2 py-1 rounded font-bold text-slate-800">
              <span>결제 시각</span>
              <span>총회 당일 23:05</span>
            </div>
            <div className="flex justify-between border border-dashed border-emerald-500 bg-emerald-50 px-2 py-1 rounded font-extrabold text-slate-900">
              <span>합계</span>
              <span>18,400원</span>
            </div>
            <div className="flex justify-between border border-dashed border-emerald-500 bg-emerald-50 px-2 py-1 rounded font-bold text-slate-800">
              <span>승인번호</span>
              <span>12345678</span>
            </div>
            <div className="flex justify-between items-center text-slate-400 pt-1">
              <span>카드 번호</span>
              <span className="bg-slate-200 text-slate-500 px-3 py-0.5 rounded text-[10px]">가려요</span>
            </div>
            <div className="flex justify-between items-center text-slate-400">
              <span>전화번호</span>
              <span className="bg-slate-200 text-slate-500 px-3 py-0.5 rounded text-[10px]">가려요</span>
            </div>
          </div>
        </div>

        {/* 앱으로 부른 택시 O / X 비교 */}
        <div className="space-y-2">
          <p className="text-xs font-extrabold text-slate-900">앱으로 부른 택시</p>
          <p className="text-xs text-slate-500 leading-relaxed">
            카카오택시와 우버는 이용 기록에서 해당 택시를 눌러 나오는 영수증 화면을 캡처해 주세요.
            여러 건 목록과 예상 요금 화면은 받을 수 없어요.
          </p>
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 flex flex-col justify-between space-y-2">
              <div className="space-y-1">
                <p className="text-[10px] font-bold text-emerald-700">결제 완료</p>
                <p className="text-sm font-black text-slate-900">18,400원</p>
                <p className="text-[10px] text-slate-500">승인번호 12345678</p>
                <p className="text-[10px] text-slate-500">성결대 → 명학역</p>
              </div>
              <p className="text-[11px] font-bold text-emerald-700 flex items-center gap-1 pt-1 border-t border-slate-200">
                <span className="inline-flex w-3.5 h-3.5 rounded-full bg-emerald-600 text-white items-center justify-center text-[9px]">
                  ✓
                </span>
                결제한 내역
              </p>
            </div>

            <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 flex flex-col justify-between space-y-2">
              <div className="space-y-1">
                <p className="text-[10px] font-bold text-[#D92027]">예상 요금</p>
                <p className="text-sm font-black text-slate-900">약 18,000원</p>
                <p className="text-[10px] text-slate-500">예상 24분</p>
                <div className="mt-1 py-1 bg-slate-200 rounded text-center text-[10px] text-slate-500">
                  호출하기
                </div>
              </div>
              <p className="text-[11px] font-bold text-[#D92027] flex items-center gap-1 pt-1 border-t border-slate-200">
                <span className="inline-flex w-3.5 h-3.5 rounded-full bg-[#D92027] text-white items-center justify-center text-[9px]">
                  ✕
                </span>
                예상 요금 화면
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-2.5 text-xs pt-1">
          <div>
            <p className="font-extrabold text-slate-900">길에서 잡은 택시</p>
            <p className="text-slate-500 mt-0.5">내릴 때 종이 영수증을 받아 밝은 곳에서 위에서 찍어 주세요.</p>
          </div>
          <div>
            <p className="font-extrabold text-slate-900">종이 영수증을 못 받았다면</p>
            <p className="text-slate-500 mt-0.5">카드 앱 승인 내역에서 금액, 승인 시각, 승인번호가 보이게 캡처해 주세요.</p>
          </div>
        </div>
      </section>

      {/* 3. 도착 사진 */}
      <section
        id="guide-arrival"
        className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4 scroll-mt-16"
      >
        <div>
          <h3 className="text-base font-extrabold text-slate-900">도착 사진</h3>
          <p className="text-xs text-slate-500 mt-1">
            내린 곳이 어디인지 알 수 있으면 돼요. 역 이름, 정류장, 큰 간판, 도로 표지판이 좋아요.
          </p>
        </div>

        <div className="bg-slate-100 rounded-2xl p-5 flex flex-col items-center">
          <div className="w-full max-w-[260px] h-28 bg-[#344057] rounded-xl relative overflow-hidden flex items-center justify-end pr-5">
            <div className="border-2 border-dashed border-emerald-400 bg-[#1B56B8] text-white px-3 py-1.5 rounded-lg text-center">
              <p className="text-xs font-extrabold">명학역</p>
              <p className="text-[9px] text-white/85">1번 출구</p>
            </div>
            <div className="absolute left-5 bottom-3 w-12 h-6 bg-[#FFD117] rounded-t-md flex items-center justify-center text-[8px] font-black text-slate-900">
              TAXI
            </div>
          </div>
          <p className="mt-3 text-xs font-bold text-emerald-700 flex items-center gap-1">
            <span className="inline-flex w-4 h-4 rounded-full bg-emerald-600 text-white items-center justify-center text-[10px]">
              ✓
            </span>
            내린 곳을 알 수 있는 간판이나 표지판
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-extrabold text-slate-900">이런 사진은 피해 주세요</p>
          <p className="text-xs text-slate-500">사는 곳이나 얼굴이 드러나지 않게 찍어 주세요.</p>
          <div className="grid grid-cols-3 gap-2 pt-1 text-center text-[10.5px] font-bold text-[#D92027]">
            <div className="space-y-1.5">
              <div className="h-16 bg-slate-100 rounded-xl flex items-center justify-center text-2xl">🙂</div>
              <p>✕ 얼굴이 나와요</p>
            </div>
            <div className="space-y-1.5">
              <div className="h-16 bg-slate-100 rounded-xl flex items-center justify-center text-[11px] font-bold text-slate-600">
                302호
              </div>
              <p>✕ 동·호수가 보여요</p>
            </div>
            <div className="space-y-1.5">
              <div className="h-16 bg-[#1e2430] rounded-xl flex items-center justify-center text-slate-500 text-xs">
                ...
              </div>
              <p>✕ 어두워 안 보여요</p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. 확인이 길어지는 까닭 */}
      <section className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3 text-xs">
        <h3 className="text-base font-extrabold text-slate-900">확인이 길어지는 까닭</h3>
        <div>
          <p className="font-extrabold text-slate-900">같은 결제가 두 번 올라왔어요</p>
          <p className="text-slate-500 mt-0.5 leading-relaxed">
            같은 영수증이나 같은 택시로는 먼저 올린 한 분만 받을 수 있어요. 택시를 같이 탔으면 결제한
            한 분만 올려 주세요.
          </p>
        </div>
        <div>
          <p className="font-extrabold text-slate-900">결제 시각이 맞지 않아요</p>
          <p className="text-slate-500 mt-0.5 leading-relaxed">
            다른 날 영수증을 고르지 않았는지 확인해 주세요.
          </p>
        </div>
        <div>
          <p className="font-extrabold text-slate-900">글자가 안 읽혀요</p>
          <p className="text-slate-500 mt-0.5 leading-relaxed">
            흐리거나 구겨지거나 빛이 비친 사진은 인식이 어려워요. 올리기 전에 금액이 잘 읽히는지 봐 주세요.
          </p>
        </div>
        <div>
          <p className="font-extrabold text-slate-900">영수증을 고치거나 만들었어요</p>
          <p className="text-slate-500 mt-0.5 leading-relaxed">
            도용하거나 꾸민 영수증은 지원하지 않고 계정을 차단합니다.
          </p>
        </div>
      </section>

      {/* 5. 올린 사진은 이렇게 다뤄요 */}
      <section className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
        <h3 className="text-base font-extrabold text-slate-900">올린 사진은 이렇게 다뤄요</h3>
        <p className="text-xs text-slate-600 leading-relaxed">
          촬영 위치 같은 숨은 정보는 올릴 때 지우고, 사진은 암호화해 보관해요. 현장 사진과 영수증은
          본인과 매칭된 선배님(5분간), 운영진만 볼 수 있으며 행사 종료 후 지체 없이 삭제합니다.
        </p>
        <button
          onClick={onOpenPrivacy}
          className="text-xs font-bold text-[#1B56B8] underline underline-offset-2"
        >
          개인정보 처리방침 보기
        </button>
      </section>
    </main>
  );
}