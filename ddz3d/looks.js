/* 玩家形象：**只由昵称决定**。
   ------------------------------------------------------------------
   为什么不把形象放进协议里传：三个人必须看到同一个人长得一样。
   昵称在房间里是唯一的、而且大家都拿得到，所以拿昵称当种子算一套配方，
   谁的机器算都是同一张脸 —— 不用改中继协议，也不会出现"他那边是红衣服、
   我这边是蓝衣服"。

   配色区间故意收窄（皮肤 5 档、头发 6 种、衣服 8 色），保证随便哪个昵称
   拼出来都不刺眼、也不会糊进教室的暖色墙面。 */

const SKIN = ['#f2d0ac', '#e0ae87', '#c98f66', '#a8714d', '#8d5f42'];
const HAIR_STYLE = ['short', 'mid', 'long', 'ponytail', 'bun', 'twintails'];
const HAIR_COLOR = ['#2b2320', '#3c291f', '#5a3c28', '#1d1a18', '#7a4a2a', '#4a3524'];
const EYE = ['round', 'narrow', 'dot'];
const EYE_COLOR = ['#238d9a', '#5a4632', '#3a5f8a', '#6b4a7a', '#2f6b45'];
const CLOTH = ['#4874cb', '#ee822f', '#4fae7a', '#c8543e', '#8a63c9', '#d4a03a', '#3f8fa8', '#b5567e'];
const CLOTH_ALT = ['#f6f1e2', '#3a2f28', '#e8e2d2', '#243040'];
const PATTERN = ['solid', 'stripe'];
const PANTS = ['#2f4f8f', '#5b3a26', '#33404f', '#3f3a34', '#4a4458'];
const ACC = ['none', 'none', 'none', 'glasses', 'cap', 'scarf'];

/* FNV-1a，逐字符累加：同一个昵称永远得到同一串数 */
function hashOf(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/* 同一个种子连着取多档，别让"皮肤和头发"总是同进同退 */
function tap(h, i, n) {
  let x = (h ^ (i * 0x9e3779b1)) >>> 0;
  x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d) >>> 0;
  x ^= x >>> 12; x = Math.imul(x, 0x297a2d39) >>> 0;
  x ^= x >>> 15;
  return (x >>> 0) % n;
}

const FIXED = {
  '左家 · 机器人': { skin: '#e0ae87', hairStyle: 'short', hairColor: '#3c291f', eye: 'round', eyeColor: '#238d9a', cloth: '#4874cb', clothAlt: '#f6f1e2', clothPattern: 'stripe', pants: '#2f4f8f', acc: 'none', accColor: '#b67a56', packColor: '#b4552f' },
  '右家 · 机器人': { skin: '#e8c49c', hairStyle: 'bun', hairColor: '#2b2320', eye: 'narrow', eyeColor: '#5a4632', cloth: '#ee822f', clothAlt: '#3a2f28', clothPattern: 'solid', pants: '#5b3a26', acc: 'none', accColor: '#b67a56', packColor: '#b4552f' },
  /* 剧情牌局：两个保安（藏青制服 + 帽，同老丁配色） */
  '保安甲': { skin: '#e0ae87', hairStyle: 'short', hairColor: '#a8afb8', eye: 'narrow', eyeColor: '#3a5f8a', cloth: '#2b3a5e', clothAlt: '#3a4a6e', clothPattern: 'solid', pants: '#1e2a3e', acc: 'cap', accColor: '#1e2a3e', packColor: '#2b3a5e' },
  '保安乙': { skin: '#e8c49c', hairStyle: 'short', hairColor: '#8f97a2', eye: 'round', eyeColor: '#2f6b45', cloth: '#2b3a5e', clothAlt: '#3a4a6e', clothPattern: 'solid', pants: '#1e2a3e', acc: 'cap', accColor: '#1e2a3e', packColor: '#2b3a5e' },
};

const memo = new Map();
export function lookFromName(name) {
  const key = String(name || '玩家');
  if (memo.has(key)) return memo.get(key);
  const fixed = FIXED[key];
  if (fixed) { memo.set(key, fixed); return fixed; }
  const h = hashOf(key);
  const look = {
    skin: SKIN[tap(h, 1, SKIN.length)],
    hairStyle: HAIR_STYLE[tap(h, 2, HAIR_STYLE.length)],
    hairColor: HAIR_COLOR[tap(h, 3, HAIR_COLOR.length)],
    eye: EYE[tap(h, 4, EYE.length)],
    eyeColor: EYE_COLOR[tap(h, 5, EYE_COLOR.length)],
    cloth: CLOTH[tap(h, 6, CLOTH.length)],
    clothAlt: CLOTH_ALT[tap(h, 7, CLOTH_ALT.length)],
    clothPattern: PATTERN[tap(h, 8, PATTERN.length)],
    pants: PANTS[tap(h, 9, PANTS.length)],
    acc: ACC[tap(h, 10, ACC.length)],
    accColor: '#b67a56',
    packColor: '#b4552f',
  };
  memo.set(key, look);
  return look;
}

export const accentOf = (name) => lookFromName(name).cloth;
