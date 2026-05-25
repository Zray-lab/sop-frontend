<script setup>
import { ref, computed, watch, nextTick, onMounted } from 'vue'
import html2canvas from 'html2canvas'

const currentStep = ref(1)

// ── Step 1: 选题 ──────────────────────────────────────────────
const topics = ref([{ id: 'init', title: '系统初始化中...', desc: '即将连接飞书数据中心' }])
const selectedTopicIndex = ref(0)
const manualTopicInput = ref('')

const selectTopic = (i) => {
  selectedTopicIndex.value = i
  if (topics.value[i]) manualTopicInput.value = topics.value[i].title
}

const toggleTopicDetails = (i) => {
  const t = topics.value[i]
  if (!t) return
  t.isExpanded = !t.isExpanded
}

const refreshTopics = async () => {
  const prevTitles = topics.value
    .filter(t => !['init', 'l1', 'l2', 'err'].includes(t.id))
    .map(t => t.title)
  topics.value = [
    { id: 'l1', title: '正在连接 Coze 引擎...', desc: '深度精算中，请稍候...' },
    { id: 'l2', title: '正在读取飞书知识库...', desc: '正在匹配爆款基因...' },
  ]
  try {
    const r = await fetch('https://zrayxhs-sop-api.zeabur.app/api/topics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        timestamp: Date.now(),
        nonce: Math.random().toString(36).slice(2),
        exclude_topics: prevTitles,
      }),
    })
    if (!r.ok) throw new Error('后端响应异常')
    const data = await r.json()
    const arr = Array.isArray(data) ? data : data.data && Array.isArray(data.data) ? data.data : typeof data.data === 'string' ? JSON.parse(data.data) : data.topics || []
    topics.value = arr.map((item, i) => ({
      id: item.id || `t-${i}`,
      title: item.title || item['选题'] || '未命名选题',
      desc: item.desc || item['理由'] || '点击查看详情',
      inspiration_source: item.inspiration_source || item['爆款灵感来源'] || '',
      engagement_data:    item.engagement_data    || item['爆款互动数据'] || '',
      isExpanded: false,
    }))
    if (topics.value.length > 0) selectTopic(0)
  } catch (e) {
    topics.value = [{ id: 'err', title: '选题获取失败', desc: e.message }]
  }
}

// ── Step 2: 封面 & 标题 ───────────────────────────────────────
const covers = ref([])
const coversLoading = ref(false)
const selectedCoverIndex = ref(0)
const manualTitleInput = ref('')

const proxyUrl = (url) => {
  if (!url) return ''
  if (url.startsWith('http://localhost') || url.startsWith('/') || url.startsWith('data:')) return url
  return `https://zrayxhs-sop-api.zeabur.app/api/proxy-img?url=${encodeURIComponent(url)}`
}

const selectCover = (i) => {
  selectedCoverIndex.value = i
  if (covers.value[i]) manualTitleInput.value = covers.value[i].title || ''
}

const fetchCovers = async (topicText) => {
  coversLoading.value = true
  covers.value = []
  try {
    const r = await fetch('https://zrayxhs-sop-api.zeabur.app/api/covers', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ selected_topic: topicText }),
    })
    if (!r.ok) throw new Error('封面接口响应异常')
    const data = await r.json()
    console.log('WF2 原始数据:', JSON.stringify(data, null, 2))
    const arr = Array.isArray(data) ? data : data.covers && Array.isArray(data.covers) ? data.covers : data.data && Array.isArray(data.data) ? data.data : []
    console.log('🔍 [前端收件] 接收到的首个封面 URL:', arr[0]?.coverImageUrl || '未拿到数据')
    covers.value = arr.map((item, i) => ({ id: item.id || `c-${i}`, title: item.title || '', search_tag: item.search_tag || '', imageUrl: item.coverImageUrl || item.imageUrl || item.image_url || item.url || '' }))
    if (covers.value.length > 0) selectCover(0)
  } catch (e) {
    covers.value = [{ id: 'err', title: '封面获取失败：' + e.message, search_tag: '', imageUrl: '' }]
  } finally {
    coversLoading.value = false
  }
}

const activeCover = computed(() => covers.value[selectedCoverIndex.value] || null)

// ── 主图加载状态管理 ──────────────────────────────────────────
const mainImgUrl = ref('')
const mainImgLoading = ref(false)

watch(
  () => activeCover.value?.imageUrl,
  (url) => {
    if (!url) { mainImgUrl.value = ''; mainImgLoading.value = false; return }
    mainImgLoading.value = true
    mainImgUrl.value = `https://zrayxhs-sop-api.zeabur.app/api/proxy-img?url=${encodeURIComponent(url)}&t=${Date.now()}`
  },
  { immediate: true }
)

const onMainImgLoad  = () => { mainImgLoading.value = false }
const onMainImgError = (e) => { mainImgLoading.value = false; console.warn('[IMG] 主图加载失败:', e.target.src) }

// ── 模板系统 ──────────────────────────────────────────────────
const templates = ref([])
const selectedTemplateIndex = ref(0)

const fetchTemplates = async () => {
  try {
    const r = await fetch('https://zrayxhs-sop-api.zeabur.app/api/title-templates')
    if (!r.ok) throw new Error('模板接口异常')
    const data = await r.json()
    if (Array.isArray(data) && data.length > 0) { templates.value = data; return }
    throw new Error('空数组')
  } catch (e) {
    console.warn('[模板] 降级使用内置默认:', e.message)
    templates.value = [
      { id: 'd1', name: '黑底荧光', position: 'bottom', bgColor: 'rgba(0,0,0,0.75)',       textColor: '#ADFF2F', accentColor: '#ADFF2F', fontSize: 15, fontWeight: 'bold', textAlign: 'left',   padding: '16px', border: 'none' },
      { id: 'd2', name: '纯白极简', position: 'bottom', bgColor: 'rgba(255,255,255,0.88)', textColor: '#111111', accentColor: '#555555', fontSize: 14, fontWeight: '600',  textAlign: 'center', padding: '18px', border: 'none' },
      { id: 'd3', name: '顶部悬浮', position: 'top',    bgColor: 'rgba(0,0,0,0.65)',       textColor: '#FFFFFF', accentColor: '#ADFF2F', fontSize: 14, fontWeight: 'bold', textAlign: 'left',   padding: '14px', border: 'none' },
      { id: 'd4', name: '居中大字', position: 'middle', bgColor: 'rgba(0,0,0,0.55)',       textColor: '#FFFFFF', accentColor: '#ADFF2F', fontSize: 18, fontWeight: '900',  textAlign: 'center', padding: '24px', border: 'none' },
    ]
  }
}

const activeTemplate = computed(() => templates.value[selectedTemplateIndex.value] || templates.value[0] || null)

const toPx = (v) => (typeof v === 'number' ? `${v}px` : String(v || '0'))

const titleLayerStyle = computed(() => {
  const t = activeTemplate.value
  if (!t) return {}
  // z-index: 99 确保文字层始终在底图之上；pointer-events: none 不拦截点击
  const base = {
    position: 'absolute',
    left: '0', right: '0',
    width: '100%',
    zIndex: 99,
    pointerEvents: 'none',
  }
  if (t.position === 'top')    return { ...base, top: '0' }
  if (t.position === 'middle') return { ...base, top: '50%', transform: 'translateY(-50%)' }
  return { ...base, bottom: '0' }
})

const titleBgStyle = computed(() => {
  const t = activeTemplate.value
  if (!t) return {}
  return {
    backgroundColor: t.bgColor,
    padding: t.padding,
    border: t.border && t.border !== 'none' ? t.border : undefined,
  }
})

