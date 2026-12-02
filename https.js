/* هدایت اجباری HTTP → HTTPS (هم‌زمان با HSTS/سرور). این فایل باید اولین اسکریپت صفحه باشد. */
(function () {
  var h = location.hostname;
  if (location.protocol === 'http:' && h !== 'localhost' && h !== '127.0.0.1' && h.indexOf('192.168.') !== 0) {
    location.replace('https://' + location.host + location.pathname + location.search + location.hash);
    return;
  }
  document.documentElement.className += ' js';
})();
