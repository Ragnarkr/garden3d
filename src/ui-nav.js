import { state } from "./state.js";
import * as THREE from "three";
import { setSelection, addElementAt, updateCanvasStatus, replaceInstances } from "./instance-manager.js";
import { applyInstanceState } from "./instance-core.js";
import { elementFactories } from "./elements/index.js";
import { setCameraView } from "./interaction.js";
import { resize } from "./scene.js";

export function bindNavTabs() {
  const tabs = Array.from(document.querySelectorAll(".nav-tab[data-tab]"));
  const poetryView = document.querySelector("#poetryView");
  const homeView = document.querySelector("#homeView");
  const loading = document.querySelector("#viewportLoading");

  function showLoading() {
    if (!loading) return;
    loading.style.display = "flex";
    // 重置动画
    const fill = loading.querySelector(".loading-fill");
    if (fill) {
      fill.style.animation = "none";
      fill.offsetHeight; /* trigger reflow */
      fill.style.animation = "";
    }
  }

  function hideLoading() {
    if (!loading) return;
    loading.style.display = "none";
  }

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.tab;
      if (!target) return;
      tabs.forEach((t) => {
        t.classList.remove("is-active");
        t.removeAttribute("aria-current");
      });
      tab.classList.add("is-active");
      tab.setAttribute("aria-current", "page");
      state.appShell.dataset.tab = target;
      if (poetryView) {
        poetryView.hidden = target !== "poetry";
      }
      if (homeView) {
        homeView.hidden = target !== "home";
        if (target === "home") {
          updateHomeProgress();
        }
      }
      const habitatView = document.querySelector("#habitatView");
      if (habitatView) {
        habitatView.hidden = target !== "habitat";
      }
      const practiceView = document.querySelector("#practiceView");
      if (practiceView) {
        practiceView.hidden = target !== "practice";
      }

      // 切换到造园时显示加载条，等场景渲染后隐藏
      if (target === "forest" && loading) {
        showLoading();
        // viewport 从 display:none 恢复，必须重算 canvas 尺寸
        resize();
        // 等 CSS 进度条动画(1.2s)跑完，且至少一帧已渲染，再隐藏
        const fill = loading.querySelector(".loading-fill");
        if (fill) {
          fill.addEventListener(
            "animationend",
            () => {
              requestAnimationFrame(() => {
                hideLoading();
              });
            },
            { once: true }
          );
        } else {
          setTimeout(() => {
            requestAnimationFrame(hideLoading);
          }, 1200);
        }
      }
    });
  });
}

export function bindHomeView() {
  const homeCards = document.querySelectorAll(".home-card");

  homeCards.forEach((card) => {
    // 卡片内按钮点击跳转
    const btn = card.querySelector(".home-card-btn");
    if (btn) {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (card.classList.contains("is-locked")) return;
        const target = card.dataset.card;
        const tabBtn = document.querySelector(`[data-tab="${target}"]`);
        if (tabBtn) tabBtn.click();
      });
    }
    // 卡片整体也可点击
    card.addEventListener("click", () => {
      if (card.classList.contains("is-locked")) return;
      const target = card.dataset.card;
      const tabBtn = document.querySelector(`[data-tab="${target}"]`);
      if (tabBtn) tabBtn.click();
    });
  });

  // 墨韵老师：视频播完后消失
  const teacherVideo = document.querySelector("#teacherVideo");
  const teacherImg = document.querySelector("#teacherImg");
  const teacherFloat = document.querySelector(".home-float");
  if (teacherVideo) {
    teacherVideo.addEventListener("ended", () => {
      if (teacherFloat) teacherFloat.style.display = "none";
      else teacherVideo.style.display = "none";
    });

    // 浏览器阻止带声音自动播放时，用户点击页面任意位置后开启声音并重新播放
    const enableAudio = () => {
      if (teacherVideo.paused || teacherVideo.muted) {
        teacherVideo.muted = false;
        teacherVideo.play().catch(() => {});
      }
      document.removeEventListener("click", enableAudio);
    };
    document.addEventListener("click", enableAudio);
  }
}

export function getHomeState() {
  const poems = (() => {
    try {
      return JSON.parse(localStorage.getItem("garden_poems")) || [];
    } catch {
      return [];
    }
  })();
  return {
    forest: state.instances.length > 0,
    poetry: poems.length > 0,
    habitat: false,
    practice: false,
  };
}

