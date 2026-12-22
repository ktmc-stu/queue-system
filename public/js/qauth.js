/* qauth.js — Username or Email login guard (Improved Error Handling) */
window.QAuth = (function () {
  var DB = 'https://ktmc-queue-system-default-rtdb.asia-southeast1.firebasedatabase.app';

  // 檢查是否為 Email (包含 @)
  function isEmail(s) { return s && s.indexOf('@') > 0; }
  function key(s) { return s.trim().toLowerCase(); }

  function resolveEmail(id) {
    id = id.trim();
    // 如果是 Email，直接返回，不查詢資料庫
    if (isEmail(id)) {
      return Promise.resolve(id);
    }
    // 如果不是 Email，當作 Username 查詢
    return fetch(DB + '/usernames/' + encodeURIComponent(key(id)) + '.json')
      .then(function (r) { 
        if (!r.ok) throw new Error('Network error');
        return r.json(); 
      })
      .then(function (j) {
        if (!j || !j.email) throw new Error('找不到此用戶名，請直接使用 Email 登入 (Username not found, please use your Email)');
        return j.email;
      });
  }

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
      '<input id="qa-id" style="width:100%;margin:6px 0 16px;padding:10px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box" autocomplete="username" placeholder="name@example.com">' +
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
      
      if (!id || !pw) {
        errEl.textContent = '請輸入帳號和密碼 Please enter ID and password';
        return;
      }

      errEl.textContent = '';
      btn.disabled = true; btn.textContent = '驗證中...';
      
      resolveEmail(id).then(function (email) {
        return firebase.auth().signInWithEmailAndPassword(email, pw);
      }).then(function () {
        hideOverlay();
      }).catch(function (err) {
        var msg = (err && err.message) || '登入失敗';
        // 翻譯常見的 Firebase 錯誤，讓使用者知道確切原因
        if (msg.indexOf('auth/invalid-credential') >= 0 || msg.indexOf('auth/wrong-password') >= 0 || msg.indexOf('auth/user-not-found') >= 0) {
          msg = 'Email 或密碼錯誤 (Invalid email or password)';
        } else if (msg.indexOf('auth/too-many-requests') >= 0) {
          msg = '嘗試次數過多，請稍後再試 (Too many attempts)';
        } else if (msg.indexOf('Username not found') >= 0) {
          msg = '找不到此用戶名，請直接使用 Email 登入';
        }
        errEl.textContent = msg;
        btn.disabled = false; btn.textContent = '登入 Sign in';
      });
    }

    document.getElementById('qa-ok').onclick = go;
    document.getElementById('qa-pw').onkeydown = function (e) { if (e.key === 'Enter') go(); };
    setTimeout(function () { var el = document.getElementById('qa-id'); if (el) el.focus(); }, 0);
  }

  function init() {
    try {
      if (typeof firebase === 'undefined' || !firebase.apps || !firebase.apps.length) { setTimeout(init, 100); return; }
      firebase.auth().onAuthStateChanged(function (user) {
        if (user) hideOverlay(); else showOverlay();
      });
    } catch (e) { setTimeout(init, 100); }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  return {};
})();
