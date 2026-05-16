const PASSWORD = "lineup";

const state = {
  dictionary: null,
  videos: [],
  pickerMode: "agent",
  filters: {
    search: "",
    map: "",
    agent: "",
    skill: "",
    side: "",
    category: "",
    purpose: "",
    verified: false,
    sort: "newest",
  },
};

const $ = (id) => document.getElementById(id);

const platformLabels = {
  youtube: "YouTube",
  tiktok: "TikTok",
  x: "X",
  other: "URL",
};

let activePlayer = null;
let youtubeApiReady = null;

function loadYoutubeApi() {
  if (youtubeApiReady) return youtubeApiReady;
  youtubeApiReady = new Promise((resolve) => {
    if (window.YT?.Player) {
      resolve(window.YT);
      return;
    }
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof previous === "function") previous();
      resolve(window.YT);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    document.head.append(script);
  });
  return youtubeApiReady;
}

function initLock() {
  const unlocked = localStorage.getItem("lineup-unlocked") === "true";
  $("lockScreen").classList.toggle("hidden", unlocked);
  $("app").classList.toggle("hidden", !unlocked);

  $("passForm").addEventListener("submit", (event) => {
    event.preventDefault();
    if ($("passInput").value === PASSWORD) {
      localStorage.setItem("lineup-unlocked", "true");
      $("lockScreen").classList.add("hidden");
      $("app").classList.remove("hidden");
      return;
    }
    $("passError").textContent = "パスワードが違います。";
  });

  $("logoutButton").addEventListener("click", () => {
    localStorage.removeItem("lineup-unlocked");
    location.reload();
  });
}

async function loadData() {
  const [dictionary, videos] = await Promise.all([
    fetch("data/valorant-dictionary.json").then((res) => res.json()),
    fetch("data/videos.json").then((res) => res.json()),
  ]);
  state.dictionary = dictionary;
  state.videos = videos;
}

function option(value, label) {
  const item = document.createElement("option");
  item.value = value;
  item.textContent = label;
  return item;
}

function populateFilters() {
  $("mapFilter").replaceChildren(option("", "すべて"));
  state.dictionary.maps.forEach((map) => $("mapFilter").append(option(map.name, displayMap(map.name))));

  updateAgentPicker();
  updateSkillPicker();
  renderAgentQuickGrid();

  $("mapStrip").replaceChildren(...state.dictionary.maps.map((map) => {
    const button = document.createElement("button");
    button.className = "map-tile";
    button.type = "button";
    button.dataset.map = map.name;
    button.innerHTML = `<img src="${map.splash}" alt=""><span>${displayMap(map.name)}</span>`;
    button.addEventListener("click", () => {
      state.filters.map = map.name;
      $("mapFilter").value = map.name;
      resetContextFilters();
      render();
    });
    return button;
  }));
}

function selectedAgent() {
  return state.dictionary.agents.find((agent) => agent.name === state.filters.agent);
}

function selectedSkill() {
  return skillsForCurrentAgent().find((skill) => skill.name === state.filters.skill);
}

function skillsForCurrentAgent() {
  const agent = selectedAgent();
  if (agent) return agent.abilities;
  const skills = state.dictionary.agents.flatMap((item) => item.abilities);
  return [...new Map(skills.map((skill) => [skill.name, skill])).values()];
}

function platformLabel(platform) {
  return platformLabels[platform] || "URL";
}

function resetContextFilters() {
  state.filters.side = "";
  state.filters.category = "";
  state.filters.purpose = "";
  syncSideButtons();
}

function openPicker(mode = "agent") {
  state.pickerMode = mode;
  renderPicker();
  $("agentDialog").showModal();
}

function renderPicker() {
  if (state.pickerMode === "skill") {
    renderSkillGrid();
    return;
  }
  renderAgentGrid();
}

