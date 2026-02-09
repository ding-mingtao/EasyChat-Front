const fs = require('fs');
const fse = require('fs-extra');
const NODE_ENV = process.env.NODE_ENV;
const path = require('path');
const { app, ipcMain, shell, dialog } = require('electron');
const { exec } = require('child_process');
const FormData = require('form-data'); // 引入FormData模块（用于构建表单数据）
const axios = require('axios'); // 引入axios库
import store from "./store";
const moment = require('moment');
moment.locale('zh-cn', {});

//express服务器
const express = require('express');
const expressServer = express();

import { selectByMessageId } from "./db/ChatMessageModel";
import { selectSettingInfo, updateSysSetting } from "./db/UserSettingModel";


const cover_image_suffix = "_cover.png";
const image_suffix = ".png";

const ffprobePath = "/assets/ffprobe.exe";
const ffmpegPath = "/assets/ffmpeg.exe";

const getDomain = () => {
    return NODE_ENV !== "development" ? store.getData("prodDomain") : store.getData("devDomain");
};

const mkdirs = (dir) => {
    if (!fs.existsSync(dir)) {
        const parentDir = path.dirname(dir);
        if (parentDir !== dir) {
            mkdirs(parentDir);
        }
        fs.mkdirSync(dir);
    }
}

const getResourcesPath = () => {
    let resourcesPath = app.getAppPath();
    if (NODE_ENV !== 'development') {
        resourcesPath = path.dirname(app.getPath("exe")) + "/resources";
    }
    return resourcesPath;
};

const getFFprobePath = () => {
    return path.join(getResourcesPath(), ffprobePath);
};

const getFFmpegPath = () => {
    return path.join(getResourcesPath(), ffmpegPath);
};


const execCommand = (command) => {
    return new Promise((resolve, reject) => {
        exec(command, (error, stdout, stderr) => {
            console.log("ffmpeg命令:", command);
            if (error) {
                console.error("执行命令失败", error);
                reject(error);
                return;
            }
            resolve(stdout);
        });
    });
};

const saveFile2Local = (messageId, filePath, fileType) => {
    return new Promise(async (resolve, reject) => {
        let ffmpegPath = getFFmpegPath();
        let savePath = await getLocalFilePath("chat", false, messageId);
        fs.copyFileSync(filePath, savePath);
        let coverPath = null;
        if (fileType != 2) {
            let command = `${getFFprobePath()} -v error -select_streams v:0 -show_entries stream=codec_name "${filePath}"`;
            let result = await execCommand(command);
            result = result.replaceAll("\r\n", "");
            result = result.substring(result.indexOf("=") + 1);
            let codec = result.substring(0, result.indexOf("["));
            if ("hevc" === codec) {
                command = `${ffmpegPath} -y -i "${filePath}" -c:v libx264 -crf 20 "${savePath}"`;
                await execCommand(command);
            }
            coverPath = savePath + cover_image_suffix;
            command = `${ffmpegPath} -i "${savePath}" -y -vframes 1 -vf "scale=min(170\\,iw*min(170/iw\\,170/ih)):min(170\\,ih*min(170/iw\\,170/ih))" "${coverPath}"`;
            await execCommand(command);
        }
        uploadFile(messageId, savePath, coverPath)
        resolve();
    })
}

const uploadFile = (messageId, savePath, coverPath) => {
    const formData = new FormData();
    formData.append("messageId", messageId);
    formData.append("file", fs.createReadStream(savePath));
    if (coverPath) {
        formData.append("cover", fs.createReadStream(coverPath));
    }
    const url = `${getDomain()}/api/chat/uploadFile`;
    const token = store.getUserData("token");
    const config = {
        headers: {
            'Content-Type': 'multipart/form-data',
            "token": token
        }
    };
    axios.post(url, formData, config)
        .then((response) => {

        })
        .catch((error) => {
            console.log("文件上传失败", error);
        });
};

