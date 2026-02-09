import { createApp } from 'vue'
import App from './App.vue'
import ElementPlus from 'element-plus'
import * as Pinia from 'pinia'

import 'element-plus/dist/index.css'
import '@/assets/cust-elementplus.scss';
import '@/assets/icon/iconfont.css';
import '@/assets/base.scss';

import Layout from "@/components/Layout.vue"
import WinOp from "@/components/WinOp.vue"
import ContentPanel from "@/components/ContentPanel.vue"
import ShowLocalImage from "@/components/ShowLocalImage.vue"
import UserBaseInfo from "@/components/UserBaseInfo.vue"
import Dialog from "@/components/Dialog.vue"
import Avatar from "@/components/Avatar.vue"
import AvatarUpload from "@/components/AvatarUpload.vue"
import Badge from "@/components/Badge.vue"
import Table from "@/components/Table.vue"






import Utils from "@/utils/Utils.js"
import Verify from "@/utils/Verify.js"
import Request from "@/utils/Request.js"
import Message from "@/utils/Message.js"
import Api from "@/utils/Api.js"
import Confirm from "@/utils/Confirm.js"

import router from '@/router'
const app = createApp(App);
app.use(ElementPlus)
app.use(router);
app.use(Pinia.createPinia());

app.component('WinOp', WinOp);
app.component('Layout', Layout);
app.component('ContentPanel', ContentPanel);
app.component('ShowLocalImage', ShowLocalImage);
app.component('Avatar', Avatar);
app.component('UserBaseInfo', UserBaseInfo);
app.component('Dialog', Dialog);
app.component('Badge', Badge);
app.component('AvatarUpload', AvatarUpload);
app.component('Table', Table);

app.config.globalProperties.Utils = Utils;
app.config.globalProperties.Verify = Verify;
app.config.globalProperties.Request = Request;
app.config.globalProperties.Message = Message;
app.config.globalProperties.Api = Api;
app.config.globalProperties.Confirm = Confirm;

app.mount('#app')
