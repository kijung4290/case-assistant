// 구글 시트 칸 공통: 설정의 어느 칸이든 전체 주소와 시트 ID를 똑같이 받는다
'use strict';

/** 전체 주소 또는 ID → 시트 ID. 알아볼 수 없으면 '' */
function parseSheetId(input) {
  const s = String(input || '').trim();
  const m = s.match(/spreadsheets\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{20,})/);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{20,}$/.test(s) ? s : '';
}

const isSheetUrl = (url) => /^https:\/\/docs\.google\.com\/spreadsheets\//.test(String(url || '').trim());

/** 전체 주소 또는 ID → 열 수 있는 주소. 이미 주소면 탭 위치(gid)까지 그대로 둔다. 알아볼 수 없으면 '' */
function toSheetUrl(input) {
  const s = String(input || '').trim();
  if (isSheetUrl(s)) return s;
  const id = parseSheetId(s);
  return id ? `https://docs.google.com/spreadsheets/d/${id}/edit` : '';
}

module.exports = { parseSheetId, toSheetUrl };