const getLocalFilePath = (partType, showCover, fileId) => {
    return new Promise(async (resolve, reject) => {
        let localFolder = store.getUserData("localFileFolder");
        let localPath = null;
        if (partType === "avatar") {
            localFolder = localFolder + "/avatar/";
            if (!fs.existsSync(localFolder)) {
                mkdirs(localFolder);
            }
            localPath = localFolder + fileId + image_suffix;
        } else if (partType === "chat") {
            let messageInfo = await selectByMessageId(fileId);
            const month = moment(Number.parseInt(messageInfo.sendTime)).format("YYYYMM");
            localFolder = localFolder + "/" + month;
            if (!fs.existsSync(localFolder)) {
                mkdirs(localFolder);
            }

            let fileSuffix = messageInfo.fileName;
            fileSuffix = fileSuffix.substring(fileSuffix.lastIndexOf("."));
            localPath = localFolder + "/" + fileId + fileSuffix;
        } else if (partType == "tmp") {
            localFolder = localFolder + "/tmp/";
            if (!fs.existsSync(localFolder)) {
                mkdirs(localFolder);
            }
            localPath = localFolder + "/" + fileId;
        }
        if (showCover) {
            localPath = localPath + cover_image_suffix;
        }
        resolve(localPath);
    })
}

let server = null;
const startLocalServer = (serverPort) => {
    server = expressServer.listen(serverPort, () => {
        console.log("本地服务在http://127.0.0.1:" + serverPort + "开启");
    });
};

const closeLocalServer = () => {
    if (server) {
        server.close();
    }
};

