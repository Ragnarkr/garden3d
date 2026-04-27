import { COZE_CONFIG } from "../config.js";

function parseSSEBlock(block) {
  const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
  let eventName = "";
  const dataLines = [];
  for (const line of lines) {
    if (line.startsWith("event:")) eventName = line.slice(6).trim();
    else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
  }
  return { eventName, payload: dataLines.join("\n") };
}

export async function readSSE(response, handlers) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullContent = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() || "";

    for (const block of chunks) {
      const { eventName, payload } = parseSSEBlock(block);
      if (!payload) continue;
      try {
        const data = JSON.parse(payload);
        if (data.error_code && data.error_code !== 0) {
          throw new Error(data.error_message || `Coze 错误码 ${data.error_code}`);
        }
        if (data.code && data.code !== 0) {
          throw new Error(data.msg || `Coze 错误码 ${data.code}`);
        }
        const handler = handlers[eventName];
        if (handler) {
          const result = handler(data, fullContent);
          if (result?.content !== undefined) fullContent = result.content;
          if (result?.error) throw result.error;
        }
      } catch (e) {
        if (e instanceof Error && (e.message.includes("Coze") || e.message.includes("错误码") || e.message.includes("parameter"))) {
          throw e;
        }
      }
    }
  }
  return fullContent;
}

/** 将 base64 dataURL 转成 File 对象 */
export function dataURLtoFile(dataurl, filename) {
  const arr = dataurl.split(",");
  const mime = arr[0].match(/:(.*?);/)[1];
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) u8arr[n] = bstr.charCodeAt(n);
  return new File([u8arr], filename, { type: mime });
}

/** 上传图片到 Coze 获取 file_id */
export async function uploadImageToCoze(file) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("purpose", "workflow");

  const res = await fetch("https://api.coze.cn/v1/files/upload", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${COZE_CONFIG.token}`,
    },
    body: formData,
  });
  const json = await res.json();
  if (json.code && json.code !== 0) {
    throw new Error(json.msg || "图片上传失败");
  }
  const fileId = json.data?.id || json.id;
  if (!fileId) throw new Error("未获取到图片 file_id");
  return fileId;
}

/** 调用 Coze 工作流 stream_run */
export async function callCozeWorkflow(imageFileId, poemStyle, onChunk) {
  const res = await fetch(COZE_CONFIG.endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${COZE_CONFIG.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      workflow_id: COZE_CONFIG.workflowId,
      parameters: {
        user_image: { file_id: imageFileId },
        poem_style: poemStyle,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`请求失败 ${res.status}: ${errText}`);
  }

  let finalText = "";
  await readSSE(res, {
    Message: (data) => {
      if (typeof data.content === "string") {
        finalText = data.content;
        onChunk(finalText, true);
        return { content: finalText };
      }
    },
    Error: (data) => {
      if (data.error_message) {
        return { error: new Error(data.error_message) };
      }
    },
  });
  onChunk(finalText, true);
  return finalText;
}

/** 调用 Coze Bot v3/chat */
export async function callCozeBotChat(userMessage, onChunk) {
  const response = await fetch(`${COZE_CONFIG.endpoint.replace("/v1/workflow/stream_run", "/v3/chat")}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${COZE_CONFIG.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      bot_id: COZE_CONFIG.botId,
      user_id: "garden_user_" + Date.now(),
      stream: true,
      additional_messages: [
        { role: "user", content: userMessage, content_type: "text" },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`请求失败 ${response.status}: ${errText}`);
  }

  let fullContent = "";
  await readSSE(response, {
    "conversation.message.delta": (data) => {
      if (typeof data.content === "string") {
        fullContent += data.content;
        onChunk(fullContent, false);
        return { content: fullContent };
      }
    },
    "conversation.message.completed": (data) => {
      if (typeof data.content === "string") {
        fullContent = data.content;
        onChunk(fullContent, true);
        return { content: fullContent };
      }
    },
    "conversation.chat.completed": (data) => {
      if (typeof data.content === "string") {
        fullContent = data.content;
        onChunk(fullContent, true);
        return { content: fullContent };
      }
    },
  });
  onChunk(fullContent, true);
  return fullContent;
}

export async function callCozeReview(poemText, onChunk) {
  await callCozeBotChat(
    `请从意境、用词、韵律三个维度点评下面这首园林诗，最后给出总体评价和改进建议：\n\n${poemText}`,
    onChunk
  );
}
