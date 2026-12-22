/* qauth.js - 終極除錯版 (內建全域 Firebase 錯誤攔截) */
window.QAuth = (function () {
  var DB = 'https://ktmc-queue-system-default-rtdb.asia-southeast1.firebasedatabase.app';

  function isEmail(s) { return s && s.indexOf('@') > 0; }
  function key(s) { return s.trim().toLowerCase(); }

  function resolveEmail(id) {
    if (isEmail(id)) return Promise.resolve(id.trim());
    return fetch(DB + '/usernames/' + encodeURIComponent(key(id)) + '.json')
      .then(function(r) { if (!r.ok) throw new Error('Network'); return r.json(); })
      .then(function(j) {
        if (!j || !j.email) throw new Error('找不到用戶名 Username not found');
        return j.email;
      });
  }

  // 全域錯誤攔截器：找出是哪個路徑導致 Permission Denied
  window.addEventListener('unhandledrejection', function(event) {
    var err = event.reason;
    var msg = err && err.message ? err.message : String(err);
    if (msg.indexOf('PERMISSION_DENIED') >= 0) {
      // 嘗試從錯誤訊息中提取路徑
      var pathMatch = msg.match(/\/([a-zA-Z0-9_\-\/]+)\.json/);
      var path = pathMatch ? pathMatch[1] : 'Unknown Path';
      
      var div = document.createElement('div');
      div.style.cssText = 'position:fixed;bottom:20px;right:20px;background:#fee2e2;border:2px solid #ef4444;color:#991b1b;padding:16px;border-radius:8px;z-index:99999;font-family:sans-serif;box-shadow:0 4px 6px rgba(0,0,0,0.1);max-width:300px';
      div.innerHTML = '<b style="display:block;margin-bottom:8px">⚠️ 資料載入失敗</b>' +
                      '<span style="font-size:13px">路徑被拒絕 (Permission Denied):</span><br>' +
                      '<code style="background:#fff;padding:2px 6px;border-radius:4px;font-weight:bold;color:#b91c1c">' + path + '</code><br>' +
                      '<span style="font-size:12px;margin-top:8px;display:block">請檢查 Firebase Rules 是否包含此節點。</span>';
      document.body.appendChild(div);
      setTimeout(function() { div.remove(); }, 10000);
    }
  });

  function hideOverlay() {
    var w = document.getElementById('qauth-overlay');
    if (w) w.remove();
  }

  function showOverlay() {
    if (document.getElementById('qauth-overlay')) return;
    var wrap = document.createElement('div');
    wrap.id = 'qauth-overlay';
    wrap.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.94);display:flex;align-items:center;justify-content:center;z-index:2147483647;font-family:"Microsoft JhengHei",sans-serif';
    wrap.innerHTML =
      '<div style="background:#fff;padding:32px;border-radius:12px;width:360px;box-shadow:0 20px 25px -5px rgba(0,0,0,.1)">' +
      '<h3 style="margin:0 0 20px;font-size:20px;font-weight:bold;color:#1e293b">KTMC Queue 登入</h3>' +
      '<label style="font-size:13px;color:#64748b;font-weight:500">帳號 (Email 或 Username)</label>' +
      '<input id="qa-id" style="width:100%;margin:6px 0 16px;padding:10px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box" autocomplete="username">' +
      '<label style="font-size:13px;color:#64748b;font-weight:500">密碼 Password</label>' +
      '<input id="qa-pw" type="password" style="width:100%;margin:6px 0 20px;padding:10px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box" autocomplete="current-password">' +
      '<div id="qa-err" style="color:#ef4444;font-size:13px;min-height:18px;margin-bottom:10px"></div>' +
      '<button id="qa-ok" style="width:100%;padding:12px;background:#2563eb;color:#fff;border:0;border-radius:6px;font-size:15px;font-weight:600;cursor:pointer">登入 Sign in</button>' +
      '</div>';
    document.body.appendChild(wrap);

    function go() {
      var id = document.getElementById('qa-id').value;
      var pw = document.getElementById('qa-pw').value;
      var errEl = document.getElementById('qa-err');
      var btn = document.getElementById('qa-ok');
      errEl.textContent = ''; btn.disabled = true; btn.textContent = '驗證中...';
      resolveEmail(id).then(function(email) {
        return firebase.auth().signInWithEmailAndPassword(email, pw);
      }).then(function() {
        hideOverlay();
      }).catch(function(err) {
        var msg = (err && err.message) || '登入失敗';
        if (msg.indexOf('auth/') >= 0) msg = '帳號或密碼錯誤';
        errEl.textContent = msg; btn.disabled = false; btn.textContent = '登入 Sign in';
      });
    }

    document.getElementById('qa-ok').onclick = go;
    document.getElementById('qa-pw').onkeydown = function(e) { if (e.key === 'Enter') go(); };
    setTimeout(function() { var el = document.getElementById('qa-id'); if (el) el.focus(); }, 0);
  }

  function init() {
    if (typeof firebase === 'undefined' || !firebase.auth) { setTimeout(init, 100); return; }
    var originalSignIn = firebase.auth().signInWithEmailAndPassword.bind(firebase.auth());
    firebase.auth().signInWithEmailAndPassword = function(emailOrUsername, password) {
      return resolveEmail(emailOrUsername).then(function(realEmail) { return originalSignIn(realEmail, password); });
    };
    firebase.auth().onAuthStateChanged(function(user) { if (user) hideOverlay(); else showOverlay(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  return {};
})();