function renderAgentGrid() {
  $("pickerEyebrow").textContent = "AGENT SELECT";
  $("pickerTitle").textContent = "エージェント選択";
  $("backPicker").classList.add("hidden");

  const allButton = document.createElement("button");
  allButton.className = "agent-option";
  allButton.type = "button";
  allButton.innerHTML = `<div class="agent-all">ALL</div><span>すべて</span>`;
  allButton.addEventListener("click", () => {
    selectAgent("");
    $("agentDialog").close();
  });

  const buttons = state.dictionary.agents.map((agent) => {
    const button = document.createElement("button");
    button.className = "agent-option";
    button.type = "button";
    button.dataset.agent = agent.name;
    button.innerHTML = `<img src="${agent.icon}" alt=""><span>${escapeHtml(agent.name)}</span>`;
    button.addEventListener("click", () => {
      selectAgent(agent.name);
      state.pickerMode = "skill";
      renderPicker();
    });
    return button;
  });

  $("pickerGrid").replaceChildren(allButton, ...buttons);
  markActivePicker();
}

function renderSkillGrid() {
  const agent = selectedAgent();
  $("pickerEyebrow").textContent = agent ? agent.name.toUpperCase() : "ABILITY SELECT";
  $("pickerTitle").textContent = agent ? `${agent.name} のスキル選択` : "スキル選択";
  $("backPicker").classList.remove("hidden");

  const allButton = document.createElement("button");
  allButton.className = "agent-option";
  allButton.type = "button";
  allButton.innerHTML = `<div class="agent-all">ALL</div><span>すべて</span>`;
  allButton.addEventListener("click", () => selectSkill(""));

  const buttons = skillsForCurrentAgent().map((skill) => {
    const button = document.createElement("button");
    button.className = "agent-option";
    button.type = "button";
    button.dataset.skill = skill.name;
    button.innerHTML = `<img src="${skill.icon}" alt=""><span>${escapeHtml(displaySkill(skill.name))}</span>`;
    button.addEventListener("click", () => selectSkill(skill.name));
    return button;
  });

  $("pickerGrid").replaceChildren(allButton, ...buttons);
  markActivePicker();
}

function renderAgentQuickGrid() {
  const allButton = document.createElement("button");
  allButton.type = "button";
  allButton.className = "agent-quick";
  allButton.classList.toggle("active", !state.filters.agent);
  allButton.title = "すべて";
  allButton.innerHTML = "<span>ALL</span>";
  allButton.addEventListener("click", () => selectAgent(""));

  const buttons = state.dictionary.agents.map((agent) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "agent-quick";
    button.classList.toggle("active", state.filters.agent === agent.name);
    button.title = agent.name;
    button.dataset.agent = agent.name;
    button.innerHTML = `<img src="${agent.icon}" alt="${escapeHtml(agent.name)}">`;
    button.addEventListener("click", () => selectAgent(agent.name));
    return button;
  });

  $("agentQuickGrid").replaceChildren(allButton, ...buttons);
}

function selectAgent(agentName) {
  state.filters.agent = agentName;
  state.filters.skill = "";
  resetContextFilters();
  updateAgentPicker();
  updateSkillPicker();
  renderAgentQuickGrid();
  render();
}

function selectSkill(skillName) {
  state.filters.skill = skillName;
  updateSkillPicker();
  $("agentDialog").close();
  render();
}

function markActivePicker() {
  document.querySelectorAll(".agent-option").forEach((button) => {
    if (state.pickerMode === "skill") {
      button.classList.toggle("active", (button.dataset.skill || "") === state.filters.skill);
    } else {
      button.classList.toggle("active", (button.dataset.agent || "") === state.filters.agent);
    }
  });
}

function updateAgentPicker() {
  const agent = selectedAgent();
  $("agentPickerLabel").textContent = agent ? agent.name : "すべて";
  $("agentPickerIcon").innerHTML = agent ? `<img src="${agent.icon}" alt="">` : "";
  document.querySelectorAll(".agent-quick").forEach((button) => {
    button.classList.toggle("active", (button.dataset.agent || "") === state.filters.agent);
  });
}

