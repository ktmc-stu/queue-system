window.QAuth = (function () {
    var DB = 'https://ktmc-queue-system-default-rtdb.asia-southeast1.firebasedatabase.app';

    function isEmail(s) { return s.indexOf('@') >= 0; }
    function key(s) { return s.trim().toLowerCase(); }

    // Resolve username to email via REST API (usernames node is public read)
    function resolveEmail(id) {
        if (isEmail(id)) return Promise.resolve(id.trim());
        return fetch(DB + '/usernames/' + encodeURIComponent(key(id)) + '.json')
            .then(function(r) { return r.json(); })
            .then(function(j) {
                if (!j || !j.email) throw new Error('找不到用戶名 Username not found');
                return j.email;
            });
    }

    function showOverlay() {
        if (document.getElementById('qauth-overlay')) return; // Prevent duplicates
        
        var wrap = document.createElement('div');
        wrap.id = 'qauth-overlay';
        wrap.style.cssText = 'position:fixed;inset:0;background:#0f172aee;display:flex;align-items:center;justify-content:center;z-index:99999;font-family:"Microsoft JhengHei",sans-serif';
        wrap.innerHTML = '<div style="background:#fff;padding:32px;border-radius:12px;width:360px;box-shadow:0 20px 25px -5px rgba(0,0,0,0.1)">' +
            '<h3 style="margin:0 0 20px;font-size:20px;font-weight:bold;color:#1e293b">KTMC Queue 登入</h3>' +
            '<label style="font-size:13px;color:#64748b;font-weight:500">帳號 (Email 或 Username)</label>' +
            '<input id="qa-id" style="width:100%;margin:6px 0 16px;padding:10px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box" autocomplete="username">' +
            '<label style="font-size:13px;color:#64748b;font-weight:500">密碼 Password</label>' +
            '<input id="qa-pw" type="password" style="width:100%;margin:6px 0 20px;padding:10px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box" autocomplete="current-password">' +
            '<div id="qa-err" style="color:#ef4444;font-size:13px;min-height:18px;margin-bottom:10px"></div>' +
            '<button id="qa-ok" style="width:100%;padding:12px;background:#2563eb;color:#fff;border:0;border-radius:6px;font-size:15px;font-weight:600;cursor:pointer">登入 Sign in</button>' +
            '</div>';
        document.body.appendChild(wrap);

        var go = function() {
            var id = document.getElementById('qa-id').value;
            var pw = document.getElementById('qa-pw').value;
            var errEl = document.getElementById('qa-err');
            var btn = document.getElementById('qa-ok');
            errEl.textContent = '';
            btn.disabled = true; btn.textContent = '驗證中...';

            resolveEmail(id).then(function(email) {
                // CRITICAL: Use Firebase SDK login so original auth.js detects the state change!
                return firebase.auth().signInWithEmailAndPassword(email, pw);
            }).then(function() {
                // Login successful, remove overlay and let original system take over
                wrap.remove(); 
            }).catch(function(err) {
                var msg = err.message || '登入失敗';
                if (msg.indexOf('auth/') >= 0) msg = '帳號或密碼錯誤';
                errEl.textContent = msg;
                btn.disabled = false; btn.textContent = '登入 Sign in';
            });
        };

        document.getElementById('qa-ok').onclick = go;
        document.getElementById('qa-pw').onkeydown = function(e) { if (e.key === 'Enter') go(); };
        document.getElementById('qa-id').focus();
    }

    function init() {
        // Ensure firebase is initialized
        if (typeof firebase === 'undefined' || !firebase.auth) {
            setTimeout(init, 100);
            return;
        }
        
        // Listen to Firebase Auth state
        firebase.auth().onAuthStateChanged(function(user) {
            if (!user) {
                showOverlay(); // Show custom login box if not logged in
            }
        });
    }

    // Run after DOM and Firebase are ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    return { resolveEmail: resolveEmail };
})();
