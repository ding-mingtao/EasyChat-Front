<template>
  <div>
    <ShowLocalImage :fileId="data.messageId" partType="chat" :fileType="data.fileType" :showPlay="true"></ShowLocalImage>
  </div>
</template>

<script setup>
import { ref, reactive, getCurrentInstance, nextTick } from 'vue'
import ShowLocalImage from '@/components/ShowLocalImage.vue'
const { proxy } = getCurrentInstance()
import { useRoute, useRouter } from 'vue-router'
const route = useRoute()
const router = useRouter()

const props = defineProps({
  data: {
    type: Object,
    default: {}
  }
})
</script>

<style lang="scss" scoped>
</style>