function updateSkillPicker() {
  const skill = selectedSkill();
  $("skillPickerLabel").textContent = skill ? displaySkill(skill.name) : "すべて";
  $("skillPickerIcon").innerHTML = skill ? `<img src="${skill.icon}" alt="">` : "";
}

function bindFilters() {
  $("searchInput").addEventListener("input", (event) => {
    state.filters.search = event.target.value.trim().toLowerCase();
    render();
  });
  $("mapFilter").addEventListener("change", (event) => {
    state.filters.map = event.target.value;
    resetContextFilters();
    render();
  });
  $("agentPickerButton").addEventListener("click", () => openPicker("agent"));
  $("skillPickerButton").addEventListener("click", () => openPicker(selectedAgent() ? "skill" : "agent"));
  $("closeAgentDialog").addEventListener("click", () => $("agentDialog").close());
  $("backPicker").addEventListener("click", () => {
    state.pickerMode = "agent";
    renderPicker();
  });
  $("verifiedFilter").addEventListener("change", (event) => {
    state.filters.verified = event.target.checked;
    render();
  });
  $("sortSelect").addEventListener("change", (event) => {
    state.filters.sort = event.target.value;
    render();
  });
  document.querySelectorAll(".segmented button").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".segmented button").forEach((item) => item.classList.remove("active"));
      button.classList.add("active");
      state.filters.side = button.dataset.side;
      state.filters.category = "";
      render();
    });
  });
}

function findAgent(name) {
  return state.dictionary.agents.find((agent) => agent.name === name);
}

function findMap(name) {
  return state.dictionary.maps.find((map) => map.name === name);
}

function findSkill(agentName, skillName) {
  const agent = findAgent(agentName);
  return agent?.abilities.find((skill) => skill.name === skillName);
}

function displayAgent(name) {
  return findAgent(name)?.name || name;
}

function displayMap(name) {
  return findMap(name)?.label || name;
}

function displaySkill(name) {
  if (!name) return "";
  return state.dictionary.agents
    .flatMap((agent) => agent.abilities)
    .find((skill) => skill.name === name)?.label || name;
}

function sideLabel(side) {
  return state.dictionary.sides.find((item) => item.id === side)?.label || side;
}

function categoryLabel(video) {
  return [sideLabel(video.side), video.site].filter(Boolean).join(" ");
}

function sideTone(side) {
  if (side === "attack") return "tone-attack";
  if (side === "defense") return "tone-defense";
  return "tone-any";
}

function matches(video) {
  const f = state.filters;
  const haystack = [
    video.title,
    video.map,
    displayMap(video.map),
    video.agent,
    displayAgent(video.agent),
    video.skill,
    displaySkill(video.skill),
    video.site,
    video.location,
    video.purpose,
    categoryLabel(video),
    video.memo,
  ].join(" ").toLowerCase();

  return (!f.search || haystack.includes(f.search))
    && (!f.map || video.map === f.map)
    && (!f.agent || video.agent === f.agent)
    && (!f.skill || video.skill === f.skill)
    && (!f.side || video.side === f.side)
    && (!f.category || categoryLabel(video) === f.category)
    && (!f.purpose || video.purpose === f.purpose)
    && (!f.verified || video.verified);
}

function sorted(videos) {
  return [...videos].sort((a, b) => {
    if (state.filters.sort === "rating") return Number(b.rating || 0) - Number(a.rating || 0);
    if (state.filters.sort === "verified") return Number(Boolean(b.verified)) - Number(Boolean(a.verified));
    return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
  });
}

function tiktokThumbFallback() {
  return `<div class="tiktok-thumb" aria-label="TikTok"><span>♪</span><strong>TikTok</strong></div>`;
}

