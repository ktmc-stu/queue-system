/* qauth.js — username OR email login, session via refresh token */
window.QAuth = (function () {
  var API = 'AIzaSyDMBiSM4oGSDE3khRISIxthDCJJTLaxxm8';
  var DB  = 'https://ktmc-queue-system-default-rtdb.asia-southeast1.firebasedatabase.app';
  function isEmail(s) { return s.indexOf('@') >= 0; }
  function key(s) { return s.trim().toLowerCase(); }
  function jfetch(url, opt) { return fetch(url, opt).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); }); }
  function resolveEmail(id) {
    if (isEmail(id)) return Promise.resolve(id.trim());
    return jfetch(DB + '/usernames/' + encodeURIComponent(key(id)) + '.json').then(function (r) {
      if (!r.ok || !r.j || !r.j.email) throw new Error('找不到用戶名 Username not found');
      return r.j.email;
    });
  }
  function signIn(id, pass) {
    return resolveEmail(id).then(function (email) {
      return jfetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + API, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email, password: pass, returnSecureToken: true })
      }).then(function (r) {
        if (!r.ok) throw new Error((r.j && r.j.error && r.j.error.message) || 'Login failed');
        return { token: r.j.idToken, uid: r.j.localId, email: email, refresh: r.j.refreshToken };
      });
    });
  }
  function profile(token, uid) {
    return Promise.all([
      jfetch(DB + '/users/' + uid + '.json?auth=' + token),
      jfetch(DB + '/admins/' + uid + '.json?auth=' + token)
    ]).then(function (rs) {
      var u = rs[0].j || {}, a = rs[1].j;
      var role = u.role || ''; if (a === true) role = 'head';
      var status = (role === 'head' || role === 'admin') ? 'approved' : (u.status || 'none');
      return { token: token, uid: uid, email: u.email || '', name: u.name || '', username: u.username || '',
               role: role, status: status, approved: status === 'approved',
               isAdmin: role === 'admin' || role === 'head', isHead: role === 'head' };
    });
  }
  function save(s) { localStorage.setItem('qauth_session', JSON.stringify(s)); }
  function trySession() {
    var s = null; try { s = JSON.parse(localStorage.getItem('qauth_session') || 'null'); } catch (e) { }
    if (!s || !s.refresh) return Promise.resolve(null);
    return jfetch('https://securetoken.googleapis.com/v1/token?key=' + API, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(s.refresh)
    }).then(function (r) {
      if (!r.ok || !r.j.id_token) return null;
      save({ email: s.email, uid: r.j.user_id || s.uid, refresh: r.j.refresh_token || s.refresh });
      return profile(r.j.id_token, r.j.user_id || s.uid);
    }).catch(function () { return null; });
  }
  function overlay(done) {
    var wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;inset:0;background:#0b1220ee;display:flex;align-items:center;justify-content:center;z-index:9999;font-family:"Microsoft JhengHei",sans-serif';
    wrap.innerHTML = '<div style="background:#fff;padding:28px;border-radius:10px;width:340px">' +
      '<h3 style="margin:0 0 14px">登入 Login</h3>' +
      '<label style="font-size:13px">用戶名或電郵 Username or Email</label>' +
      '<input id="qa-id" style="width:100%;margin:4px 0 10px;padding:8px" autocomplete="username">' +
      '<label style="font-size:13px">密碼 Password</label>' +
      '<input id="qa-pw" type="password" style="width:100%;margin:4px 0 14px;padding:8px" autocomplete="current-password">' +
      '<div id="qa-err" style="color:#b91c1c;font-size:12px;min-height:16px"></div>' +
      '<button id="qa-ok" style="width:100%;padding:10px;background:#0a63cc;color:#fff;border:0;border-radius:6px;font-size:15px">登入 Sign in</button></div>';
    document.body.appendChild(wrap);
    function go() {
      document.getElementById('qa-err').textContent = '';
      signIn(document.getElementById('qa-id').value, document.getElementById('qa-pw').value).then(function (s) {
        save({ email: s.email, uid: s.uid, refresh: s.refresh });
        return profile(s.token, s.uid);
      }).then(function (g) {
        if (!g.approved) { document.getElementById('qa-err').textContent = '帳戶未批准 (' + g.status + ')'; return; }
        document.body.removeChild(wrap); done(g);
      }).catch(function (e) { document.getElementById('qa-err').textContent = e.message || String(e); });
    }
    document.getElementById('qa-ok').onclick = go;
    document.getElementById('qa-pw').onkeydown = function (e) { if (e.key === 'Enter') go(); };
    document.getElementById('qa-id').focus();
  }
  function start(cb) { trySession().then(function (g) { if (g) return cb(g); overlay(cb); }); }
  function setUsername(token, uid, name, email) {
    var k = key(name);
    return jfetch(DB + '/usernames/' + encodeURIComponent(k) + '.json?auth=' + token, { method: 'PUT', body: JSON.stringify({ uid: uid, email: email }) })
      .then(function () { return jfetch(DB + '/users/' + uid + '/username.json?auth=' + token, { method: 'PUT', body: JSON.stringify(k) }); });
  }
  return { start: start, signIn: signIn, profile: profile, setUsername: setUsername, resolveEmail: resolveEmail, DB: DB, API: API };
})();
