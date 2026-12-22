/* qauth.js - 純邏輯工具版 (絕對不修改任何 UI) */
window.QAuth = (function () {
  var DB = 'https://ktmc-queue-system-default-rtdb.asia-southeast1.firebasedatabase.app';

  function isEmail(s) { return s && s.indexOf('@') > 0; }
  function key(s) { return s.trim().toLowerCase(); }

  // 唯一的作用：把 Username 轉換成 Email。如果輸入的已經是 Email，則直接返回。
  function resolveEmail(id) {
    if (isEmail(id)) return Promise.resolve(id.trim());
    return fetch(DB + '/usernames/' + encodeURIComponent(key(id)) + '.json')
      .then(function (r) { 
        if (!r.ok) throw new Error('Network error');
        return r.json(); 
      })
      .then(function (j) {
        if (!j || !j.email) throw new Error('找不到此用戶名 (Username not found)');
        return j.email;
      });
  }

  return { resolveEmail: resolveEmail };
})();
