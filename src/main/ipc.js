import { app, shell, BrowserWindow, ipcMainMain, ipcMain } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
const NODE_ENV = process.env.NODE_ENV
import store from './store'

import { initWs, closeWs } from './wsClient'
import { addUserSetting, selectSettingInfo, updateContactNoReadCount,loadLocalUser } from './db/UserSettingModel'
import { saveFile2Local, createCover, saveAs, saveClipBoardFile, closeLocalServer, openLocalFolder, changeLocalFolder,downloadUpdate } from './file'
import { selectUserSessionList, delChatSession, topChatSession, updateSessionInfo4Message, readAll, updateStatus } from './db/ChatSessionUserModel'
import { saveMessage, selectMessageList, updateMessage } from './db/ChatMessageModel'
import { saveWindow, getWindow, delWindow } from './WindowProxy'



const onLoginOrRegister = (callback) => {
    ipcMain.on("loginOrRegister", (e, isLogin) => {
        callback(isLogin);
    });
}

const onLoginSuccess = (callback) => {
    ipcMain.on("openChat", (e, config) => {
        store.initUserId(config.userId);
        store.setUserData("token", config.token);
        addUserSetting(config.userId, config.email);
        callback(config)
        initWs(config, e.sender);
    });
}

const winTitleOp = (callback) => {
    ipcMain.on("winTitleOp", (e, data) => {
        callback(e, data);
    })
}

const onSetLocalStore = () => {
    ipcMain.on("setLocalStore", (e, { key, value }) => {
        store.setData(key, value);
    });
};

const onGetLocalStore = () => {
    ipcMain.on("getLocalStore", (e, key) => {
        console.log("收到渲染进程的获取事件key", key);
        e.sender.send("getLocalStoreCallback", store.getData(key));
    });
};

const onLoadSessionData = () => {
    ipcMain.on("loadSessionData", async (e) => {
        const result = await selectUserSessionList();
        e.sender.send("loadSessionDataCallback", result);
    });
};

const onDelChatSession = () => {
    ipcMain.on("topChatSession", (e, contactId) => {
        delChatSession(contactId);
    });
};

const onTopChatSession = () => {
    ipcMain.on("topChatSession", (e, { contactId, topType }) => {
        topChatSession(contactId, topType);
    });
};

const onLoadChatMessage = () => {
    ipcMain.on("loadChatMessage", async (e, data) => {
        const result = await selectMessageList(data);
        e.sender.send("loadChatMessageCallback", result);
    });
};

const onSetSessionSelect = () => {
    ipcMain.on("setSessionSelect", async (e, { contactId, sessionId }) => {
        if (sessionId) {
            store.setUserData("currentSessionId", sessionId);
            readAll(contactId);
        } else {
            store.deleteUserData("currentSessionId");
        }
    })
};

const onAddLocalMessage = () => {
    ipcMain.on("addLocalMessage", async (e, data) => {
        await saveMessage(data);
        if (data.messageType === 5) {
            await saveFile2Local(data.messageId, data.filePath, data.fileType);
            const updateInfo = {
                status: 1
            };
            await updateMessage(updateInfo, { messageId: data.messageId });
        }
        //更新session
        data.lastReceiveTime = data.sendTime;
        updateSessionInfo4Message(store.getUserData("currentSessionId"), data);
        e.sender.send("addLocalCallback", { status: 1, messageId: data.messageId });
    })
}

const onCreateCover = () => {
    ipcMain.on("createCover", async (e, localFilePath) => {
        const stream = await createCover(localFilePath);
        e.sender.send("createCoverCallback", stream);
    });
};

const onOpenNewWindow = () => {
    ipcMain.on("newWindow", async (e, config) => {
        openWindow(config);
    });
};

