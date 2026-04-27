import { state } from "../state.js";
import { COZE_CONFIG } from "../config.js";
import { escapeHtml } from "../utils.js";
import { loadPoems, savePoems } from "./store.js";
import {
  dataURLtoFile,
  uploadImageToCoze,
  callCozeWorkflow,
  callCozeReview,
} from "./coze-stream-client.js";
import { renderReview } from "./review-renderer.js";

export function bindPoetryView() {
  /* ---------- DOM 引用 ---------- */
  const titleInput = document.querySelector("#poemTitle");
  const authorInput = document.querySelector("#poemAuthor");
  const bodyInput = document.querySelector("#poemBody");
  const resetBtn = document.querySelector("#poemReset");
  const reviewBtn = document.querySelector("#poemGetReview");
  const nextBtn = document.querySelector("#poemNext");
  const modeSwitch = document.querySelector("#modeSwitch");
  const reviewEmpty = document.querySelector("#reviewEmpty");
  const reviewContent = document.querySelector("#reviewContent");
  const gardenThumb = document.querySelector("#gardenThumb");
  const gardenThumbWrap = document.querySelector("#gardenThumbWrap");
  const elementTagList = document.querySelector("#elementTagList");
  const aiGeneratePanel = document.querySelector("#aiGeneratePanel");
  const btnUseCanvas = document.querySelector("#btnUseCanvas");
  const btnUploadImage = document.querySelector("#btnUploadImage");
  const poemImageFile = document.querySelector("#poemImageFile");
  const aiGenerateStatus = document.querySelector("#aiGenerateStatus");

  if (!titleInput || !bodyInput) return;

  let currentMode = "manual";

  /* ---------- 模式切换 ---------- */
  function updateModeUI() {
    if (aiGeneratePanel) {
      aiGeneratePanel.hidden = currentMode !== "ai";
    }
    if (bodyInput) {
      bodyInput.placeholder = currentMode === "ai"
        ? "点击上方按钮获取墨韵推荐，或在此自由创作……"
        : "在此挥洒笔墨，写下你的园林诗意……";
    }
  }

  if (modeSwitch) {
    modeSwitch.querySelectorAll(".mode-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        modeSwitch.querySelectorAll(".mode-btn").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        currentMode = btn.dataset.mode;
        updateModeUI();
      });
    });
  }

  /* ---------- 墨韵图片推荐 ---------- */
  function setGenerateStatus(text, isError) {
    if (!aiGenerateStatus) return;
    aiGenerateStatus.textContent = text;
    aiGenerateStatus.className = "ai-generate-status" + (isError ? " is-error" : "");
  }

  async function generatePoemFromImage(imageBase64) {
    if (!imageBase64) {
      setGenerateStatus("请先提供园林图片", true);
      return;
    }
    setGenerateStatus("墨韵正在看图题诗，请稍候……");
    if (btnUseCanvas) btnUseCanvas.disabled = true;
    if (btnUploadImage) btnUploadImage.disabled = true;

    try {
      if (!COZE_CONFIG.enabled || !COZE_CONFIG.token || COZE_CONFIG.token.includes("xxxxxxxx")) {
        await new Promise((r) => setTimeout(r, 1200));
        const demoText = "碧瓦朱檐映水开，\n曲桥通处藕花开。\n凭栏欲问江南梦，\n一笛斜阳入画来。";
        bodyInput.value = demoText;
        setGenerateStatus("（演示数据）已为你推荐一首园林小诗，可自由修改。");
        return;
      }

      setGenerateStatus("正在上传图片……");
      const file = dataURLtoFile(imageBase64, "garden.png");
      const fileId = await uploadImageToCoze(file);

      setGenerateStatus("墨韵正在看图题诗，请稍候……");
      let finalText = "";
      await callCozeWorkflow(fileId, "七言绝句", (text, isDone) => {
        finalText = text;
        if (isDone && text) {
          bodyInput.value = text;
          setGenerateStatus("墨韵已根据园林画面为你推荐诗词，可自由修改。");
        }
      });

      if (!finalText) {
        setGenerateStatus("未获取到诗词内容，请重试", true);
      }
    } catch (err) {
      setGenerateStatus(`生成失败：${err.message}`, true);
    } finally {
      if (btnUseCanvas) btnUseCanvas.disabled = false;
      if (btnUploadImage) btnUploadImage.disabled = false;
    }
  }

  if (btnUseCanvas) {
    btnUseCanvas.addEventListener("click", () => {
      if (!state.renderer || !state.scene || !state.camera) {
        setGenerateStatus("请先造园，再获取截图", true);
        return;
      }
      try {
        state.renderer.render(state.scene, state.camera);
        const dataUrl = state.renderer.domElement.toDataURL("image/png");
        generatePoemFromImage(dataUrl);
      } catch {
        setGenerateStatus("截图失败，请重试", true);
      }
    });
  }

  if (btnUploadImage && poemImageFile) {
    btnUploadImage.addEventListener("click", () => poemImageFile.click());
    poemImageFile.addEventListener("change", () => {
      const file = poemImageFile.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (e) => generatePoemFromImage(e.target.result);
      reader.onerror = () => setGenerateStatus("图片读取失败", true);
      reader.readAsDataURL(file);
    });
  }

  /* ---------- 园林缩略图 ---------- */
  function refreshGardenThumb() {
    if (!gardenThumb || !state.renderer || !state.scene || !state.camera) return;
    try {
      state.renderer.render(state.scene, state.camera);
      const dataUrl = state.renderer.domElement.toDataURL("image/png");
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = 320;
        canvas.height = 240;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        gardenThumb.getContext("2d")?.drawImage(canvas, 0, 0, gardenThumb.width, gardenThumb.height);
      };
      img.src = dataUrl;
    } catch {
      // ignore
    }
  }

  if (gardenThumb) {
    gardenThumb.width = 320;
    gardenThumb.height = 240;
    setTimeout(refreshGardenThumb, 500);
  }

  if (gardenThumbWrap) {
    gardenThumbWrap.addEventListener("click", () => {
      if (!state.renderer || !state.scene || !state.camera) return;
      state.renderer.render(state.scene, state.camera);
      const dataUrl = state.renderer.domElement.toDataURL("image/png");
      const overlay = document.createElement("div");
      overlay.style.cssText = "position:fixed;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.7);cursor:zoom-out;";
      overlay.innerHTML = `<img src="${dataUrl}" style="max-width:90vw;max-height:90vh;border-radius:8px;box-shadow:0 8px 32px rgba(0,0,0,0.3);" />`;
      overlay.addEventListener("click", () => overlay.remove());
      document.body.appendChild(overlay);
    });
  }

  /* ---------- 元素清单标签 ---------- */
  function refreshElementTags() {
    if (!elementTagList) return;
    if (!state.instances.length) {
      elementTagList.innerHTML = `<span class="tag-empty">暂无元素</span>`;
      return;
    }
    const names = [...new Set(state.instances.map((i) => i.name.split(" ")[0]))];
    elementTagList.innerHTML = names
      .map((n) => `<span class="tag-item">${escapeHtml(n)}</span>`)
      .join("");
  }

  const observer = new MutationObserver((mutations) => {
    mutations.forEach((m) => {
      if (m.attributeName === "data-tab" && state.appShell.dataset.tab === "poetry") {
        refreshElementTags();
        refreshGardenThumb();
      }
    });
  });
  observer.observe(state.appShell, { attributes: true });

  /* ---------- 保存诗词 ---------- */
  function collectVerses() {
    const text = bodyInput.value.trim();
    return text ? text.split(/\n+/) : [];
  }

  function resetEditor() {
    titleInput.value = "";
    authorInput.value = "";
    bodyInput.value = "";
    reviewEmpty.hidden = false;
    reviewContent.hidden = true;
    reviewContent.innerHTML = "";
  }

  if (resetBtn) {
    resetBtn.addEventListener("click", resetEditor);
  }

  /* ---------- 墨韵点评 ---------- */
  if (reviewBtn) {
    reviewBtn.addEventListener("click", async () => {
      const verses = collectVerses();
      if (!verses.length) {
        alert("请先写下诗句哦~");
        return;
      }

      const poemText = verses.join("\n") + "\n";
      const originalHtml = reviewBtn.innerHTML;
      reviewBtn.disabled = true;
      reviewBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="spin"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg> 点评中…`;

      try {
        if (!COZE_CONFIG.enabled || !COZE_CONFIG.token) {
          await new Promise((r) => setTimeout(r, 800));
          renderReview(reviewContent, reviewEmpty, "意境：诗句描绘了园林中亭台水榭的静谧之美，画面感较强。\n\n用词：\"石桥\"、\"竹林\"等意象选择恰当，符合古典园林审美。\n\n韵律：四句押韵自然，读来朗朗上口。\n\n总体：一首不错的园林小诗，建议第三句可适当增加动态意象，让画面更生动。");
          return;
        }

        await callCozeReview(poemText, (text, isDone) => {
          if (isDone) renderReview(reviewContent, reviewEmpty, text);
        });
      } catch (err) {
        reviewContent.innerHTML = `<p style="color:#c54132">点评失败：${escapeHtml(err.message)}</p>`;
        reviewEmpty.hidden = true;
        reviewContent.hidden = false;
      } finally {
        reviewBtn.disabled = false;
        reviewBtn.innerHTML = originalHtml;
      }
    });
  }

  /* ---------- 下一步 ---------- */
  if (nextBtn) {
    nextBtn.addEventListener("click", () => {
      const verses = collectVerses();
      if (!verses.length) {
        alert("请先完成诗词创作~");
        return;
      }
      const title = titleInput.value.trim() || "无题";
      const author = authorInput.value.trim() || "匿名";
      const poems = loadPoems();
      poems.push({
        id: Date.now(),
        title,
        body: verses.join("\n"),
        author,
        date: new Date().toLocaleDateString("zh-CN"),
      });
      savePoems(poems);

      const habitatTab = document.querySelector('[data-tab="habitat"]');
      if (habitatTab) habitatTab.click();
      else alert("诗作已保存！\n\n" + verses.join("\n"));
    });
  }
}