function thumbMarkup(video) {
  if (video.thumbnail) return `<img src="${escapeHtml(video.thumbnail)}" alt="">`;
  if (video.platform === "tiktok" || String(video.url || "").includes("tiktok.com")) return tiktokThumbFallback();
  return `<div class="thumb-placeholder">参考画像なし</div>`;
}

function card(video) {
  const agent = findAgent(video.agent);
  const skill = findSkill(video.agent, video.skill);
  const node = document.createElement("article");
  node.className = "card";
  node.tabIndex = 0;
  node.innerHTML = `
    <div class="thumb">
      ${thumbMarkup(video)}
      <span class="platform">${escapeHtml(platformLabel(video.platform))}</span>
    </div>
    <div class="card-body">
      <h3 class="card-title">${escapeHtml(video.title)}</h3>
      <div class="card-meta">
        <span class="chip">${escapeHtml(displayMap(video.map) || "")}</span>
        <span class="chip">${agent?.icon ? `<img src="${agent.icon}" alt="">` : ""}${escapeHtml(displayAgent(video.agent) || "")}</span>
        ${video.skill ? `<span class="chip">${skill?.icon ? `<img src="${skill.icon}" alt="">` : ""}${escapeHtml(displaySkill(video.skill))}</span>` : ""}
        <span class="chip site-chip ${sideTone(video.side)}">${escapeHtml(categoryLabel(video))}</span>
        ${video.location ? `<span class="chip">${escapeHtml(video.location)}</span>` : ""}
        ${video.verified ? `<span class="chip verified">検証済み</span>` : ""}
      </div>
      <div class="card-actions">
        <span></span>
        <button class="card-button" type="button">詳細</button>
      </div>
    </div>
  `;
  node.addEventListener("click", () => openDetail(video));
  node.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") openDetail(video);
  });
  node.querySelector(".card-button").addEventListener("click", (event) => {
    event.stopPropagation();
    openDetail(video);
  });
  return node;
}

function youtubeEmbed(url) {
  try {
    const parsed = new URL(url);
    let id = "";
    if (parsed.hostname.includes("youtu.be")) id = parsed.pathname.slice(1);
    if (parsed.hostname.includes("youtube.com")) id = parsed.searchParams.get("v") || "";
    const start = parsed.searchParams.get("t") || parsed.searchParams.get("start") || "";
    const seconds = start.endsWith("s") ? start.slice(0, -1) : start;
    if (!id) return "";
    const params = new URLSearchParams({
      controls: "0",
      disablekb: "1",
      enablejsapi: "1",
      fs: "0",
      iv_load_policy: "3",
      modestbranding: "1",
      origin: location.origin,
      playsinline: "1",
      rel: "0",
    });
    if (seconds) params.set("start", seconds);
    return `https://www.youtube.com/embed/${id}?${params.toString()}`;
  } catch {
    return "";
  }
}

function tiktokId(url) {
  try {
    const parsed = new URL(url);
    const match = parsed.pathname.match(/\/video\/(\d+)/);
    return match?.[1] || "";
  } catch {
    return "";
  }
}

function tiktokEmbed(url) {
  const id = tiktokId(url);
  if (!id) return "";
  const params = new URLSearchParams({
    controls: "1",
    description: "0",
    music_info: "0",
    rel: "0",
  });
  return `https://www.tiktok.com/player/v1/${id}?${params.toString()}`;
}