const titleTextStyle = computed(() => {
  const t = activeTemplate.value
  if (!t) return {}
  return {
    color: t.textColor,
    fontSize: `${t.fontSize}px`,
    fontWeight: t.fontWeight,
    textAlign: t.textAlign,
    lineHeight: '1.45',
    margin: 0,
  }
})

const tagTextStyle = computed(() => ({
  color: activeTemplate.value?.accentColor || '#888',
  fontSize: '11px',
  marginTop: '6px',
  opacity: 0.7,
}))

// ── Step 3: 正文 & 详情图 ─────────────────────────────────────
const contentLoading = ref(false)
const contentText = ref('')
const topicCopy = ref('')
const tags = ref([])
const tagsCopyFormat = ref('')
const detailImages = ref([])
const copyStatus = ref('')

// ── Step 4: Library Modal ─────────────────────────────────────
const MAX_IMAGES = 18
const showLibraryModal = ref(false)
const libraryImages = ref([])
const libraryLoading = ref(false)
const librarySelected = ref(new Set())
const toastMessage = ref('')
let toastTimer = null

const remainingQuota = computed(() => MAX_IMAGES - detailImages.value.length)

const showToast = (msg) => {
  toastMessage.value = msg
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toastMessage.value = '' }, 2500)
}

const openLibraryModal = async (keyword = '') => {
  // 强制拦截并清洗 keyword：事件对象 / 空值均退回到当前封面标签或选题标题
  if (!keyword || typeof keyword === 'object' || String(keyword).includes('PointerEvent')) {
    keyword = activeCover.value?.search_tag
      || manualTitleInput.value
      || manualTopicInput.value
      || topics.value[selectedTopicIndex.value]?.title
      || '';
  }
  console.log('准备发送的图库 keyword:', keyword)
  librarySelected.value = new Set()
  showLibraryModal.value = true
  libraryLoading.value = true
  libraryImages.value = []
  try {
    const qs = keyword ? `?keyword=${encodeURIComponent(keyword)}` : ''
    const r = await fetch(`https://zrayxhs-sop-api.zeabur.app/api/library-images${qs}`, { method: 'GET' })
    if (!r.ok) throw new Error(`素材库接口异常 (${r.status})`)
    const data = await r.json()
    // 后端返回纯数组或 { images: [] } 两种格式均兼容
    libraryImages.value = Array.isArray(data) ? data : (data.images || [])
  } catch (e) {
    libraryImages.value = []
    showToast('素材库加载失败：' + e.message)
  } finally {
    libraryLoading.value = false
  }
}

const toggleLibraryImage = (url) => {
  if (librarySelected.value.has(url)) {
    librarySelected.value.delete(url)
    // 触发响应式更新
    librarySelected.value = new Set(librarySelected.value)
  } else {
    if (librarySelected.value.size >= remainingQuota.value) {
      showToast(`最多只能添加 ${MAX_IMAGES} 张配图`)
      return
    }
    librarySelected.value.add(url)
    librarySelected.value = new Set(librarySelected.value)
  }
}

const confirmLibrarySelection = () => {
  const toAdd = [...librarySelected.value]
  if (toAdd.length === 0) { showLibraryModal.value = false; return }
  if (detailImages.value.length + toAdd.length > MAX_IMAGES) {
    showToast(`最多只能添加 ${MAX_IMAGES} 张配图，当前只能再添加 ${remainingQuota.value} 张`)
    return
  }
  detailImages.value.push(...toAdd)
  librarySelected.value = new Set()
  showLibraryModal.value = false
}

const removeDetailImage = (i) => {
  detailImages.value.splice(i, 1)
}

const dragSrcIndex = ref(-1)
const dragOverIndex = ref(-1)

const onDragStart = (i) => { dragSrcIndex.value = i }
const onDragEnter = (i) => { dragOverIndex.value = i }
const onDragEnd   = () => {
  const from = dragSrcIndex.value
  const to   = dragOverIndex.value
  if (from !== -1 && to !== -1 && from !== to) {
    const arr = [...detailImages.value]
    const [item] = arr.splice(from, 1)
    arr.splice(to, 0, item)
    detailImages.value = arr
  }
  dragSrcIndex.value  = -1
  dragOverIndex.value = -1
}

const fetchContent = async () => {
  contentLoading.value = true
  contentText.value = ''
  topicCopy.value = ''
  tags.value = []
  tagsCopyFormat.value = ''
  detailImages.value = []
  try {
    const r = await fetch('https://zrayxhs-sop-api.zeabur.app/api/content-final', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        selected_topic:     manualTopicInput.value,
        selected_title:     manualTitleInput.value,
        selected_cover_url: activeCover.value?.imageUrl || '',
        selected_tag:       activeCover.value?.search_tag || activeCover.value?.desc || '',
      }),
    })
    if (!r.ok) throw new Error('WF3 接口响应异常')
    const data = await r.json()
    contentText.value      = data.content || ''
    tags.value             = Array.isArray(data.tags) ? data.tags : []
    tagsCopyFormat.value   = data.tags_copy_format || tags.value.join(' ')
    topicCopy.value        = tagsCopyFormat.value
    detailImages.value     = data.detail_images || []
  } catch (e) {
    contentText.value = '正文获取失败：' + e.message
  } finally {
    contentLoading.value = false
  }
}

const copyAll = async () => {
  const full = [contentText.value, topicCopy.value].filter(Boolean).join('\n\n')
  try {
    await navigator.clipboard.writeText(full)
    copyStatus.value = '已复制！'
    setTimeout(() => { copyStatus.value = '' }, 2000)
  } catch {
    copyStatus.value = '复制失败，请手动选取'
  }
}

// ── Step 5: 预览与发布 ────────────────────────────────────────
const syncStatus = ref('')
const syncMessage = ref('')
const coverContainerRef = ref(null)
const mergedCoverBase64 = ref('')
const currentCarouselIdx = ref(0)

const onCarouselScroll = (e) => {
  const c = e.target
  if (!c) return
  currentCarouselIdx.value = Math.round(c.scrollLeft / c.clientWidth)
}

const captureCover = async () => {
  if (!coverContainerRef.value) return
  try {
    const canvas = await html2canvas(coverContainerRef.value, {
      useCORS: true,
      allowTaint: false,
      scale: 4,
      backgroundColor: '#ffffff',
      logging: false,
    })
    mergedCoverBase64.value = canvas.toDataURL('image/png')
  } catch (e) {
    console.warn('[html2canvas] 截图失败:', e.message)
    mergedCoverBase64.value = ''
  }
}

const allImages = computed(() => {
  const imgs = []
  if (mergedCoverBase64.value) {
    imgs.push(mergedCoverBase64.value)
  } else if (activeCover.value?.imageUrl) {
    imgs.push(activeCover.value.imageUrl)
  }
  imgs.push(...detailImages.value)
  return imgs
})

const syncToFeishu = async () => {
  if (!mergedCoverBase64.value) {
    const go = window.confirm('⚠️ 封面合成截图未生成，导出将不含标题文字。\n\n确认继续导出无字底图？')
    if (!go) return
  }

  syncStatus.value = 'loading'
  syncMessage.value = '正在同步至飞书...'
  const sync_cover = mergedCoverBase64.value || activeCover.value?.imageUrl || ''
  try {
    const r = await fetch('https://zrayxhs-sop-api.zeabur.app/api/sync-to-feishu', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic:         manualTopicInput.value || topics.value[selectedTopicIndex.value]?.title || '',
        title:         manualTitleInput.value || '',
        cover_url:     activeCover.value?.imageUrl || '',
        cover_base64:  mergedCoverBase64.value,
        sync_cover,
        body_text:     contentText.value || '',
        tags:             tags.value,
        tags_copy_format: tagsCopyFormat.value,
        detail_images: detailImages.value,
      }),
    })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    const data = await r.json()
    if (!data.success) throw new Error(data.error || '未知错误')
    syncStatus.value = 'success'
    syncMessage.value = `Record ID: ${data.record_id}`
  } catch (e) {
    syncStatus.value = 'error'
    syncMessage.value = e.message
  }
}

