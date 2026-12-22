/* qauth.js - 終極無感注入版 (自動攔截並轉換 Username) */
(function() {
  var DB = 'https://ktmc-queue-system-default-rtdb.asia-southeast1.firebasedatabase.app';

  function isEmail(s) { return s && s.indexOf('@') > 0; }
  function key(s) { return s.trim().toLowerCase(); }

  function resolveEmail(id) {
    if (isEmail(id)) return Promise.resolve(id.trim());
    return fetch(DB + '/usernames/' + encodeURIComponent(key(id)) + '.json')
      .then(function(r) { 
        if (!r.ok) throw new Error('Network error');
        return r.json(); 
      })
      .then(function(j) {
        if (!j || !j.email) throw new Error('找不到此用戶名 Username not found');
        return j.email;
      });
  }

  function init() {
    if (typeof firebase === 'undefined' || !firebase.auth) {
      setTimeout(init, 100); return;
    }
    
    // 劫持 Firebase 原生的登入方法，讓原有的 auth.js 無縫支援 Username
    var originalSignIn = firebase.auth().signInWithEmailAndPassword.bind(firebase.auth());
    firebase.auth().signInWithEmailAndPassword = function(emailOrUsername, password) {
      return resolveEmail(emailOrUsername).then(function(realEmail) {
        return originalSignIn(realEmail, password);
      });
    };
    
    console.log('[QAuth] Username login support injected.');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  
  window.QAuth = { resolveEmail: resolveEmail };
})();