function openDetail(video) {
  destroyActivePlayer();
  const map = findMap(video.map);
  const agent = findAgent(video.agent);
  const skill = findSkill(video.agent, video.skill);
  const embed = video.platform === "youtube" ? youtubeEmbed(video.url) : "";
  const tikTokEmbed = video.platform === "tiktok" ? tiktokEmbed(video.url) : "";
  $("detailBody").innerHTML = `
    <div class="detail-layout">
      <div>
        <div class="video-frame">
          ${embed ? `<iframe id="youtubePlayer" src="${embed}" allow="autoplay; encrypted-media" allowfullscreen title="${escapeHtml(video.title)}"></iframe>` : tikTokEmbed ? `<iframe class="tiktok-player" src="${tikTokEmbed}" allow="fullscreen; autoplay; encrypted-media" allowfullscreen title="${escapeHtml(video.title)}"></iframe>` : thumbMarkup(video)}
        </div>
      </div>
      <div class="detail-info">
        <p class="eyebrow">${escapeHtml(platformLabel(video.platform))}</p>
        <h2>${escapeHtml(video.title)}</h2>
        <div class="card-meta">
          <span class="chip">${map?.icon ? `<img src="${map.icon}" alt="">` : ""}${escapeHtml(displayMap(video.map) || "")}</span>
          <span class="chip">${agent?.icon ? `<img src="${agent.icon}" alt="">` : ""}${escapeHtml(displayAgent(video.agent) || "")}</span>
          ${video.skill ? `<span class="chip">${skill?.icon ? `<img src="${skill.icon}" alt="">` : ""}${escapeHtml(displaySkill(video.skill))}</span>` : ""}
          <span class="chip site-chip ${sideTone(video.side)}">${escapeHtml(categoryLabel(video))}</span>
          ${video.location ? `<span class="chip">${escapeHtml(video.location)}</span>` : ""}
          ${video.verified ? `<span class="chip verified">検証済み</span>` : ""}
        </div>
        <p class="memo">${escapeHtml(video.memo || "メモはありません。")}</p>
        ${embed ? `
          <div class="player-controls" aria-label="動画操作">
            <button type="button" data-player="start">開始位置</button>
            <button type="button" data-player="back3">-3秒</button>
            <button type="button" data-player="forward3">+3秒</button>
            <button type="button" data-player="back5">-5秒</button>
            <button type="button" data-player="toggle">再生/一時停止</button>
            <button type="button" data-player="forward5">+5秒</button>
          </div>
        ` : ""}
        <p><a class="card-button" href="${video.url}" target="_blank" rel="noopener">動画を開く</a></p>
      </div>
    </div>
  `;
  $("detailDialog").showModal();
  if (embed) setupYoutubeControls();
}

async function setupYoutubeControls() {
  const YT = await loadYoutubeApi();
  activePlayer = new YT.Player("youtubePlayer");
  const startSeconds = getYoutubeStartSeconds(activePlayer.getIframe()?.src || "");
  document.querySelectorAll("[data-player]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!activePlayer?.getCurrentTime) return;
      const action = button.dataset.player;
      if (action === "start") {
        activePlayer.seekTo(startSeconds, true);
      }
      if (action === "back3") {
        activePlayer.seekTo(Math.max(0, activePlayer.getCurrentTime() - 3), true);
      }
      if (action === "forward3") {
        activePlayer.seekTo(activePlayer.getCurrentTime() + 3, true);
      }
      if (action === "back5") {
        activePlayer.seekTo(Math.max(0, activePlayer.getCurrentTime() - 5), true);
      }
      if (action === "forward5") {
        activePlayer.seekTo(activePlayer.getCurrentTime() + 5, true);
      }
      if (action === "toggle") {
        const state = activePlayer.getPlayerState();
        if (state === YT.PlayerState.PLAYING) activePlayer.pauseVideo();
        else activePlayer.playVideo();
      }
    });
  });
}

function getYoutubeStartSeconds(url) {
  try {
    return Number(new URL(url).searchParams.get("start") || 0);
  } catch {
    return 0;
  }
}

