/* Local leaderboard storage and dialog. The game reports one completed race. */
var trackLeaderboard = (function () {
  'use strict';
  var storageKey = 'pixel-campus-track-leaderboard-v1';
  var dialog = document.getElementById('trackLeaderboard');
  var table = document.getElementById('leaderboardTable');
  var rows = document.getElementById('leaderboardRows');
  var empty = document.getElementById('leaderboardEmpty');
  var nickname = document.getElementById('leaderboardName');
  var notice = document.getElementById('leaderboardNotice');
  var limit = 10;
  var data = { name: '', scores: [] };
  var latest = null;
  var storageFailed = false;

  function cleanName(value) {
    return typeof value === 'string' ? value.trim().slice(0, 16) : '';
  }

  function compare(a, b) {
    return a.time - b.time || a.date - b.date;
  }

  function read() {
    if (storageFailed) return;
    try {
      var saved = JSON.parse(localStorage.getItem(storageKey));
      if (saved && Array.isArray(saved.scores)) {
        var migrated = false;
        data = {
          name: cleanName(saved.name),
          scores: saved.scores.filter(function (row) {
            return row && Number.isInteger(row.time) && row.time > 0 &&
              Number.isFinite(row.speed) && row.speed >= 0 &&
              Number.isFinite(row.date) && Number.isFinite(new Date(row.date).getTime());
          }).map(function (row) {
            // 旧记录按物理速度 ×3.6 存的，新标尺是 ×0.9，一次性换算。
            if (!row.spd2) { row.speed *= 0.25; row.spd2 = true; migrated = true; }
            return row;
          }).sort(compare).slice(0, limit)
        };
        if (migrated) save();
      }
    } catch (err) { }
  }

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(data));
      notice.textContent = '';
    } catch (err) {
      storageFailed = true;
      notice.textContent = '浏览器无法保存，成绩仅在当前页面保留。';
    }
  }

  function render() {
    rows.replaceChildren();
    empty.hidden = data.scores.length > 0;
    table.hidden = data.scores.length === 0;
    data.scores.forEach(function (score, i) {
      var tr = rows.insertRow();
      if (latest && score.time === latest.time && score.date === latest.date) tr.className = 'leaderboardLatest';
      var date = new Date(score.date);
      var cells = [
        String(i + 1), cleanName(score.name) || '本机玩家',
        (score.time / 100).toFixed(2) + ' 秒', score.speed.toFixed(1),
        (date.getMonth() + 1) + '/' + date.getDate()
      ];
      cells.forEach(function (value) { tr.insertCell().textContent = value; });
    });
  }

  function open() {
    if (dialog.open) return;
    read();
    nickname.value = data.name;
    render();
    dialog.showModal();
  }

  function close() { dialog.close(); }

  document.getElementById('leaderboardBtn').addEventListener('click', open);
  document.getElementById('resultLeaderboardBtn').addEventListener('click', open);
  document.getElementById('leaderboardClose').addEventListener('click', close);
  dialog.addEventListener('keydown', function (e) {
    // 防止输入昵称时触发跑步快捷键或离开操场。
    e.stopPropagation();
  });
  document.getElementById('leaderboardNameForm').addEventListener('submit', function (e) {
    e.preventDefault();
    read();
    data.name = cleanName(nickname.value);
    nickname.value = data.name;
    save();
    if (!notice.textContent) notice.textContent = '下场将使用「' + (data.name || '本机玩家') + '」。';
  });

  return {
    record: function (seconds, peakSpeed) {
      var time = Math.round(seconds * 100);
      if (!Number.isFinite(time) || time <= 0 || !Number.isFinite(peakSpeed) || peakSpeed < 0) return;
      read();
      latest = { time: time, speed: peakSpeed, spd2: true, date: Date.now(), name: data.name || '本机玩家' };
      data.scores.push(latest);
      data.scores.sort(compare);
      data.scores = data.scores.slice(0, limit);
      save();
    }
  };
})();

