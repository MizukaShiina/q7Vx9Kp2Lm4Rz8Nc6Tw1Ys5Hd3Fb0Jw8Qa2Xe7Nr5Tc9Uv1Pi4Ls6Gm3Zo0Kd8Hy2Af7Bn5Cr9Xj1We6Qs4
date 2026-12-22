// Loads skins/<name>/skin.css and skin.js. ?skin=name in the address beats config.js.
(() => {
  const asked = new URLSearchParams(location.search).get('skin') || window.GS_CONFIG.skin || '';
  const name = /^[\w-]+$/.test(asked) ? asked : 'default';
  window.GS_SKIN = {};
  window.GS_SKIN_DIR = 'skins/' + name + '/';
  document.write('<link rel="stylesheet" href="' + window.GS_SKIN_DIR + 'skin.css">');
  document.write('<script src="' + window.GS_SKIN_DIR + 'skin.js"><\/script>');
  document.write('<script src="skin-apply.js"><\/script>');
})();