export function updateHomeProgress() {
  const homeState = getHomeState();

  const forestCard = document.querySelector('[data-card="forest"]');
  const poetryCard = document.querySelector('[data-card="poetry"]');
  const habitatCard = document.querySelector('[data-card="habitat"]');
  const practiceCard = document.querySelector('[data-card="practice"]');

  [forestCard, poetryCard, habitatCard, practiceCard].forEach((c) => {
    if (c) {
      c.classList.remove("is-done", "is-locked");
      const lock = c.querySelector(".home-card-lock");
      if (lock) lock.hidden = true;
    }
  });

  if (forestCard) {
    forestCard.classList.toggle("is-done", homeState.forest);
  }
  if (poetryCard) {
    poetryCard.classList.toggle("is-done", homeState.poetry);
    if (!homeState.forest) {
      poetryCard.classList.add("is-locked");
    }
  }
  if (habitatCard) {
    habitatCard.classList.toggle("is-done", homeState.habitat);
    if (!homeState.poetry) {
      habitatCard.classList.add("is-locked");
    }
  }
  if (practiceCard) {
    practiceCard.classList.toggle("is-done", homeState.practice);
  }
}

export function bindInfoPanelActions() {
  document.querySelector("#toggleAllLabels").addEventListener("click", () => {
    if (!state.instances.length) return;
    const target = !state.instances[0].state.labelsVisible;
    for (const instance of state.instances) {
      instance.state.labelsVisible = target;
      applyInstanceState(instance);
    }
    if (state.selectedInstance) {
      document.querySelector("#labelsVisible").checked = target;
    }
  });

  document.querySelector("#saveCanvas").addEventListener("click", () => {
    const data = state.instances.map((instance) => ({
      id: instance.id,
      type: instance.type,
      name: instance.name,
      position: { x: instance.root.position.x, y: instance.root.position.y, z: instance.root.position.z },
      state: {
        explode: instance.state.explode,
        roofOpacity: instance.state.roofOpacity,
        labelsVisible: instance.state.labelsVisible,
        layers: { ...instance.state.layers },
      },
    }));
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `园林画布_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  document.querySelector("#clearCanvas").addEventListener("click", () => {
    if (!state.instances.length) return;
    openClearModal();
  });

  document.querySelector("#loadSampleSuzhou").addEventListener("click", loadSampleSuzhou);
  document.querySelector("#loadSampleQuyuan").addEventListener("click", loadSampleQuyuan);
  document.querySelector("#loadSampleYeyue").addEventListener("click", loadSampleYeyue);

  document.querySelector("#clearModalCancel").addEventListener("click", closeClearModal);
  document.querySelector("#clearModalConfirm").addEventListener("click", performClearCanvas);
}

export function openClearModal() {
  const overlay = document.querySelector("#clearModal");
  overlay.style.display = "flex";
  overlay.classList.add("is-open");
  overlay.setAttribute("aria-hidden", "false");
  document.querySelector("#clearModalCancel").focus();
}

export function closeClearModal() {
  const overlay = document.querySelector("#clearModal");
  overlay.style.display = "none";
  overlay.classList.remove("is-open");
  overlay.setAttribute("aria-hidden", "true");
}

export function performClearCanvas() {
  closeClearModal();
  replaceInstances([]);
}

export function loadSampleSuzhou() {
  loadSampleCore("苏州小景", [
    { type: "pavilion", pos: new THREE.Vector3(0, 0, 0), name: "亭子" },
    { type: "pineTree", pos: new THREE.Vector3(-4.5, -2.5, 0), name: "古松" },
    { type: "rockery", pos: new THREE.Vector3(5, -1, 0), name: "假山" },
    { type: "pond", pos: new THREE.Vector3(0, 6, 0), name: "池塘" },
    { type: "bridge", pos: new THREE.Vector3(0, 9.5, 0), name: "石桥" },
    { type: "bambooCluster", pos: new THREE.Vector3(-5.5, -4, 0), name: "竹林" },
    { type: "lotusPlant", pos: new THREE.Vector3(-2.5, 5, 0), name: "荷花" },
    { type: "stoneTable", pos: new THREE.Vector3(3.5, -2.5, 0), name: "石桌" },
  ]);
}

export function loadSampleQuyuan() {
  loadSampleCore("曲院风荷", [
    { type: "lotusPond", pos: new THREE.Vector3(0, 2, 0), name: "莲池" },
    { type: "pavilion", pos: new THREE.Vector3(-6, -3, 0), name: "荷亭" },
    { type: "bridge", pos: new THREE.Vector3(0, 7, 0), name: "曲桥" },
    { type: "willowTree", pos: new THREE.Vector3(-4, 8, 0), name: "垂柳" },
    { type: "willowTree", pos: new THREE.Vector3(4, 8, 0), name: "垂柳" },
    { type: "lotusPlant", pos: new THREE.Vector3(-2, 4, 0), name: "荷花" },
    { type: "lotusPlant", pos: new THREE.Vector3(2, 3, 0), name: "荷花" },
    { type: "lotusPlant", pos: new THREE.Vector3(-3, 1, 0), name: "荷花" },
    { type: "lotusPlant", pos: new THREE.Vector3(3, 5, 0), name: "荷花" },
    { type: "koiFish", pos: new THREE.Vector3(0, 2, 0), name: "锦鲤" },
    { type: "stoneLantern", pos: new THREE.Vector3(6, -2, 0), name: "石灯" },
    { type: "gardenPath", pos: new THREE.Vector3(-6, -6, 0), name: "曲径" },
    { type: "rockery", pos: new THREE.Vector3(7, 4, 0), name: "假山" },
    { type: "stream", pos: new THREE.Vector3(-8, 0, 0), name: "曲溪" },
    { type: "stoneTable", pos: new THREE.Vector3(-5, -5, 0), name: "石桌" },
    { type: "corridor", pos: new THREE.Vector3(-9, -3, 0), name: "回廊" },
  ]);
}

export function loadSampleYeyue() {
  loadSampleCore("夜月雅集", [
    { type: "fullMoon", pos: new THREE.Vector3(0, 12, 8), name: "满月" },
    { type: "crescentMoon", pos: new THREE.Vector3(-10, 14, 6), name: "弦月" },
    { type: "moonScene", pos: new THREE.Vector3(0, 6, 0), name: "月影" },
    { type: "pond", pos: new THREE.Vector3(0, 6, 0), name: "静池" },
    { type: "stoneTable", pos: new THREE.Vector3(-3, -2, 0), name: "石桌" },
    { type: "stoneLantern", pos: new THREE.Vector3(4, -3, 0), name: "石灯" },
    { type: "stoneLantern", pos: new THREE.Vector3(-6, 0, 0), name: "石灯" },
    { type: "corridor", pos: new THREE.Vector3(-7, 2, 0), name: "游廊" },
    { type: "pineTree", pos: new THREE.Vector3(-5, -5, 0), name: "古松" },
    { type: "bambooCluster", pos: new THREE.Vector3(5, -4, 0), name: "竹林" },
    { type: "bambooCluster", pos: new THREE.Vector3(7, -2, 0), name: "竹林" },
    { type: "mistHaze", pos: new THREE.Vector3(0, 0, 2), name: "薄雾" },
    { type: "skyCloud", pos: new THREE.Vector3(6, 16, 10), name: "浮云" },
    { type: "flyingBird", pos: new THREE.Vector3(-8, 15, 8), name: "飞鸟" },
    { type: "xuan", pos: new THREE.Vector3(8, 3, 0), name: "观月轩" },
    { type: "gardenPath", pos: new THREE.Vector3(0, -6, 0), name: "夜径" },
  ]);
}

function loadSampleCore(label, samples) {
  replaceInstances([]);

  for (const item of samples) {
    const createInstance = elementFactories[item.type];
    if (!createInstance) continue;
    const instance = createInstance({ id: state.nextInstanceId, position: item.pos });
    state.nextInstanceId += 1;
    state.instances.push(instance);
    state.scene.add(instance.root);
  }

  updateCanvasStatus();

  const status = document.querySelector("#statusReadout");
  if (status) {
    status.textContent = `已加载「${label}」样例，共 ${state.instances.length} 个元素`;
    status.style.color = "#2f6b52";
    setTimeout(() => {
      status.style.color = "";
      updateCanvasStatus();
    }, 3000);
  }
}