// express 本地服务器
const FILE_TYPE_CONTENT_TYPE = {
    "0": "image/",
    "1": "video/",
    "2": "application/octet-stream"
};
expressServer.get("/file", async (req, res) => {
    let { partType, fileType, fileId, showCover, forceGet } = req.query;
    if (!partType || !fileId) {
        res.send("请求参数错误");
        return;
    }
    showCover = showCover === undefined ? false : Boolean(showCover);
    const localPath = await getLocalFilePath(partType, showCover, fileId);
    if (!fs.existsSync(localPath) || forceGet === "true") {
        if (forceGet === "true" && partType === "avatar") {
            await downloadFile(fileId, true, localPath + cover_image_suffix, partType);
        }
        await downloadFile(fileId, showCover, localPath, partType);
    }
    const fileSuffix = localPath.substring(localPath.lastIndexOf(".") + 1);
    let contentType = FILE_TYPE_CONTENT_TYPE[fileType] + fileSuffix;
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Content-Type", contentType);
    if (showCover || fileType != "1") {
        fs.createReadStream(localPath).pipe(res);
        return;
    }
    let stat = fs.statSync(localPath);
    let fileSize = stat.size;
    let range = req.headers.range;
    if (range) {
        let parts = range.replace(/bytes=/, "").split("-");
        let start = parseInt(parts[0], 10);
        let end = parts[1] ? parseInt(parts[1], 10) : start + 999999;
        end = end > fileSize - 1 ? fileSize - 1 : end;
        let chunkSize = (end - start) + 1;
        let stream = fs.createReadStream(localPath, { start, end })
        let head = {
            'Content-Range': `bytes ${start}-${end}/${fileSize}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': chunkSize,
            'Content-Type': 'video/mp4',
        };
        res.writeHead(206, head);
        stream.pipe(res);
    } else {
        let head = {
            'Content-Length': fileSize,
            'Content-Type': 'video/mp4',
        }
        res.writeHead(200, head);
        fs.createReadStream(localPath).pipe(res);
    }
    return;
});

// 从服务器下载文件
const downloadFile = (fileId, showCover, savePath, partType) => {
    showCover = showCover + "";
    let url = `${getDomain()}/api/chat/downloadFile`;
    const token = store.getUserData("token");
    return new Promise(async (resolve, reject) => {
        const config = {
            responseType: "stream",
            headers: {
                'Content-Type': 'multipart/form-data',
                "token": token
            }
        };
        let response = await axios.post(url, {
            fileId,
            showCover
        }, config);
        const folder = savePath.substring(0, savePath.lastIndexOf("/"));
        mkdirs(folder);
        const stream = fs.createWriteStream(savePath);
        if (response.headers["content-type"] === "application/json") {
            let resourcesPath = getResourcesPath();
            if (partType === "avatar") {
                fs.createReadStream(resourcesPath + "/assets/user.png").pipe(stream);
            } else {
                fs.createReadStream(resourcesPath + "/assets/404.png").pipe(stream);
            }
        } else {
            response.data.pipe(stream);
        }
        stream.on("finish", () => {
            stream.close();
            resolve();
        })
    });
};

const createCover = (filePath) => {
    return new Promise(async (resolve, reject) => {
        let ffmpegPath = getFFmpegPath();
        let avatarPath = await getLocalFilePath("avatar", false, store.getUserId() + "_temp");
        let command = `${ffmpegPath} -i "${filePath}" "${avatarPath}" -y`;
        await execCommand(command);

        let coverPath = await getLocalFilePath("avatar", false, store.getUserId() + "_temp_cover");
        command = `${ffmpegPath} -i "${avatarPath}" -y -vframes 1 -vf "scale=min(170\\,iw*min(170/iw\\,170/ih)):min(170\\,ih*min(170/iw\\,170/ih))" "${coverPath}"`;
        await execCommand(command);

        resolve({
            avatarStream: fs.readFileSync(avatarPath),
            coverStream: fs.readFileSync(coverPath)
        });
    });
};

const saveAs = async ({ partType, fileId }) => {
    let fileName = "";
    if (partType == "avatar") {
        fileName = fileId + image_suffix;
    } else if (partType == "chat") {
        let messageInfo = await selectByMessageId(fileId);
        fileName = messageInfo.fileName;
    }
    const localPath = await getLocalFilePath(partType, false, fileId);
    const options = {
        title: "保存文件",
        defaultPath: fileName
    }
    let result = await dialog.showSaveDialog(options);
    if (result.canceled || result.filePath == "") {
        return;
    }
    const filePath = result.filePath;
    fs.copyFileSync(localPath, filePath);
}

const saveClipBoardFile = async (file) => {
    const fileSuffix = file.name.substring(file.name.lastIndexOf("."));
    const filePath = await getLocalFilePath("tmp", false, "tmp" + fileSuffix);
    let byteArray = file.byteArray;
    const buffer = Buffer.from(byteArray);
    fs.writeFileSync(filePath, buffer);
    return {
        size: byteArray.length,
        name: file.name,
        path: filePath
    };
};

const openLocalFolder = async () => {
    let settingInfo = await selectSettingInfo(store.getUserId());
    const sysSetting = JSON.parse(settingInfo.sysSetting);
    const localFileFolder = sysSetting.localFileFolder;
    if (!fs.existsSync(localFileFolder)) {
        mkdirs(localFileFolder);
    }
    shell.openPath('file:///' + localFileFolder);
};

const changeLocalFolder = async () => {
    let settingInfo = await selectSettingInfo(store.getUserId());
    const sysSetting = JSON.parse(settingInfo.sysSetting);
    let localFileFolder = sysSetting.localFileFolder;

    const options = {
        properties: ['openDirectory'],
        defaultPath: localFileFolder
    };

    let result = await dialog.showOpenDialog(options);
    if (result.canceled) {
        return;
    }

    const newFileFolder = result.filePaths[0];
    if (localFileFolder !== newFileFolder + "\\") {
        const userId = store.getUserId();
        getWindow("main").wetContents.send("copyingCallback");
        await fse.copy(localFileFolder + "/" + userId, newFileFolder + "/" + userId);
    }

    sysSetting.localFileFolder = newFileFolder + "\\";
    const sysSettingJson = JSON.stringify(sysSetting);
    await updateSysSetting(sysSettingJson);
    store.setUserData("localFileFolder", sysSetting.localFileFolder + store.getUserId());
    getWindow("main").wetContents.send("getSysSettingCallback", sysSettingJson);
};

const downloadUpdate = async (id, fileName) => {
    let url = `${store.getData("domain")}/api/update/download`;
    const token = store.getUserData("token");
    const config = {
        responseType: 'stream',
        headers: { 'Content-Type': 'multipart/form-data', "token": token },
        onDownloadProgress(progress) {
            const loaded = progress.loaded
            getWindow("main").webContents.send("updateDownloadCallback", loaded);
        }
    }
    const response = await axios.post(url, { id }, config);
    const localFile = await getLocalFilePath(null, false, fileName);
    const stream = fs.createWriteStream(localFile);
    response.data.pipe(stream);
    stream.on('finish', async () => {
        stream.close();
        //开始安装
        const command = `${localFile}`
        execCommand(command);
    });
}

export {
    saveFile2Local,
    startLocalServer,
    closeLocalServer,
    createCover,
    saveAs,
    saveClipBoardFile,
    openLocalFolder,
    changeLocalFolder,
    downloadUpdate
}