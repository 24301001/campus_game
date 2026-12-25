// 宿舍手机操控层：仅在窄屏或触屏设备启用，动态创建左下摇杆与右下「互动」按钮，
// 通过 window.__stage1.mobile（moveAxis / look / interact）驱动 3D 宿舍里的移动、环视与交互。
/* Analog joystick shared by the two story dorm rooms. */
// 立即执行函数，内部变量不污染全局
(function () {
  // 只在窄屏或触屏环境运行；桌面端直接退出，不创建任何控件
  if (!window.matchMedia || !matchMedia('(max-width:700px), (pointer:coarse)').matches) return;
  // 创建根容器 #dormMobile，承载摇杆与互动按钮
  var root = document.createElement('div');
  root.id = 'dormMobile';
  root.setAttribute('aria-label', '手机宿舍操作');
  // 填充摇杆底座、中央装饰、拇指球以及「互动」按钮的 HTML 结构
  root.innerHTML = '<div id="dormStick" role="group" aria-label="拖动轮盘移动">' +
    '<div id="dormStickGuide" aria-hidden="true">✦</div>' +
    '<div id="dormStickThumb" aria-hidden="true"></div>' +
    '</div><button type="button" id="dormInteract">互动</button>';
  // 把控件挂到 document.body，外观样式由 mobile.css 提供
  document.body.appendChild(root);

  // 缓存摇杆底座、拇指球元素；pointer 为当前按住的触点 id，api 为 3D 宿舍控制接口
  var stick = root.querySelector('#dormStick');
  var thumb = root.querySelector('#dormStickThumb');
  var pointer = null;
  var api = null;
  // 获取 3D 宿舍暴露的手机控制接口 window.__stage1.mobile，取不到返回假值
  function getApi() {
    api = window.__stage1 && window.__stage1.mobile;
    return api;
  }
  // 把归一化后的移动轴写入移动接口：x/y 范围 -1~1，接口不存在时忽略
  function setAxis(x, y) {
    if (getApi()) api.moveAxis(x, y);
  }
  // 根据触点位置更新摇杆：输入 pointer 事件，计算相对底盘中心的偏移，限制在半径内移动拇指球，并按死区换算成 -1~1 的轴值传给移动接口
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
  // 松开摇杆：清除触点记录、拇指球归位、移除激活样式，并把移动轴归零
  function releaseStick() {
    if (pointer === null) return;
    pointer = null;
    thumb.style.transform = 'translate(0,0)';
    stick.classList.remove('active');
    setAxis(0, 0);
  }
  // pointerdown：按下摇杆时捕获该触点并立即更新方向
  stick.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (pointer !== null) return;
    pointer = e.pointerId;
    stick.setPointerCapture(e.pointerId);
    updateStick(e);
  });
  // pointermove：只有当前被捕获的触点移动时才更新摇杆
  stick.addEventListener('pointermove', function (e) {
    if (e.pointerId !== pointer) return;
    e.preventDefault();
    updateStick(e);
  });
  // 在 pointerup / pointercancel / lostpointercapture 时松开摇杆，防止卡住一直走
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (type) {
    stick.addEventListener(type, function (e) { if (e.pointerId === pointer) releaseStick(); });
  });
  // 窗口失焦时也松开摇杆
  window.addEventListener('blur', releaseStick);
  // 页面切到后台（不可见）时松开摇杆
  document.addEventListener('visibilitychange', function () { if (document.hidden) releaseStick(); });

  // 点击「互动」按钮：调用 3D 宿舍的交互接口
  root.querySelector('#dormInteract').addEventListener('click', function () {
    if (getApi()) api.interact();
  });
  // 画布触摸环视：lookPointer 记录环视触点 id，lastX/lastY 记录上一次位置
  var lookPointer = null, lastX = 0, lastY = 0;
  // 在画布上按下触摸时记录为环视触点及起点
  document.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'touch' || e.target.tagName !== 'CANVAS') return;
    lookPointer = e.pointerId; lastX = e.clientX; lastY = e.clientY;
  });
  // 环视触点拖动时把本帧位移（dx, dy）交给 api.look，并更新上一次位置
  document.addEventListener('pointermove', function (e) {
    if (e.pointerId !== lookPointer || !getApi()) return;
    api.look(e.clientX - lastX, e.clientY - lastY);
    lastX = e.clientX; lastY = e.clientY;
  });
  // 环视触点抬起或取消时结束环视
  document.addEventListener('pointerup', function (e) { if (e.pointerId === lookPointer) lookPointer = null; });
  document.addEventListener('pointercancel', function (e) { if (e.pointerId === lookPointer) lookPointer = null; });
})();
