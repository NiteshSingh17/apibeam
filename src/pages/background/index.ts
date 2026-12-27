import { io } from "socket.io-client";
import type { Socket } from "socket.io-client";

import {
  DEFAULT_API_BASE_URL,
  PROVIDERS,
  resolveBaseUrl,
} from "../shared/providers";
import type { ConnectionStatus, Provider, SettingsSchema } from "../shared/providers";

const buildProviderUrl = (provider: Provider, useTemporaryChat: boolean): string =>
  PROVIDERS[provider][useTemporaryChat ? "temporaryChat" : "newChat"];

let socketConnectionStatus: ConnectionStatus = {
  status: "disconnected",
  errorMessage: undefined,
};

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    chrome.tabs.create({
      url: chrome.runtime.getURL("src/pages/settings/index.html"),
    });
  }
});

const createNewRoom = () => {
  const roomId =
    Math.random().toString(36).substring(2, 15) +
    Math.random().toString(36).substring(2, 15);
  chrome.storage.local.set({ roomId: roomId }, function () {
    return roomId;
  });
  return roomId;
};

const getRoomId = () => {
  return new Promise((res) => {
    chrome.storage.local.get("roomId", function (settings) {
      let roomId;
      if (settings?.roomId) {
        roomId = settings.roomId;
      } else {
        roomId = createNewRoom();
      }
      res(roomId);
    });
  });
};

const getApiBaseUrl = async (): Promise<string> => {
  return new Promise((resolve) => {
    chrome.storage.local.get(["apiBaseUrl"], (result) => {
      resolve(resolveBaseUrl(result.apiBaseUrl as string | undefined));
    });
  });
};

const getProvider = async (): Promise<Provider> => {
  return new Promise((resolve) => {
    chrome.storage.local.get(["provider"], (result) => {
      const provider = result.provider as Provider;
      resolve(provider in PROVIDERS ? provider : "chatgpt");
    });
  });
};

const getUseTemporaryChat = async (): Promise<boolean> => {
  return new Promise((resolve) => {
    chrome.storage.local.get(["settings"], (result) => {
      const settings = result.settings as any;
      resolve(settings?.useTemporaryChat || false);
    });
  });
};

const getConnectUrl = async () => {
  const roomId = await getRoomId();
  const base = await getApiBaseUrl();
  return `${base}app/${roomId}`;
};

getRoomId();

// Each provider, and its temporary chat, gets its own tab.
const chatTabs = new Map<string, Promise<number>>();

// Requests each tab still has to answer, oldest first.
type WaitingRequest = { requestId?: string; receivedAt: number };
const waitingRequests = new Map<number, WaitingRequest[]>();
// The server gives up on a request after this long.
const REQUEST_TIMEOUT_MS = 60 * 1000;

const getWaitingRequests = (tabId: number) =>
  (waitingRequests.get(tabId) ?? []).filter(
    (request) => Date.now() - request.receivedAt < REQUEST_TIMEOUT_MS
  );

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Returns the open tab for this key, or opens one and gives it time to load. */
const getChatTab = (key: string, url: string): Promise<number> => {
  const previous = chatTabs.get(key);
  const find = async () => {
    const tabId = await previous?.catch(() => undefined);
    if (tabId !== undefined && (await chrome.tabs.get(tabId).then(Boolean, () => false))) {
      return tabId;
    }
    const tab = await chrome.tabs.create({ url, active: true });
    await wait(5000);
    return tab.id as number;
  };
  // Saved right away, so requests that arrive together share one tab.
  const current = find();
  chatTabs.set(key, current);
  return current;
};

const askTab = async (tabId: number, message: object, retries = 3): Promise<void> => {
  try {
    await chrome.tabs.sendMessage(tabId, message);
  } catch (error: any) {
    // The page's content script is not there yet, so nothing was sent.
    if (retries > 0 && error?.message?.includes('Receiving end does not exist')) {
      await wait(2000);
      return askTab(tabId, message, retries - 1);
    }
  }
};

const handleServerMessage = async (msg: any) => {
  const receivedAt = Date.now();
  // Options from the request's URL win over the saved settings.
  const requested = msg?.options ?? {};
  const provider: Provider =
    Object.keys(PROVIDERS).includes(requested.provider) ? requested.provider : await getProvider();
  const useTemporaryChat: boolean = requested.temporary ?? (await getUseTemporaryChat());

  const tabId = await getChatTab(
    `${provider}:${useTemporaryChat}`,
    buildProviderUrl(provider, useTemporaryChat)
  );

  waitingRequests.set(tabId, [
    ...getWaitingRequests(tabId),
    { requestId: msg?.requestId, receivedAt },
  ]);
  await askTab(tabId, { type: "ask_question", content: msg, useTemporaryChat });
};

chrome.tabs.onRemoved.addListener((tabId) => {
  waitingRequests.delete(tabId);
});
let socket: Socket | undefined;

const broadcastConnectionStatus = () => {
  const payload = {
    type: "get_connection_status",
    content: socketConnectionStatus,
  };
  try {
    chrome.runtime.sendMessage(payload, () => chrome.runtime.lastError);
  } catch {
  }
  chrome.tabs.query({}, (tabs) => {
    tabs.forEach((tab) => {
      if (tab.id) {
        chrome.tabs.sendMessage(
          tab.id,
          {
            type: "get_connection_status",
            content: socketConnectionStatus,
          },
          () => chrome.runtime.lastError // Ignore errors for tabs that don't listen
        );
      }
    });
  });
};