function destroyActivePlayer() {
  if (activePlayer?.destroy) activePlayer.destroy();
  activePlayer = null;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function render() {
  const videos = sorted(state.videos.filter(matches));
  $("cards").replaceChildren(...videos.map(card));
  $("totalCount").textContent = `${state.videos.length} 件`;
  $("resultSummary").textContent = `${videos.length} 件表示中`;
  $("emptyMessage").classList.toggle("hidden", videos.length !== 0);
  updateMapTiles();
  renderQuickFilters();
}

function updateMapTiles() {
  document.querySelectorAll(".map-tile").forEach((tile) => {
    tile.classList.toggle("active", tile.dataset.map === state.filters.map);
  });
}

function renderQuickFilters() {
  const withoutSideAndCategory = state.videos.filter((video) => {
    const savedSide = state.filters.side;
    const savedCategory = state.filters.category;
    const savedPurpose = state.filters.purpose;
    state.filters.side = "";
    state.filters.category = "";
    state.filters.purpose = "";
    const ok = matches(video);
    state.filters.side = savedSide;
    state.filters.category = savedCategory;
    state.filters.purpose = savedPurpose;
    return ok;
  });

  const sideCounts = new Map();
  withoutSideAndCategory.forEach((video) => {
    sideCounts.set(video.side, (sideCounts.get(video.side) || 0) + 1);
  });

  const sideButtons = ["attack", "defense"].map((side) => quickButton({
    label: sideLabel(side),
    count: sideCounts.get(side) || 0,
    active: state.filters.side === side,
    tone: sideTone(side),
    onClick: () => {
      state.filters.side = state.filters.side === side ? "" : side;
      state.filters.category = "";
      syncSideButtons();
      render();
    },
  }));

  $("sideQuickFilters").replaceChildren(...sideButtons);

  const categoryBase = withoutSideAndCategory.filter((video) => !state.filters.side || video.side === state.filters.side);
  const categories = new Map();
  categoryBase.forEach((video) => {
    const label = categoryLabel(video);
    categories.set(label, (categories.get(label) || 0) + 1);
  });

  const categoryButtons = [...categories.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], "ja"))
    .map(([label, count]) => quickButton({
      label,
      count,
      active: state.filters.category === label,
      tone: label.startsWith("攻め") ? "tone-attack" : label.startsWith("守り") ? "tone-defense" : "tone-any",
      onClick: () => {
        state.filters.category = state.filters.category === label ? "" : label;
        render();
      },
    }));

  $("categoryQuickFilters").replaceChildren(...categoryButtons);

  const purposeBase = state.videos.filter((video) => {
    const savedPurpose = state.filters.purpose;
    state.filters.purpose = "";
    const ok = matches(video);
    state.filters.purpose = savedPurpose;
    return ok;
  });
  const purposes = new Map();
  purposeBase.forEach((video) => {
    if (video.purpose) purposes.set(video.purpose, (purposes.get(video.purpose) || 0) + 1);
  });
  const purposeButtons = [...purposes.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], "ja"))
    .map(([label, count]) => quickButton({
      label,
      count,
      active: state.filters.purpose === label,
      tone: "tone-purpose",
      onClick: () => {
        state.filters.purpose = state.filters.purpose === label ? "" : label;
        render();
      },
    }));
  $("purposeQuickFilters").replaceChildren(...purposeButtons);
}

function quickButton({ label, count, active, tone = "", onClick }) {
  const button = document.createElement("button");
  button.className = `quick-chip ${tone}`;
  button.classList.toggle("active", active);
  button.type = "button";
  button.innerHTML = `<span>${escapeHtml(label)}</span><small>${count}</small>`;
  button.addEventListener("click", onClick);
  return button;
}

function syncSideButtons() {
  document.querySelectorAll(".segmented button").forEach((button) => {
    button.classList.toggle("active", button.dataset.side === state.filters.side);
  });
  if (!state.filters.side) {
    document.querySelector('.segmented button[data-side=""]')?.classList.add("active");
  }
}

async function main() {
  initLock();
  await loadData();
  populateFilters();
  bindFilters();
  $("closeDialog").addEventListener("click", () => $("detailDialog").close());
  $("detailDialog").addEventListener("close", () => {
    destroyActivePlayer();
    $("detailBody").replaceChildren();
  });
  render();
}

main().catch((error) => {
  console.error(error);
  document.body.innerHTML = `<pre>${escapeHtml(error.message)}</pre>`;
});
