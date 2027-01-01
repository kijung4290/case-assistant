'use strict';
// 결과 한 줄을 남긴다. 하나라도 어긋나면 그 검사는 실패로 끝난다
module.exports = function check(name, ok, more = '') {
  console.log(ok ? '  통과' : '  실패', name, ok ? '' : more);
  if (!ok) globalThis.uiFailed = true;
};