// ── 步骤推进 ──────────────────────────────────────────────────
const nextStep = async () => {
  if (currentStep.value >= 5) return
  if (currentStep.value === 1) {
    const topicText = manualTopicInput.value || (topics.value[selectedTopicIndex.value]?.title ?? '')
    currentStep.value = 2
    fetchCovers(topicText)
  } else if (currentStep.value === 2) {
    currentStep.value = 3
    fetchContent()
  } else if (currentStep.value === 4) {
    currentStep.value = 5
    await nextTick()
    captureCover()
  } else {
    currentStep.value++
  }
  await nextTick()
  document.getElementById(`step-${currentStep.value}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

onMounted(() => { refreshTopics(); fetchTemplates() })
</script>

<template>
  <div class="app-root">
    <div class="app-shell">

      <!-- ── 侧边导航 ── -->
      <div class="sidebar">
        <div class="sidebar-brand">
          <img src="./assets/logo.png" alt="Logo" class="sidebar-logo" />
          <span class="sidebar-title">明堂三哥</span>
        </div>
        <nav class="sidebar-nav">
          <div v-for="(label, i) in ['选题推荐','封面 & 标题','正文生成','配图生成','预览与发布']" :key="i"
            :class="['nav-item', currentStep === i+1 ? 'nav-item--active' : currentStep > i+1 ? 'nav-item--done' : '']">
            <span class="nav-step">{{ String(i+1).padStart(2,'0') }}</span>{{ label }}
          </div>
        </nav>
      </div>

      <!-- ── 主内容区 ── -->
      <div class="main-content">

        <!-- ── Step 1: 选题 ── -->
        <div id="step-1" class="step-section">
          <div class="step-header">
            <div>
              <p class="step-label">Step 01</p>
              <h2 class="step-title">选题推荐</h2>
            </div>
            <button @click="refreshTopics" class="btn-ghost">换一批</button>
          </div>
          <div class="card-list">
            <div v-for="(topic, index) in topics" :key="topic.id" @click="selectTopic(index)"
              :class="['topic-card', selectedTopicIndex === index ? 'topic-card--active' : '']">
              <h3 class="topic-card__title">{{ topic.title }}</h3>
              <p class="topic-card__desc">{{ topic.desc }}</p>

              <button
                v-if="topic.inspiration_source || topic.engagement_data"
                class="topic-card__toggle"
                @click.stop="toggleTopicDetails(index)"
                type="button"
              >
                {{ topic.isExpanded ? '点击收起详情 ▲' : '点击查看详情 ▼' }}
              </button>

              <div v-show="topic.isExpanded" class="topic-details" @click.stop>
                <p v-if="topic.inspiration_source" class="topic-details__row">
                  <span class="topic-details__icon">💡</span>
                  <span class="topic-details__label">灵感来源：</span>
                  <span class="topic-details__value">{{ topic.inspiration_source }}</span>
                </p>
                <p v-if="topic.engagement_data" class="topic-details__row">
                  <span class="topic-details__icon">🔥</span>
                  <span class="topic-details__label">互动数据：</span>
                  <span class="topic-details__value">{{ topic.engagement_data }}</span>
                </p>
              </div>
            </div>
          </div>
          <div class="field-group">
            <label class="field-label">手动调整选题</label>
            <textarea v-model="manualTopicInput" class="field-textarea" placeholder="确认或修改选题文案..."></textarea>
          </div>
          <button v-if="currentStep === 1" @click="nextStep" class="btn-primary btn-full">确认选题 → 生成封面</button>
        </div>

        <!-- ── Step 2: 封面 & 标题 ── -->
        <div id="step-2" v-if="currentStep >= 2" class="step2-shell">

          <!-- Loading 全屏骨架 -->
          <div v-if="coversLoading" class="step2-loading">
            <div class="spinner spinner--lg"></div>
            <span class="loading-hint">正在检索素材库...</span>
          </div>

          <!-- 左右分栏主体 -->
          <div v-else class="step2-layout">

            <!-- ── 左侧：封面预览区 ── -->
            <div class="step2-left">
              <!-- 大封面：外层负责圆角视觉，内层 ref 为纯直角矩形供 html2canvas 截图 -->
              <div style="border-radius: 12px; overflow: hidden; width: 100%; height: 100%;">
                <div ref="coverContainerRef" style="position: relative; width: 100%; height: 100%; overflow: hidden;">
                <img
                  :src="activeCover?.imageUrl ? 'https://zrayxhs-sop-api.zeabur.app/api/proxy-img?url=' + encodeURIComponent(activeCover.imageUrl) : ''"
                  crossorigin="anonymous"
                  style="width: 100%; height: 100%; object-fit: cover;"
                />
                <div style="position: absolute; bottom: 0; left: 0; width: 100%; padding: 24px; box-sizing: border-box; background: linear-gradient(to top, rgba(0,0,0,0.8), transparent); z-index: 999;">
                  <h3 style="color: #ffffff; font-family: 'Noto Serif SC', serif; font-size: 22px; font-weight: 800; margin: 0; line-height: 1.4; text-shadow: 0 2px 4px rgba(0,0,0,0.5);">
                    {{ manualTitleInput || activeCover?.title || '请先生成或选择标题' }}
                  </h3>
                </div>
                </div>
              </div>
              <!-- 备选缩略图横排 -->
              <div class="cover-strip">
                <div v-for="(cover, index) in covers" :key="cover.id" @click="selectCover(index)"
                  :class="['strip-thumb', selectedCoverIndex === index ? 'strip-thumb--active' : '']">
                  <img
                    v-if="cover.imageUrl"
                    :src="proxyUrl(cover.imageUrl)"
                    :alt="cover.title"
                    class="strip-thumb__img"
                    @error="(e) => { e.target.style.display = 'none'; e.target.parentElement.style.display = 'none' }"
                  />
                  <div v-else class="strip-thumb__empty"></div>
                  <div v-if="selectedCoverIndex === index" class="strip-thumb__check">
                    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"/></svg>
                  </div>
                </div>
              </div>
            </div>

            <!-- ── 右侧：操作区 ── -->
            <div class="step2-right">
              <!-- 顶部标题行 -->
              <div class="step2-right__header">
                <div>
                  <p class="step-label">Step 02</p>
                  <h2 class="step-title">封面 &amp; 标题</h2>
                </div>
                <button @click="fetchCovers(manualTopicInput)" class="btn-ghost">换一批</button>
              </div>

              <!-- 候选标题列表（可滚动） -->
              <div class="step2-right__body">
                <p class="field-label">候选标题</p>
                <div class="title-list">
                  <div v-for="(cover, index) in covers" :key="cover.id" @click="selectCover(index)"
                    :class="['title-item', selectedCoverIndex === index ? 'title-item--active' : '']">
                    <span class="title-item__index">{{ String(index + 1).padStart(2, '0') }}</span>
                    <div class="title-item__content">
                      <span class="title-item__text">{{ cover.title || '（无标题）' }}</span>
                      <span v-if="cover.search_tag" class="title-item__tag"># {{ cover.search_tag }}</span>
                    </div>
                  </div>
                </div>

                <!-- 标题模板 -->
                <div class="field-group">
                  <p class="field-label">标题模板</p>
                  <div class="tpl-chips">
                    <button v-for="(tpl, ti) in templates" :key="tpl.id" @click="selectedTemplateIndex = ti"
                      :class="['tpl-chip', selectedTemplateIndex === ti ? 'tpl-chip--active' : '']">
                      {{ tpl.name }}
                    </button>
                  </div>
                </div>

                <!-- 微调输入 -->
                <div class="field-group">
                  <label class="field-label">微调标题文案</label>
                  <textarea v-model="manualTitleInput" class="field-textarea field-textarea--sm" placeholder="修改标题，左侧封面实时预览..."></textarea>
                </div>
              </div>

              <!-- 底部固定按钮 -->
              <div class="step2-right__footer">
                <button v-if="currentStep === 2" @click="nextStep" class="btn-primary btn-full" style="margin-top:0;">确认封面与标题 → 生成正文</button>
              </div>
            </div>

          </div>
        </div>

        <!-- ── Step 3: 正文 ── -->
        <div id="step-3" v-if="currentStep >= 3" class="step-section step-section--divider">
          <div class="step-header">
            <div>
              <p class="step-label">Step 03</p>
              <h2 class="step-title">正文生成</h2>
            </div>
            <button v-if="!contentLoading" @click="fetchContent" class="btn-ghost">重新生成</button>
          </div>

          <div v-if="contentLoading" class="loading-state">
            <div class="spinner spinner--lg"></div>
            <div class="loading-state__text">
              <p class="loading-state__title">正在对标爆款库，生成文案中...</p>
              <p class="loading-state__sub">通常需要 30–60 秒，请稍候</p>
            </div>
          </div>

          <div v-else class="content-form">
            <div class="field-group">
              <div class="field-row">
                <label class="field-label">正文内容</label>
                <span class="field-count">{{ contentText.length }} 字</span>
              </div>
              <textarea v-model="contentText" class="field-textarea field-textarea--tall" placeholder="正文将在此显示..."></textarea>
            </div>

            <div class="field-group">
              <label class="field-label">话题标签</label>
              <textarea v-model="topicCopy" class="field-textarea field-textarea--xs" placeholder="#话题标签 将在此显示..."></textarea>
            </div>

            <div class="action-row">
              <button @click="copyAll" class="btn-primary">一键复制正文 + 话题</button>
              <span v-if="copyStatus" class="copy-status">{{ copyStatus }}</span>
            </div>

            <button v-if="currentStep === 3" @click="nextStep" class="btn-primary btn-full">确认正文 → 查看配图</button>
          </div>
        </div>

        <!-- ── Step 4: 详情图 ── -->
        <div id="step-4" v-if="currentStep >= 4" class="step-section step-section--divider">
          <div class="step-header">
            <div>
              <p class="step-label">Step 04</p>
              <h2 class="step-title">配图预览</h2>
            </div>
            <button @click="openLibraryModal((manualTitleInput || activeCover?.title || '') + ' ' + (activeCover?.search_tag || ''))" class="btn-ghost" :disabled="detailImages.length >= 18">
              + 从素材库添加
            </button>
          </div>

          <!-- 配额提示 -->
          <p class="quota-hint">
            已选 <strong>{{ detailImages.length }}</strong> 张，
            <span :class="remainingQuota === 0 ? 'quota-hint--full' : ''">
              {{ remainingQuota > 0 ? `还能添加 ${remainingQuota} 张` : '已达上限（18 张）' }}
            </span>
          </p>

          <div v-if="detailImages.length === 0" class="empty-state">
            暂无详情图，WF3 未返回 detail_images 字段
          </div>

          <div v-else class="detail-grid">
            <div
              v-for="(imgUrl, i) in detailImages"
              :key="i"
              class="detail-item"
              draggable="true"
              :class="{ 'detail-item--drag-over': dragOverIndex === i && dragSrcIndex !== i }"
              @dragstart="onDragStart(i)"
              @dragenter.prevent="onDragEnter(i)"
              @dragover.prevent
              @dragend="onDragEnd"
            >
              <img
                v-if="imgUrl && imgUrl.length > 5 && imgUrl.startsWith('http')"
                :src="proxyUrl(imgUrl)"
                :alt="`详情图 ${i+1}`"
                class="detail-item__img"
                @error="(e) => { e.target.style.display = 'none'; e.target.parentElement.style.display = 'none' }"
              />
              <button class="detail-item__remove" @click="removeDetailImage(i)" title="移除">✕</button>
            </div>
            <!-- 添加入口：仅在未满 18 张时显示 -->
            <div v-if="detailImages.length < 18" class="detail-item detail-item--add" @click="openLibraryModal((manualTitleInput || activeCover?.title || '') + ' ' + (activeCover?.search_tag || ''))">
              <span class="detail-item__add-icon">＋</span>
              <span class="detail-item__add-label">添加配图</span>
            </div>
          </div>

          <button v-if="currentStep === 4" @click="nextStep" class="btn-primary" style="margin-top:2rem;">确认配图 → 预览与发布</button>
        </div>

        <!-- ── Library Modal ── -->
        <Teleport to="body">
          <div v-if="showLibraryModal" class="lib-overlay" @click.self="showLibraryModal = false">
            <div class="lib-modal">
              <!-- 头部 -->
              <div class="lib-modal__header">
                <div>
                  <h3 class="lib-modal__title">素材库</h3>
                  <p class="lib-modal__quota">
                    还能添加 <strong>{{ remainingQuota }}</strong> 张 · 已选 {{ librarySelected.size }} 张
                  </p>
                </div>
                <button class="lib-modal__close" @click="showLibraryModal = false">✕</button>
              </div>

              <!-- 内容区 -->
              <div class="lib-modal__body">
                <div v-if="libraryLoading" class="lib-modal__loading">
                  <div class="spinner spinner--lg"></div>
                  <p>正在检索素材库...</p>
                </div>
                <div v-else-if="libraryImages.length === 0" class="lib-modal__empty">
                  素材库暂无图片
                </div>
                <div v-else class="lib-modal__grid">
                  <div
                    v-for="(item, i) in libraryImages"
                    :key="item.id || i"
                    :class="['lib-item', librarySelected.has(item.imageUrl) ? 'lib-item--selected' : '']"
                    @click="toggleLibraryImage(item.imageUrl)"
                  >
                    <img v-if="item.imageUrl" :src="'https://zrayxhs-sop-api.zeabur.app/api/proxy-img?url=' + encodeURIComponent(item.imageUrl)" :alt="`素材 ${i+1}`" class="lib-item__img"
                      crossorigin="anonymous"
                      loading="lazy"
                      decoding="async"
                      @error="(e) => e.target.style.opacity = '0.3'" />
                    <div v-if="librarySelected.has(item.imageUrl)" class="lib-item__check">✓</div>
                  </div>
                </div>
              </div>

              <!-- 底部操作 -->
              <div class="lib-modal__footer">
                <span class="lib-modal__footer-hint">
                  {{ remainingQuota === 0 ? '已达上限，无法继续选择' : `最多可再选 ${remainingQuota} 张` }}
                </span>
                <div class="lib-modal__footer-actions">
                  <button class="btn-ghost" @click="showLibraryModal = false">取消</button>
                  <button class="btn-primary" @click="confirmLibrarySelection" :disabled="librarySelected.size === 0">
                    添加 {{ librarySelected.size > 0 ? librarySelected.size + ' 张' : '' }}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </Teleport>

        <!-- ── Toast 提示 ── -->
        <Teleport to="body">
          <Transition name="toast">
            <div v-if="toastMessage" class="toast">{{ toastMessage }}</div>
          </Transition>
        </Teleport>

        <!-- ── Step 5: 预览与发布 ── -->
        <div id="step-5" v-if="currentStep >= 5" class="step-section step-section--divider">
          <div class="step-header">
            <div>
              <p class="step-label">Step 05</p>
              <h2 class="step-title">小红书排版预览与发布</h2>
              <p class="step-sub">确认内容无误后，一键导出至飞书多维表格</p>
            </div>
          </div>

          <!-- 小红书手机卡片（封面=轮播第0张 + 配图 + 正文一体化） -->
          <div class="xhs-card">
            <!-- 图片轮播区 -->
            <div class="xhs-carousel" @scroll="onCarouselScroll">
              <template v-if="allImages.length > 0">
                <div v-for="(imgUrl, i) in allImages" :key="i" class="xhs-carousel__slide">
                  <img
                    :src="proxyUrl(imgUrl)"
                    :alt="`图片 ${i+1}`"
                    class="xhs-carousel__img"
                    @error="(e) => { console.warn('[IMG] 预览图加载失败:', e.target.src) }"
                  />
                </div>
              </template>
              <div v-else class="xhs-carousel__empty">暂无图片</div>
            </div>

            <!-- 图片数量指示点 -->
            <div v-if="allImages.length > 1" class="xhs-dots">
              <div v-for="(_, i) in allImages" :key="i"
                :class="['xhs-dot', { 'xhs-dot--active': currentCarouselIdx === i }]">
              </div>
            </div>

            <!-- 文字内容区 -->
            <div class="xhs-body">
              <h3 class="xhs-title">{{ manualTitleInput || activeCover?.title || '（未填写标题）' }}</h3>
              <p class="xhs-content">{{ contentText || '（正文为空）' }}</p>
              <div v-if="tags.length > 0" class="xhs-tags">
                <span
                  v-for="(tag, i) in tags"
                  :key="i"
                  class="xhs-tag"
                >{{ tag }}</span>
              </div>
            </div>
          </div>

          <!-- 导出按钮区 -->
          <div class="publish-actions">
            <button
              @click="syncToFeishu"
              :disabled="syncStatus === 'loading' || syncStatus === 'success'"
              :class="['publish-btn',
                syncStatus === 'success' ? 'publish-btn--success' :
                syncStatus === 'error'   ? 'publish-btn--error' :
                syncStatus === 'loading' ? 'publish-btn--loading' :
                'publish-btn--default']"
            >
              <span v-if="syncStatus === 'loading'" class="publish-btn__spinner">
                <span class="spinner spinner--xs"></span>
                正在导出至飞书...
              </span>
              <span v-else-if="syncStatus === 'success'">✓ 已成功导出至飞书</span>
              <span v-else-if="syncStatus === 'error'">导出失败，点击重试</span>
              <span v-else>确认无误，一键导出飞书</span>
            </button>

            <div v-if="syncMessage" :class="['publish-msg', `publish-msg--${syncStatus}`]">
              <template v-if="syncStatus === 'success'">
                <p class="publish-msg__title">数据已成功存入飞书笔记创作表</p>
                <p class="publish-msg__sub">{{ syncMessage }}</p>
              </template>
              <template v-else>{{ syncMessage }}</template>
            </div>
          </div>
        </div>

      </div>
    </div>
  </div>
</template>

<style>
/* ── Reset & Base ── */
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
::-webkit-scrollbar { width: 0; background: transparent; }

html, body {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100vh;
  overflow: hidden;
}

body, #app {
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue', sans-serif;
  background:
    radial-gradient(ellipse 80% 60% at 20% 10%, rgba(160, 200, 255, 0.65) 0%, transparent 60%),
    radial-gradient(ellipse 60% 50% at 80% 20%, rgba(255, 180, 220, 0.45) 0%, transparent 55%),
    radial-gradient(ellipse 70% 80% at 50% 100%, rgba(140, 190, 240, 0.5) 0%, transparent 65%),
    linear-gradient(160deg, #eef2f8 0%, #dce6f2 50%, #cdd9ec 100%);
  min-height: 100vh;
  width: 100vw;
  color: #334155;
  -webkit-font-smoothing: antialiased;
}

/* ── App Shell ── */
.app-root {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
}

.app-shell {
  width: 100%;
  max-width: 1280px;
  height: 90vh;
  display: flex;
  background: rgba(255, 255, 255, 0.45);
  backdrop-filter: saturate(180%) blur(40px);
  -webkit-backdrop-filter: saturate(180%) blur(40px);
  border: 1px solid rgba(255, 255, 255, 0.7);
  border-radius: 22px;
  box-shadow:
    0 2px 0 rgba(255, 255, 255, 0.85) inset,
    0 20px 60px rgba(0, 0, 0, 0.08),
    0 4px 16px rgba(0, 0, 0, 0.04);
  overflow: hidden;
}

/* ── Sidebar ── */
.sidebar {
  width: 13rem;
  flex-shrink: 0;
  background: rgba(255, 255, 255, 0.4);
  backdrop-filter: saturate(180%) blur(40px);
  -webkit-backdrop-filter: saturate(180%) blur(40px);
  border-right: 1px solid rgba(255, 255, 255, 0.65);
  padding: 0;
  display: flex;
  flex-direction: column;
}

.sidebar-brand {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 32px 24px 28px;
  border-bottom: 1px solid rgba(0, 0, 0, 0.04);
  margin-bottom: 0.75rem;
}

.sidebar-logo {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  object-fit: cover;
  flex-shrink: 0;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08), 0 1px 3px rgba(0, 0, 0, 0.05);
  transition: transform 0.3s cubic-bezier(0.25, 0.8, 0.25, 1);
}
.sidebar-logo:hover { transform: scale(1.05); }

.sidebar-title {
  font-family: "Noto Serif SC", "Source Han Serif SC", "STZhongsong", "宋体", serif;
  font-size: 22px;
  font-weight: 800;
  letter-spacing: 1px;
  color: #1d1d1f;
  line-height: 1.2;
  white-space: nowrap;
}

.sidebar-nav { display: flex; flex-direction: column; gap: 2px; padding: 0 12px; }

.nav-item {
  padding: 0.55rem 0.75rem;
  border-radius: 10px;
  font-size: 0.75rem;
  font-weight: 400;
  color: #86868b;
  cursor: default;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.nav-item--active {
  background: rgba(0, 0, 0, 0.06);
  color: #1d1d1f;
  font-weight: 600;
}
.nav-item--done { color: #c7c7cc; text-decoration: line-through; }
.nav-step { font-size: 0.625rem; opacity: 0.5; }

/* ── Main Content ── */
.main-content {
  flex: 1;
  overflow-y: auto;
  scroll-behavior: smooth;
  background: transparent;
}

/* ── Step Sections ── */
.step-section {
  padding: 2.5rem 3rem;
  max-width: 680px;
  margin: 0 auto;
}
.step-section--divider { border-top: 1px solid rgba(148, 163, 184, 0.15); }

.step-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 1.75rem;
}
.step-label {
  font-size: 0.625rem;
  text-transform: uppercase;
  letter-spacing: 0.2em;
  color: #94a3b8;
  font-weight: 600;
  margin-bottom: 0.25rem;
}
.step-title {
  font-size: 1.25rem;
  font-weight: 900;
  color: #1d1d1f;
  letter-spacing: -0.02em;
}
.step-sub { font-size: 0.75rem; color: #94a3b8; margin-top: 0.25rem; }

/* ── Buttons ── */
.btn-primary {
  background: #3a3a3c;
  color: #fff;
  border: none;
  border-radius: 12px;
  padding: 0.75rem 1.5rem;
  font-size: 0.8rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  cursor: pointer;
  transition: all 0.3s ease;
  box-shadow: 0 4px 12px rgba(58, 58, 60, 0.25);
}
.btn-primary:hover {
  background: #2c2c2e;
  transform: translateY(-1px);
  box-shadow: 0 6px 16px rgba(58, 58, 60, 0.35);
}
.btn-primary:active { transform: translateY(0) scale(0.98); box-shadow: 0 2px 6px rgba(58, 58, 60, 0.2); }
.btn-full { width: 100%; margin-top: 1.25rem; padding: 0.9rem; }

.btn-ghost {
  font-size: 0.75rem;
  color: #94a3b8;
  background: rgba(255,255,255,0.6);
  border: 1px solid rgba(148, 163, 184, 0.3);
  border-radius: 10px;
  padding: 0.4rem 0.875rem;
  cursor: pointer;
  transition: all 0.15s ease;
  backdrop-filter: blur(8px);
}
.btn-ghost:hover {
  color: #1d1d1f;
  border-color: rgba(0, 0, 0, 0.2);
  background: rgba(255,255,255,0.9);
  box-shadow: 0 2px 8px rgba(0,0,0,0.06);
}

/* ── Cards ── */
.card-list { display: flex; flex-direction: column; gap: 0.625rem; }

.topic-card {
  background: rgba(255,255,255,0.6);
  border: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 16px;
  padding: 1rem 1.25rem;
  cursor: pointer;
  transition: all 0.15s ease;
  backdrop-filter: blur(8px);
}
.topic-card:hover {
  border-color: rgba(0, 0, 0, 0.15);
  box-shadow: 0 4px 16px rgba(0,0,0,0.06);
  transform: translateY(-1px);
}
.topic-card--active {
  background: rgba(0, 0, 0, 0.05);
  border-color: rgba(0, 0, 0, 0.15);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.06);
}
.topic-card__title {
  font-size: 0.875rem;
  font-weight: 600;
  color: #1d1d1f;
  margin-bottom: 0.2rem;
}
.topic-card--active .topic-card__title { color: #1d1d1f; }
.topic-card__desc { font-size: 0.75rem; color: #64748b; line-height: 1.5; }
.topic-card--active .topic-card__desc { color: #6e6e73; }

.topic-card__toggle {
  margin-top: 0.625rem;
  background: transparent;
  border: none;
  padding: 0;
  font-size: 0.7rem;
  color: #3b82f6;
  font-weight: 600;
  letter-spacing: 0.02em;
  cursor: pointer;
  transition: opacity 0.15s;
}
.topic-card__toggle:hover { opacity: 0.75; }

.topic-details {
  margin-top: 0.625rem;
  padding: 0.75rem 0.875rem;
  background: rgba(248, 250, 252, 0.8);
  border: 1px solid rgba(148, 163, 184, 0.18);
  border-radius: 10px;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}
.topic-details__row {
  font-size: 0.72rem;
  color: #475569;
  line-height: 1.55;
  display: flex;
  align-items: flex-start;
  gap: 0.375rem;
  margin: 0;
}
.topic-details__icon { flex-shrink: 0; }
.topic-details__label { color: #64748b; font-weight: 600; flex-shrink: 0; }
.topic-details__value { color: #1d1d1f; }

/* ── Form Fields ── */
.field-group { margin-top: 1.25rem; }
.field-label {
  display: block;
  font-size: 0.625rem;
  text-transform: uppercase;
  letter-spacing: 0.15em;
  color: #94a3b8;
  font-weight: 600;
  margin-bottom: 0.5rem;
}
.field-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem; }
.field-count { font-size: 0.625rem; color: #94a3b8; }

.field-textarea {
  width: 100%;
  background: rgba(248, 250, 252, 0.8);
  border: 1px solid rgba(148, 163, 184, 0.25);
  border-radius: 14px;
  padding: 0.875rem 1rem;
  font-size: 0.875rem;
  color: #1d1d1f;
  resize: none;
  outline: none;
  transition: all 0.2s ease;
  line-height: 1.6;
  height: 6rem;
  font-family: inherit;
  backdrop-filter: blur(4px);
}
.field-textarea:focus {
  border-color: rgba(0, 0, 0, 0.25);
  background: rgba(255,255,255,0.95);
  box-shadow: 0 0 0 3px rgba(0, 0, 0, 0.05);
}
.field-textarea--sm { height: 5rem; }
.field-textarea--xs { height: 4rem; }
.field-textarea--tall { height: 16rem; }

/* ── Cover Layout ── */
.cover-skeleton { display: flex; gap: 1.25rem; }
.cover-skeleton__main {
  width: 260px;
  flex-shrink: 0;
  aspect-ratio: 3/4;
  background: rgba(241, 245, 249, 0.8);
  border: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
}
.cover-skeleton__thumbs { display: flex; flex-direction: column; gap: 0.625rem; width: 88px; flex-shrink: 0; }
.cover-skeleton__thumb {
  aspect-ratio: 3/4;
  background: rgba(241, 245, 249, 0.8);
  border: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 12px;
  animation: pulse 1.5s ease-in-out infinite;
}

.cover-layout { display: flex; gap: 1.25rem; align-items: flex-start; }
.cover-main { flex-shrink: 0; width: 260px; }

.cover-preview {
  position: relative;
  border-radius: 20px;
  overflow: hidden;
  border: 1px solid rgba(148, 163, 184, 0.2);
  box-shadow: 0 12px 40px rgba(0,0,0,0.1);
  background: #f1f5f9;
  aspect-ratio: 3/4;
}
.cover-preview__placeholder {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  background: rgba(241, 245, 249, 0.9);
}
.cover-preview__img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cover-thumbs { display: flex; flex-direction: column; gap: 0.625rem; flex-shrink: 0; width: 88px; }

.thumb-item {
  position: relative;
  border-radius: 12px;
  overflow: hidden;
  cursor: pointer;
  aspect-ratio: 3/4;
  border: 2px solid rgba(148, 163, 184, 0.2);
  transition: all 0.15s ease;
}
.thumb-item:hover { border-color: rgba(0, 0, 0, 0.2); transform: scale(1.02); }
.thumb-item--active {
  border-color: rgba(0, 0, 0, 0.3);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08);
  transform: scale(1.03);
}
.thumb-item__img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.thumb-item__empty { position: absolute; inset: 0; background: #e2e8f0; }
.thumb-item__check {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 18px;
  height: 18px;
  background: rgba(0, 0, 0, 0.55);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
}
.thumb-item__check svg { width: 10px; height: 10px; color: #fff; }

/* ── Template Chips ── */
.tpl-chips { display: flex; flex-wrap: wrap; gap: 0.375rem; }
.tpl-chip {
  padding: 0.3rem 0.75rem;
  border-radius: 8px;
  font-size: 0.7rem;
  font-weight: 500;
  border: 1px solid rgba(148, 163, 184, 0.25);
  background: rgba(255,255,255,0.7);
  color: #64748b;
  cursor: pointer;
  transition: all 0.15s ease;
}
.tpl-chip:hover { border-color: rgba(0, 0, 0, 0.18); color: #1d1d1f; }
.tpl-chip--active { background: rgba(0, 0, 0, 0.07); border-color: rgba(0, 0, 0, 0.15); color: #1d1d1f; font-weight: 600; }

/* ── Content Form ── */
.content-form { max-width: 640px; display: flex; flex-direction: column; gap: 1.25rem; }
.action-row { display: flex; align-items: center; gap: 0.875rem; }
.copy-status { font-size: 0.8rem; color: #64748b; }

/* ── Loading States ── */
.loading-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 5rem 0;
  gap: 1.25rem;
}
.loading-state__text { text-align: center; }
.loading-state__title { font-size: 0.875rem; font-weight: 600; color: #1d1d1f; margin-bottom: 0.25rem; }
.loading-state__sub { font-size: 0.75rem; color: #94a3b8; }

.loading-hint, .placeholder-hint { font-size: 0.75rem; color: #94a3b8; }

/* ── Spinner ── */
.spinner {
  width: 2rem;
  height: 2rem;
  border: 2px solid rgba(148, 163, 184, 0.3);
  border-top-color: #334155;
  border-radius: 50%;
  animation: spin 0.7s linear infinite;
}
.spinner--sm { width: 1.5rem; height: 1.5rem; }
.spinner--xs { width: 1rem; height: 1rem; border-width: 2px; }
.spinner--lg { width: 3rem; height: 3rem; }

/* ── Detail Grid ── */
.detail-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; max-width: 640px; }
.detail-item {
  aspect-ratio: 3/4;
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid rgba(148, 163, 184, 0.2);
  box-shadow: 0 4px 16px rgba(0,0,0,0.06);
  background: #f1f5f9;
  position: relative;
}
.detail-item__img { width: 100%; height: 100%; object-fit: cover; }
.detail-item { cursor: grab; }
.detail-item:active { cursor: grabbing; }
.detail-item--drag-over { outline: 2px dashed #94a3b8; opacity: 0.65; }
.detail-item__remove {
  position: absolute; top: 6px; right: 6px;
  width: 22px; height: 22px; border-radius: 50%;
  background: rgba(0,0,0,0.55); color: #fff;
  border: none; cursor: pointer; font-size: 11px;
  display: flex; align-items: center; justify-content: center;
  opacity: 0; transition: opacity 0.15s;
}
.detail-item:hover .detail-item__remove { opacity: 1; }
.detail-item--add {
  border: 2px dashed rgba(148, 163, 184, 0.45);
  background: rgba(255,255,255,0.5);
  display: flex; flex-direction: column;
  align-items: center; justify-content: center;
  gap: 0.4rem; cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}
.detail-item--add:hover { border-color: #3a3a3c; background: rgba(255,255,255,0.75); }
.detail-item__plus { font-size: 1.75rem; color: #94a3b8; line-height: 1; }
.detail-item--add:hover .detail-item__plus { color: #3a3a3c; }
.detail-item__add-label { font-size: 0.7rem; color: #94a3b8; }
.detail-item--add:hover .detail-item__add-label { color: #3a3a3c; }

/* ── Quota Hint ── */
.quota-hint { font-size: 0.78rem; color: #64748b; margin-bottom: 0.75rem; }
.quota-hint--full { color: #ef4444; font-weight: 600; }

/* ── Library Modal ── */
.lib-overlay {
  position: fixed; inset: 0; z-index: 1000;
  background: rgba(0,0,0,0.45);
  backdrop-filter: blur(6px);
  display: flex; align-items: center; justify-content: center;
}
.lib-modal {
  width: min(680px, 92vw);
  max-height: 80vh;
  background: rgba(255,255,255,0.92);
  backdrop-filter: saturate(180%) blur(30px);
  -webkit-backdrop-filter: saturate(180%) blur(30px);
  border: 1px solid rgba(255,255,255,0.8);
  border-radius: 22px;
  box-shadow: 0 24px 80px rgba(0,0,0,0.18);
  display: flex; flex-direction: column; overflow: hidden;
}
.lib-modal__header {
  display: flex; align-items: flex-start; justify-content: space-between;
  padding: 1.25rem 1.5rem 1rem;
  border-bottom: 1px solid rgba(148,163,184,0.15);
}
.lib-modal__title { font-size: 1.05rem; font-weight: 700; color: #1d1d1f; margin: 0 0 0.2rem; }
.lib-modal__quota { font-size: 0.78rem; color: #64748b; margin: 0; }
.lib-modal__close {
  width: 28px; height: 28px; border-radius: 50%;
  background: rgba(0,0,0,0.07); border: none; cursor: pointer;
  font-size: 13px; color: #64748b; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
}
.lib-modal__close:hover { background: rgba(0,0,0,0.13); }
.lib-modal__body { flex: 1; overflow-y: auto; padding: 1rem 1.5rem; }
.lib-modal__loading, .lib-modal__empty {
  display: flex; flex-direction: column; align-items: center;
  justify-content: center; gap: 0.75rem; min-height: 200px;
  color: #94a3b8; font-size: 0.875rem;
}
.lib-modal__grid {
  display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.75rem;
}
.lib-item {
  aspect-ratio: 3/4; border-radius: 10px; overflow: hidden;
  cursor: pointer; position: relative;
  border: 2px solid transparent;
  transition: border-color 0.15s, transform 0.1s;
}
.lib-item:hover { transform: scale(1.02); }
.lib-item--selected { border-color: #3a3a3c; }
.lib-item--disabled { opacity: 0.4; cursor: not-allowed; }
.lib-item__img { width: 100%; height: 100%; object-fit: cover; display: block; }
.lib-item__check {
  position: absolute; top: 6px; right: 6px;
  width: 22px; height: 22px; border-radius: 50%;
  background: #3a3a3c; color: #fff;
  font-size: 12px; font-weight: 700;
  display: flex; align-items: center; justify-content: center;
}
.lib-modal__footer {
  display: flex; align-items: center; justify-content: space-between;
  padding: 0.875rem 1.5rem;
  border-top: 1px solid rgba(148,163,184,0.15);
}
.lib-modal__count { font-size: 0.78rem; color: #64748b; }
.lib-modal__actions { display: flex; gap: 0.75rem; }

/* ── Toast ── */
.toast {
  position: fixed; bottom: 2rem; left: 50%; transform: translateX(-50%);
  background: rgba(30,30,30,0.88); color: #fff;
  padding: 0.6rem 1.25rem; border-radius: 100px;
  font-size: 0.85rem; z-index: 2000;
  backdrop-filter: blur(10px);
  box-shadow: 0 8px 24px rgba(0,0,0,0.2);
  white-space: nowrap;
}
.toast-enter-active, .toast-leave-active { transition: opacity 0.25s, transform 0.25s; }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translateX(-50%) translateY(8px); }

/* ── Empty State ── */
.empty-state {
  padding: 2.5rem;
  text-align: center;
  color: #94a3b8;
  font-size: 0.875rem;
  border: 1px dashed rgba(148, 163, 184, 0.3);
  border-radius: 16px;
  background: rgba(248, 250, 252, 0.5);
}

/* ── XHS Preview Card ── */
.xhs-card {
  max-width: 400px;
  margin: 0 auto;
  border-radius: 28px;
  overflow: hidden;
  background: rgba(255,255,255,0.85);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border: 1px solid rgba(255,255,255,0.6);
  box-shadow: 0 20px 60px rgba(0,0,0,0.1);
}
.xhs-carousel {
  display: flex;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scroll-behavior: smooth;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}
.xhs-carousel__slide { flex-shrink: 0; width: 100%; scroll-snap-align: center; }
.xhs-carousel__img { width: 100%; aspect-ratio: 3/4; object-fit: cover; display: block; }
.xhs-carousel__empty {
  flex-shrink: 0;
  width: 100%;
  aspect-ratio: 3/4;
  background: #f1f5f9;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #94a3b8;
  font-size: 0.875rem;
}
.xhs-dots { display: flex; justify-content: center; gap: 6px; padding: 0.75rem 0 0.25rem; }
.xhs-dot { width: 6px; height: 6px; border-radius: 3px; background: #cbd5e1; transition: all 0.2s; }
.xhs-dot--active { width: 12px; background: #334155; }
.xhs-body { padding: 1.25rem 1.5rem 1.75rem; display: flex; flex-direction: column; gap: 0.75rem; }
.xhs-title { font-size: 1.125rem; font-weight: 700; color: #1d1d1f; line-height: 1.4; }
.xhs-content { font-size: 0.875rem; color: #475569; line-height: 1.7; white-space: pre-wrap; }
.xhs-tags { display: flex; flex-wrap: wrap; gap: 0.375rem 0.5rem; }
.xhs-tag { font-size: 0.875rem; color: #3b82f6; font-weight: 500; }

/* ── Publish Actions ── */
.publish-actions { max-width: 400px; margin: 1.5rem auto 0; display: flex; flex-direction: column; gap: 0.75rem; }
.publish-btn {
  width: 100%;
  border: none;
  border-radius: 18px;
  padding: 1rem;
  font-size: 0.875rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  cursor: pointer;
  transition: all 0.2s ease;
}
.publish-btn--default {
  background: #3a3a3c;
  color: #fff;
  box-shadow: 0 4px 12px rgba(58, 58, 60, 0.25);
}
.publish-btn--default:hover {
  background: #2c2c2e;
  transform: translateY(-1px);
  box-shadow: 0 6px 16px rgba(58, 58, 60, 0.35);
}
.publish-btn--success { background: #22c55e; color: #fff; cursor: default; box-shadow: 0 8px 24px rgba(34, 197, 94, 0.25); }
.publish-btn--error { background: #ef4444; color: #fff; box-shadow: 0 8px 24px rgba(239, 68, 68, 0.25); }
.publish-btn--error:hover { background: #dc2626; }
.publish-btn--loading { background: #e2e8f0; color: #94a3b8; cursor: wait; }
.publish-btn__spinner { display: flex; align-items: center; justify-content: center; gap: 0.5rem; }

.publish-msg {
  border-radius: 16px;
  padding: 1rem;
  font-size: 0.875rem;
  text-align: center;
  border: 1px solid;
  transition: all 0.2s;
}
.publish-msg--success { background: #f0fdf4; border-color: #bbf7d0; color: #15803d; }
.publish-msg--error   { background: #fef2f2; border-color: #fecaca; color: #dc2626; }
.publish-msg--loading { background: #f8fafc; border-color: #e2e8f0; color: #64748b; }
.publish-msg__title { font-weight: 700; margin-bottom: 0.2rem; }
.publish-msg__sub { font-size: 0.75rem; opacity: 0.7; }

/* ── Cover Preview Final (Step 5) ── */
.preview-card {
  max-width: 400px;
  margin: 0 auto 1.5rem;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 8px 32px rgba(0,0,0,0.12);
}
.preview-image {
  width: 100%;
  height: auto;
  display: block;
}

/* ── Animations ── */
@keyframes spin { to { transform: rotate(360deg); } }
@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }

/* ── Global Glass Panel ── */
.glass-panel {
  background: rgba(255, 255, 255, 0.45);
  backdrop-filter: saturate(180%) blur(40px);
  -webkit-backdrop-filter: saturate(180%) blur(40px);
  border: 1px solid rgba(255, 255, 255, 0.7);
  box-shadow:
    0 2px 0 rgba(255, 255, 255, 0.85) inset,
    0 12px 48px rgba(0, 0, 0, 0.05);
  border-radius: 20px;
}

/* ── Step 2: Full-height two-column layout ── */
.step2-shell {
  /* fill the entire main-content height, no scroll */
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.step2-loading {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
}

.step2-layout {
  flex: 1;
  display: flex;
  overflow: hidden;
  gap: 0;
}

/* Left column: cover image + thumbnail strip */
.step2-left {
  width: 42%;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  padding: 2rem 1.5rem 2rem 2.5rem;
  gap: 1rem;
  overflow: hidden;
}

.step2-left .cover-preview {
  flex: 1;
  min-height: 0;
  border-radius: 20px;
  overflow: hidden;
  position: relative;
  background: rgba(241, 245, 249, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.7);
  box-shadow: 0 12px 40px rgba(31, 38, 135, 0.1);
  /* override aspect-ratio so it fills available height */
  aspect-ratio: unset;
}

/* thumbnail strip below the big cover */
.cover-strip {
  display: flex;
  gap: 0.5rem;
  flex-shrink: 0;
  overflow-x: auto;
  padding-bottom: 2px;
  scrollbar-width: none;
}
.cover-strip::-webkit-scrollbar { display: none; }

.strip-thumb {
  position: relative;
  flex-shrink: 0;
  width: 56px;
  aspect-ratio: 3/4;
  border-radius: 10px;
  overflow: hidden;
  cursor: pointer;
  border: 2px solid rgba(148, 163, 184, 0.25);
  transition: all 0.2s ease;
  background: rgba(241, 245, 249, 0.6);
}
.strip-thumb:hover { border-color: rgba(0, 0, 0, 0.25); transform: translateY(-2px); }
.strip-thumb--active {
  border-color: rgba(0, 0, 0, 0.35);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.1);
  transform: translateY(-2px);
}
.strip-thumb__img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.strip-thumb__empty { position: absolute; inset: 0; background: #e2e8f0; }
.strip-thumb__check {
  position: absolute;
  top: 3px;
  right: 3px;
  width: 16px;
  height: 16px;
  background: rgba(0, 0, 0, 0.55);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
}
.strip-thumb__check svg { width: 9px; height: 9px; color: #fff; }

/* Right column: header + scrollable body + sticky footer */
.step2-right {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 2rem 2.5rem 2rem 1.5rem;
  border-left: 1px solid rgba(255, 255, 255, 0.5);
  background: rgba(255, 255, 255, 0.2);
}

.step2-right__header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  flex-shrink: 0;
  margin-bottom: 1.25rem;
}

.step2-right__body {
  flex: 1;
  overflow-y: auto;
  scrollbar-width: none;
  min-height: 0;
}
.step2-right__body::-webkit-scrollbar { display: none; }

.step2-right__footer {
  flex-shrink: 0;
  padding-top: 1rem;
  border-top: 1px solid rgba(148, 163, 184, 0.15);
}

/* Candidate title list */
.title-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 0.25rem;
}

.title-item {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  border-radius: 14px;
  cursor: pointer;
  border: 1px solid rgba(226, 232, 240, 0.7);
  background: rgba(255, 255, 255, 0.5);
  backdrop-filter: blur(8px);
  transition: all 0.2s ease;
}
.title-item:hover {
  border-color: rgba(0, 0, 0, 0.15);
  background: rgba(255, 255, 255, 0.75);
  box-shadow: 0 4px 14px rgba(31, 38, 135, 0.07);
  transform: translateX(2px);
}
.title-item--active {
  background: rgba(0, 0, 0, 0.06);
  border-color: rgba(0, 0, 0, 0.12);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
  transform: translateX(2px);
}
.title-item__index {
  font-size: 0.65rem;
  font-weight: 700;
  color: #94a3b8;
  opacity: 0.7;
  flex-shrink: 0;
  margin-top: 2px;
  font-variant-numeric: tabular-nums;
}
.title-item--active .title-item__index { color: #86868b; }
.title-item__content { display: flex; flex-direction: column; gap: 2px; }
.title-item__text {
  font-size: 0.82rem;
  font-weight: 600;
  color: #1d1d1f;
  line-height: 1.4;
}
.title-item--active .title-item__text { color: #1d1d1f; font-weight: 700; }
.title-item__tag {
  font-size: 0.7rem;
  color: #64748b;
  opacity: 0.8;
}
.title-item--active .title-item__tag { color: #6e6e73; }
</style>
