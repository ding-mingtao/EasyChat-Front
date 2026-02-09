import WebSocket from "ws";
const NODE_ENV = process.env.NODE_ENV;
import store from "./store";

import { saveOrUpdateChatSessionBatch4Init, saveOrUpdate4Message, selectUserSessionByContactId, updateGroupName } from "./db/ChatSessionUserModel";
import { saveMessage, saveMessageBatch, updateMessage } from "./db/ChatMessageModel";

import { updateContactNoReadCount } from "./db/UserSettingModel";

let ws = null;
let maxReconnectTimes = null;
let lockReconnect = false;
let wsUrl = null;
let sender = null;
let needReconnect = null;

const initWs = (config, _sender) => {
    wsUrl = `${NODE_ENV !== 'development' ? store.getData("prodWsDomain") : store.getData("devWsDomain")}?token=${config.token}`;
    sender = _sender;
    needReconnect = true;
    maxReconnectTimes = 5;
    createWs();
};

const createWs = () => {
    if (wsUrl == null) {
        return;
    }
    ws = new WebSocket(wsUrl);
    ws.onopen = function () {
        console.log("客户端连接成功");
        ws.send("heart beat");
    };
    maxReconnectTimes = 5;

    //从服务器接受到信息的回调函数
    ws.onmessage = async function (e) {
        console.log("收到服务器消息", e.data);
        const message = JSON.parse(e.data);
        const leaveGroupUserId = message.extendData;
        const messageType = message.messageType;
        switch (messageType) {
            case 0://ws连接成功
                //保存会话信息
                await saveOrUpdateChatSessionBatch4Init(message.extendData.chatSessionList);

                //保存消息
                await saveMessageBatch(message.extendData.chatMessageList);

                //更新联系人申请数
                await updateContactNoReadCount({ userId: store.getUserId(), noReadCount: message.extendData.applyCount });
                //发送消息
                sender.send("receiveMessage", { messageType: message.messageType })
                break;
            case 4://好友申请
                await updateContactNoReadCount({ userId: store.getUserId(), noReadCount: 1 });
                sender.send("receiveMessage", { messageType: message.messageType });
                break;
            case 6://文件上传完成
                updateMessage({ status: message.status }, { messageId: message.messageId });
                sender.send("receiveMessage", message);
                break;
            case 10://修改群昵称
                updateGroupName(message.contactId, message.extendData);
                sender.send("receiveMessage", message);
                break;
            case 7://强制下线
                sender.send("receiveMessage", message);
                closeWs();
                break;
            case 1://添加好友成功
            case 3://创建群成功
            case 8://解散群聊
            case 2://聊天消息
            case 5://图片、视频消息
            case 9://好友加入群聊
            case 11://退出群聊
            case 12://踢出群聊
                if (message.sendUserId == store.getUserId() && message.contactType == 1) {
                    break;
                }
                const sessionInfo = {};
                if (message.extendData && typeof message.extendData === "object") {
                    Object.assign(sessionInfo, message.extendData);
                } else {
                    Object.assign(sessionInfo, message);
                    if (message.contactType == 0 && messageType != 1) {
                        sessionInfo.contactName = message.sendUserNickName;
                    }
                    sessionInfo.lastReceiveTime = message.sendTime;
                }
                //加入,退出群聊
                if (messageType == 9 || messageType == 12 || messageType == 11) {
                    sessionInfo.memberCount = message.memberCount;
                }
                await saveOrUpdate4Message(store.getUserData("currentSessionId"), sessionInfo);
                //写入本地消息
                await saveMessage(message);

                const dbSessionInfo = await selectUserSessionByContactId(message.contactId);
                message.extendData = dbSessionInfo;
                // 退出群聊，当前用户不收到消息
                if (messageType === 11 && leaveGroupUserId == store.getUserId()) {
                    break;
                }
                sender.send("receiveMessage", message);
                break;
        }
    };

    ws.onclose = function () {
        console.log("关闭客户端连接重连");
        reconnect();
    };

    ws.onerror = function () {
        console.log("连接失败了准备重连");
        reconnect();
    };

    const reconnect = () => {
        if (!needReconnect) {
            console.log("连接断开无须重连");
            return;
        }
        if (ws != null) {
            ws.close();
            // 假设此处有重连逻辑，但原始代码未给出具体实现
        }
        if (lockReconnect) {
            return
        }
        lockReconnect = true;
        if (maxReconnectTimes > 0) {
            console.log("准备重连，剩余重连次数" + maxReconnectTimes, new Date().getTime());
            maxReconnectTimes--;
            setTimeout(() => {
                createWs();
                lockReconnect = false;
            }, 5000);
        } else {
            console.log("连接已经超时");
        }

    };

    setInterval(() => {
        if (ws != null && ws.readyState === 1) {
            ws.send("heart beat");
        }
    }, 5000);

};


const closeWs = () => {
    needReconnect = false;
    ws.close();
};

export {
    initWs,
    createWs,
    closeWs
};