async function connectWS() {
  try {
    socketConnectionStatus.errorMessage = "";
    socketConnectionStatus.status = "pending";
    broadcastConnectionStatus();
    // Selectors from the last server may not suit this one; it sends its own.
    await chrome.storage.local.remove("providerConfig");
    socket = io(await getApiBaseUrl(), {
      transports: ["websocket"], // IMPORTANT for stability
      reconnection: true,
      reconnectionAttempts: 3,
    });

    socket.on("connect", async () => {
      const roomId = await getRoomId();
      socketConnectionStatus.status = "connected";
      socketConnectionStatus.errorMessage = "";
      broadcastConnectionStatus();
      const base = await getApiBaseUrl();
      await fetch(`${base}connect/${roomId}?socketId=${socket?.id}`);
    });

    socket.on("disconnect", () => {
      disconnectWS();
    });

    socket.on("connect_error", (err) => handleErrorOnConnect(err));
    socket.on("connect_failed", (err) => handleErrorOnConnect(err));

    // Where to find things on each provider's page, for the content scripts.
    socket.on("providerConfig", (providerConfig) => {
      chrome.storage.local.set({ providerConfig });
    });

    socket.on("serverMessage", (msg) => {
      handleServerMessage(msg).catch((error) =>
        console.error("ApiBeam: could not open the chat tab", error)
      );
    });
  } catch (e: any) {
    handleErrorOnConnect(e);
  }
}

const disconnectWS = () => {
  socket?.disconnect();
  socket = undefined;
  socketConnectionStatus.status = "disconnected";
  socketConnectionStatus.errorMessage = undefined;
  broadcastConnectionStatus();
};

const handleErrorOnConnect = (err: any) => {
  socketConnectionStatus.status = "disconnected";
  socketConnectionStatus.errorMessage = err.message;
  broadcastConnectionStatus();
};

type AgentMessage = {
  type: "question_answer" | "set_settings" | "get_settings" | "get_connect_url";
  content: string | SettingsSchema;
};

chrome.runtime.onMessage.addListener(
  async (msg: AgentMessage, _sender, sendResponse) => {
    const tabId = _sender.tab?.id;
    if (msg.type === "question_answer") {
      if (!tabId) return;
      const [request, ...rest] = getWaitingRequests(tabId);
      waitingRequests.set(tabId, rest);
      // Not a reply to a request, such as a chat the user typed themselves.
      if (!request) return;
      const roomId = await getRoomId();
      // Older servers send no request ID and match replies by order.
      socket?.emit("clientResponse", {
        roomId,
        requestId: request.requestId,
        message: msg.content,
      });
    } else if (msg.type === "set_settings") {
      // Merge: each control on the settings page saves only its own value.
      chrome.storage.local.get("settings", (result) => {
        chrome.storage.local.set({
          settings: { ...(result.settings ?? {}), ...(msg.content as SettingsSchema) },
        });
      });
    } else if (msg.type === "get_settings") {
      if (tabId) {
        chrome.storage.local.get("settings", function (result) {
          chrome.tabs.sendMessage(tabId, {
            type: "set_settings",
            content: result.settings,
          });
        });
      }
    } else if (msg.type === "get_connect_url" || msg.type === "get_api_base_url") {
      if (tabId) {
        const base = await getApiBaseUrl();
        const payload = msg.type === "get_connect_url" ? await getConnectUrl() : base;
        const responseType = msg.type === "get_connect_url" ? "set_connect_url" : "set_api_base_url";
        chrome.tabs.sendMessage(tabId, {
          type: responseType,
          content: payload,
        });
      }
    } else if (msg.type === "set_api_base_url") {
      const newUrl = resolveBaseUrl(msg.content as string);
      // Save only the user's own server, so everyone else follows the default.
      if (newUrl === DEFAULT_API_BASE_URL) await chrome.storage.local.remove("apiBaseUrl");
      else await chrome.storage.local.set({ apiBaseUrl: newUrl });
      // Broadcast updated connect URL back to the settings tab so the UI updates instantly
      if (tabId) {
        disconnectWS();
        const updatedConnectUrl = await getConnectUrl();
        chrome.tabs.sendMessage(tabId, {
          type: "set_connect_url",
          content: updatedConnectUrl,
        });
      }
    } else if (msg.type === "set_provider") {
      const provider = msg.content as Provider;
      chrome.storage.local.set({ provider }, () => {
        if (tabId) {
          chrome.tabs.sendMessage(tabId, {
            type: "set_provider",
            content: provider,
          });
        }
      });
    } else if (msg.type === "get_provider") {
      if (tabId) {
        const provider = await getProvider();
        chrome.tabs.sendMessage(tabId, {
          type: "set_provider",
          content: provider,
        });
      }
    } else if (msg.type === "connect") {
      connectWS();
    } else if (msg.type === "disconnect") {
      disconnectWS();
    } else if (msg.type === "get_connection_status") {
      sendResponse({
        type: "get_connection_status",
        content: socketConnectionStatus,
      });
    }
    return true; // Keep async messaging alive
  }
);
