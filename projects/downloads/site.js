const releases = [...window.aeroReleases].sort((a, b) =>
  b.version.localeCompare(a.version, "en", { numeric: true })
);
const platforms = {
  windows: { label: "Windows", requirements: "Windows 10 / 11 64 位。发布包将自带运行环境。" },
  macos: { label: "macOS", requirements: "芯片与系统支持范围随安装包公布。" }
};
const panel = document.querySelector("#platform-content");
const tabs = [...document.querySelectorAll("[data-platform]")];
const portablePreview = window.aeroPortablePreview;
const autoDownload = new URLSearchParams(location.search).get("download") === "portable";

function append(parent, tag, value, className) {
  const element = document.createElement(tag);
  if (value) element.textContent = value;
  if (className) element.className = className;
  parent.append(element);
  return element;
}

function renderChecksum(parent, checksum) {
  const details = append(parent, "details", "", "file-checksum");
  append(details, "summary", "文件校验");
  append(details, "p", "SHA256");
  append(details, "code", checksum);
}

function renderPortablePreview() {
  const card = append(panel, "div", "", "portable-card");
  append(card, "h3", "Windows 便携试跑版");
  const size = (portablePreview.size / 1000000).toFixed(1) + " MB";
  append(card, "p", "Windows 10 / 11 · 64 位 · ZIP · " + size, "package-meta");
  const actions = append(card, "div", "", "actions");
  const text = portablePreview.privatePreview ? "前往私有试跑下载" : "下载便携试跑版";
  const link = append(actions, "a", text, "button primary");
  link.href = portablePreview.url;
  if (portablePreview.privatePreview) {
    append(card, "p", "私有预览需要使用有访问权限的账号。公开下载源待接入。", "muted");
  } else if (portablePreview.hostedPage) {
    append(card, "p", "在 AeroTower 文件站校验后，ZIP 会进入浏览器的下载列表。", "muted");
  }
  const guide = append(actions, "a", "使用指南", "text-link");
  guide.href = "/projects/downloads/#guide";
  renderChecksum(card, portablePreview.sha256);

}

function selectPlatform(platform) {
  const current = platforms[platform];
  const release = releases.find(item => item.packages.some(pkg => pkg.platform === platform));
  tabs.forEach(tab => tab.setAttribute("aria-pressed", tab.dataset.platform === platform));
  panel.replaceChildren();
  if (release) {
    const packages = release.packages.filter(pkg => pkg.platform === platform);
    const header = append(panel, "div", "", "download-panel-header");
    append(header, "h3", current.label);
    const requirement = release.requirements?.[platform];
    if (requirement) append(header, "p", requirement, "download-meta");
    const options = append(panel, "div", "", "download-options");
    const footer = append(panel, "div", "", "download-panel-footer");
    const checksum = append(footer, "details", "", "download-checksums");
    append(checksum, "summary", "SHA-256 文件校验");
    for (const pkg of packages) {
      const row = append(options, "div", "", "download-option");
      const description = append(row, "div", "");
      append(description, "h4", pkg.name);
      append(description, "p", [pkg.versionLabel, pkg.size].filter(Boolean).join(" · "), "download-meta");
      const [main, ...mirrors] = pkg.links;
      const actions = append(row, "div", "", "download-actions");
      const button = append(actions, "a", main.label, "button download-link");
      button.href = main.url;
      for (const mirror of mirrors) {
        const link = append(actions, "a", mirror.label, "text-link download-mirror");
        link.href = mirror.url;
      }
      const entry = append(checksum, "div", "", "checksum-entry");
      append(entry, "strong", pkg.name);
      append(entry, "code", pkg.sha256);
    }
    return;
  }
  if (platform === "windows" && portablePreview) {
    renderPortablePreview();
    return;
  }
  append(panel, "h3", current.label);
  append(panel, "p", platform === "windows"
    ? "首发准备中。安装包和便携版将在发布后开放下载。"
    : "计划在 Windows 首发后更新。");
  append(panel, "p", current.requirements, "muted");
}

tabs.forEach(tab => tab.addEventListener("click", () => selectPlatform(tab.dataset.platform)));
const visitorPlatform = navigator.userAgentData?.platform || navigator.platform || "";
selectPlatform(!autoDownload && /^mac/i.test(visitorPlatform) ? "macos" : "windows");
if (autoDownload) panel.querySelector(".download-button")?.click();

const history = document.querySelector("#release-history");
if (window.aeroReleaseNotes.length) {
  history.replaceChildren();
  for (const release of window.aeroReleaseNotes) {
    const item = append(history, "article", "", "release-item");
    const date = append(item, "time", release.date);
    date.dateTime = release.date;
    append(item, "h3", release.title);
    const changes = append(item, "ul", "", "release-changes");
    release.changes.forEach(change => append(changes, "li", change));
    if (release.notice) append(item, "p", release.notice, "release-notice");
  }
}
if (window.aeroScreenshots.length) {
  const gallery = document.querySelector("#gallery");
  for (const image of window.aeroScreenshots) {
    const figure = append(gallery, "figure");
    const photo = append(figure, "img");
    photo.src = image.src;
    photo.alt = image.alt;
    photo.loading = "lazy";
    append(figure, "figcaption", image.caption);
  }
  gallery.hidden = false;
}

