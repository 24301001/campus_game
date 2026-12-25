// 每次正式发布后新增一项。字段和示例见维护说明。
window.aeroReleases = [
  {
    "version": "0.1.0",
    "date": "2026-12-01",
    "requirements": {
      "windows": "Windows 10 / 11 · 64 位"
    },
    "packages": [
      {
        "platform": "windows",
        "name": "正式安装版",
        "size": "EXE · 2.39 GB",
        "sha256": "08a5e98ebe276d276d899e98f45a0802dd5d88835d1dff6694e22fef5d91a277",
        "links": [
          {
            "label": "下载正式安装版",
            "url": "https://aerotower-downloads-1546935273.cos.ap-beijing.myqcloud.com/AeroTower-Setup-0.1.0-x64.exe",
            "primary": true
          }
        ],
        "versionLabel": "v0.1.0"
      },
      {
        "platform": "windows",
        "name": "便携试跑版",
        "size": "ZIP · 144.7 MB",
        "sha256": "8a16f9846bf80b9bdd2f3d267726d27420e8f82947e0efb67bf80b84d3beab16",
        "links": [
          {
            "label": "下载便携试跑版",
            "url": "https://github.com/LuKun-Zhang/AeroTower/releases/download/windows-portable-c170dcf/AeroTower-Windows-x64-Portable-c170dcf.zip"
          },
          {
            "label": "便携版备用下载（COS）",
            "url": "https://aerotower-downloads-1546935273.cos.ap-beijing.myqcloud.com/AeroTower-Windows-x64-Portable-c170dcf.zip"
          }
        ],
        "versionLabel": "c170dcf"
      }
    ]
  }
];
window.aeroPortablePreview = {
  "date": "2026-11-29",
  "size": 144722445,
  "sha256": "8a16f9846bf80b9bdd2f3d267726d27420e8f82947e0efb67bf80b84d3beab16",
  "url": "https://github.com/LuKun-Zhang/AeroTower/releases/download/windows-portable-c170dcf/AeroTower-Windows-x64-Portable-c170dcf.zip",
  "privatePreview": false,
  "hostedPage": false
};
// 安装包验收后添加实拍截图。每项包含 src、alt、caption。
window.aeroScreenshots = [];


window.aeroReleaseNotes = [
  {
    "date": "2026-12-01",
    "title": "Windows 正式安装版 v0.1.0",
    "changes": [
      "发布 Windows x64 安装包，可通过安装向导选择功能组件。",
      "提供可选的本地语言助手组件，包含 Qwen 1.5B 权重。"
    ],
    "notice": "安装包尚未签名，首次运行时 Windows 可能显示 SmartScreen 提示。"
  },
  {
    "date": "2026-11-29",
    "title": "Windows 便携试跑版",
    "changes": [
      "发布基于 c170dcf 构建的免安装 ZIP，解压后即可启动。",
      "加入实验中心，随包提供延误预测与恢复策略推荐小模型。"
    ]
  }
];
