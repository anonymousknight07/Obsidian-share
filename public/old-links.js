// Notes used to open at "/", which is now the home page. Send those links on to the app.
if (/[?&]content=/.test(location.search) || /^#1[pe]\./.test(location.hash)) {
  location.replace('./app/' + location.search + location.hash);
}