const openWindow = ({ windowId, title = "EasyChat", path, width = 960, height = 720, data }) => {
    const localServerPort = store.getUserData("localServerPort");
    data.localServerPort = localServerPort;
    let newWindow = getWindow(windowId);
    if (!newWindow) {
        newWindow = new BrowserWindow({
            icon:icon,
            width: width ,
            height: height,
            fullscreenable: false,
            fullscreen: false,
            maximizable: false,
            autoHideMenuBar: true, 
            titleBarStyle: 'hidden',
            resizable: false,
            frame: true,
            transparent: true,
            hasShadow: false,
            webPreferences: {
                preload: join(__dirname, '../preload/index.js'),
                sandbox: false,
                contextIsolation: false,
            },
        })
        saveWindow(windowId, newWindow);
        newWindow.setMinimumSize(600, 484);
        if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
            newWindow.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/index.html#${path}`)
        } else {
            newWindow.loadFile(join(__dirname, `../renderer/index.html`), { hash: `${path}` })
        }
        if (NODE_ENV === 'development') {
            newWindow.webContents.openDevTools();
        }
        newWindow.on('ready-to-show', () => {
            newWindow.setTitle(title)
            newWindow.show()
        })
        newWindow.once('show', () => {
            setTimeout(() => {
                newWindow.webContents.send('pageInitData', data);
            }, 500);
        })
        newWindow.on('closed', () => {
            delWindow(windowId);
        })
    } else {
        newWindow.show();
        newWindow.setSkipTaskbar(false);
        newWindow.webContents.send('pageInitData', data);
    }
    return newWindow;
};

const onSaveAs = () => {
    ipcMain.on("saveAs", async (e, data) => {
        saveAs(data);
    });
};

const onSaveClipBoardFile = () => {
    ipcMain.on("saveClipBoardFile", async (e, data) => {
        const result = await saveClipBoardFile(data)
        e.sender.send("saveClipBoardFileCallback", result);
    });
}

const onLoadContactApply = () => {
    ipcMain.on("loadContactApply", async (e) => {
        const userId = store.getUserId();
        let result = await selectSettingInfo(userId);
        let contactNoRead = 0;
        if (result != null) {
            contactNoRead = result.contactNoRead;
        }
        e.sender.send("loadContactApplyCallback", contactNoRead);
    });
};

const onUpdateContactNoReadCount = () => {
    ipcMain.on("updateContactNoReadCount", async (e) => {
        updateContactNoReadCount({ userId: store.getUserId() });
    });
};

const onRelogin = (callback) => {
    ipcMain.on("reLogin", async (e) => {
        callback();
        e.sender.send("reLogin");
        closeWs();
        closeLocalServer();
    });
};

const onOpenLocalFolder = () => {
    ipcMain.on("openLocalFolder", async (e) => {
        openLocalFolder();
    });
};

const onGetSysSetting = () => {
    ipcMain.on("getSysSetting", async (e) => {
        let result = await selectSettingInfo(store.getUserId());
        let sysSetting = result.sysSetting;
        e.sender.send("getSysSettingCallback", sysSetting);
    });
};

const onChangeLocalFolder = () => {
    ipcMain.on("changeLocalFolder", async (e) => {
        changeLocalFolder("copyingCallback");
    });
};

const onReloadChatSession = () => {
    ipcMain.on("reloadChatSession", async (e, { contactId }) => {
        await updateStatus(contactId);
        const chatSessionList = await selectUserSessionList();
        e.sender.send("reloadChatSessionCallback", { contactId, chatSessionList })
    });
};

const onOpenUrl = () => {
    ipcMain.on("openUrl", async (e, { url }) => {
        shell.openExternal(url);
    });
}

const onDownloadUpdate = () => {
    ipcMain.on("downloadUpdate", async (e, { id,fileName }) => {
        downloadUpdate(id,fileName)
    });
}

const onLoadLocalUser = () => {
    ipcMain.on("loadLocalUser", async (e) => {
        let userList = await loadLocalUser();
        e.sender.send("loadLocalUserCallback", userList);
    });
};
export {
    onLoginOrRegister,
    onLoginSuccess,
    winTitleOp,
    onSetLocalStore,
    onGetLocalStore,
    onLoadSessionData,
    onDelChatSession,
    onTopChatSession,
    onLoadChatMessage,
    onAddLocalMessage,
    onSetSessionSelect,
    onCreateCover,
    onOpenNewWindow,
    onSaveAs,
    onSaveClipBoardFile,
    onLoadContactApply,
    onUpdateContactNoReadCount,
    onRelogin,
    onOpenLocalFolder,
    onGetSysSetting,
    onChangeLocalFolder,
    onReloadChatSession,
    onOpenUrl,
    onDownloadUpdate,
    onLoadLocalUser,
    openWindow
}