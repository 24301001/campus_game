/* Analog joystick shared by the two story dorm rooms. */
(function () {
  if (!window.matchMedia || !matchMedia('(max-width:700px), (pointer:coarse)').matches) return;
  var root = document.createElement('div');
  root.id = 'dormMobile';
  root.setAttribute('aria-label', '手机宿舍操作');
  root.innerHTML = '<div id="dormStick" role="group" aria-label="拖动轮盘移动">' +
    '<div id="dormStickGuide" aria-hidden="true">✦</div>' +
    '<div id="dormStickThumb" aria-hidden="true"></div>' +
    '</div><button type="button" id="dormInteract">互动</button>';
  document.body.appendChild(root);

  var stick = root.querySelector('#dormStick');
  var thumb = root.querySelector('#dormStickThumb');
  var pointer = null;
  var api = null;
  function getApi() {
    api = window.__stage1 && window.__stage1.mobile;
    return api;
  }
  function setAxis(x, y) {
    if (getApi()) api.moveAxis(x, y);
  }
  function updateStick(e) {
    var box = stick.getBoundingClientRect();
    var dx = e.clientX - (box.left + box.width / 2);
    var dy = e.clientY - (box.top + box.height / 2);
    var radius = box.width * 0.34;
    var distance = Math.hypot(dx, dy);
    var travel = Math.min(distance, radius);
    var nx = distance ? dx / distance : 0;
    var ny = distance ? dy / distance : 0;
    var power = travel < 7 ? 0 : Math.min(1, (travel - 7) / (radius - 7));
    thumb.style.transform = 'translate(' + Math.round(nx * travel) + 'px,' + Math.round(ny * travel) + 'px)';
    stick.classList.toggle('active', power > 0);
    setAxis(nx * power, -ny * power);
  }
  function releaseStick() {
    if (pointer === null) return;
    pointer = null;
    thumb.style.transform = 'translate(0,0)';
    stick.classList.remove('active');
    setAxis(0, 0);
  }
  stick.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (pointer !== null) return;
    pointer = e.pointerId;
    stick.setPointerCapture(e.pointerId);
    updateStick(e);
  });
  stick.addEventListener('pointermove', function (e) {
    if (e.pointerId !== pointer) return;
    e.preventDefault();
    updateStick(e);
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (type) {
    stick.addEventListener(type, function (e) { if (e.pointerId === pointer) releaseStick(); });
  });
  window.addEventListener('blur', releaseStick);
  document.addEventListener('visibilitychange', function () { if (document.hidden) releaseStick(); });

  root.querySelector('#dormInteract').addEventListener('click', function () {
    if (getApi()) api.interact();
  });
  var lookPointer = null, lastX = 0, lastY = 0;
  document.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'touch' || e.target.tagName !== 'CANVAS') return;
    lookPointer = e.pointerId; lastX = e.clientX; lastY = e.clientY;
  });
  document.addEventListener('pointermove', function (e) {
    if (e.pointerId !== lookPointer || !getApi()) return;
    api.look(e.clientX - lastX, e.clientY - lastY);
    lastX = e.clientX; lastY = e.clientY;
  });
  document.addEventListener('pointerup', function (e) { if (e.pointerId === lookPointer) lookPointer = null; });
  document.addEventListener('pointercancel', function (e) { if (e.pointerId === lookPointer) lookPointer = null; });
})();
