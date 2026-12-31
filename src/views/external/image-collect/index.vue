<template>
  <ContentWrap :plain="true">
    <div class="source-hub-page">
      <!-- 极简顶栏：纯文字底线切换 + 筛选与操作 -->
      <header class="top-bar">
        <div class="top-bar__left">
          <nav class="tab-nav">
            <button
              type="button"
              class="tab-nav__item"
              :class="{ 'is-active': activeTab === 'sources' }"
              @click="switchTab('sources')"
            >
              采集源
            </button>
            <button
              type="button"
              class="tab-nav__item"
              :class="{ 'is-active': activeTab === 'bookmarks' }"
              @click="switchTab('bookmarks')"
            >
              网站收藏
            </button>
            <button
              type="button"
              class="tab-nav__item"
              :class="{ 'is-active': activeTab === 'google-art' }"
              @click="switchTab('google-art')"
            >
              Google Arts
            </button>
          </nav>

          <span v-show="activeTab === 'sources'" class="inline-metrics">
            <span>{{ stats.total }} 源</span>
            <span class="dot-sep">·</span>
            <span>运行 {{ stats.active }}</span>
            <template v-if="stats.cooldown > 0">
              <span class="dot-sep">·</span>
              <span class="is-warn">冷却 {{ stats.cooldown }}</span>
            </template>
            <span class="dot-sep">·</span>
            <span>入库 {{ stats.totalCollected }}</span>
          </span>

          <span v-show="activeTab === 'bookmarks'" class="inline-metrics">
            <span>{{ bookmarks.length }} 个网站</span>
          </span>
        </div>

        <div v-show="activeTab === 'bookmarks'" class="top-bar__right">
          <el-input
            v-model="bookmarkKeyword"
            placeholder="搜索名称或描述"
            clearable
            size="small"
            class="minimal-search"
            @keyup.enter="fetchBookmarks"
            @clear="fetchBookmarks"
          />
          <el-button size="small" :loading="bookmarksLoading" @click="fetchBookmarks">刷新</el-button>
          <el-button type="primary" size="small" @click="openCreateBookmark">新增收藏</el-button>
        </div>

        <div v-show="activeTab === 'sources'" class="top-bar__right">
          <el-input
            v-model="filters.keyword"
            placeholder="搜索名称或标识"
            clearable
            size="small"
            class="minimal-search"
            @keyup.enter="fetchSources"
            @clear="fetchSources"
          />
          <el-select
            v-model="filters.driverMode"
            placeholder="驱动"
            clearable
            size="small"
            class="minimal-select"
            @change="fetchSources"
          >
            <el-option label="规则提取" value="rule" />
            <el-option label="CDP 捞图" value="cdp_smart" />
            <el-option label="API / 脚本" value="api_script" />
          </el-select>
          <el-select
            v-model="filters.status"
            placeholder="状态"
            clearable
            size="small"
            class="minimal-select minimal-select--sm"
            @change="fetchSources"
          >
            <el-option label="运行中" value="active" />
            <el-option label="冷却中" value="cooldown" />
            <el-option label="已停用" value="disabled" />
          </el-select>

          <el-button size="small" :loading="loading" @click="fetchSources">刷新</el-button>
          <el-button
            size="small"
            :loading="batchRunning"
            :disabled="!stats.active"
            @click="handleRunAllActive"
          >
            全部执行
          </el-button>
          <el-button type="primary" size="small" @click="openCreateDialog">新增采集源</el-button>
        </div>
      </header>

      <!-- 采集源列表（v-show 切换，避免卸载重建导致布局抖动） -->
      <div v-show="activeTab === 'sources'" v-loading="loading" class="sources-panel">
        <table class="minimal-table">
          <thead>
            <tr>
              <th>采集源</th>
              <th class="col-driver">驱动</th>
              <th>默认地址模板</th>
              <th class="col-status">状态</th>
              <th class="col-yield">入库</th>
              <th class="col-switch">启用</th>
              <th class="col-ops">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in sources" :key="row.id" class="source-row">
              <td>
                <div class="cell-source">
                  <span class="cell-source__name">{{ row.name }}</span>
                  <span class="cell-source__key">{{ row.siteKey }}</span>
                </div>
                <div v-if="row.description" class="cell-source__desc">{{ row.description }}</div>
              </td>

              <td class="col-driver">
                <span class="driver-text">{{ driverShortLabel(row.driverMode) }}</span>
                <span
                  v-if="(row.driverMode === 'rule' && row.config?.useCdp) || row.driverMode === 'cdp_smart'"
                  class="mono-sub"
                >
                  :{{ row.config?.cdpPort || 9339 }}
                </span>
              </td>

              <td>
                <span
                  class="cell-url"
                  :title="row.config?.apiUrlTemplate || row.config?.urlTemplate || ''"
                >
                  {{ row.config?.apiUrlTemplate || row.config?.urlTemplate || '-' }}
                </span>
              </td>

              <td class="col-status">
                <div class="cell-status">
                  <span class="status-dot" :class="`is-${row.status}`" />
                  <span class="status-text">{{ statusLabel(row.status) }}</span>
                  <span v-if="row.consecutiveFailures > 0" class="status-note is-err">
                    连败{{ row.consecutiveFailures }}
                  </span>
                  <span v-else-if="row.consecutiveZeroCount > 0" class="status-note is-warn">
                    连0·{{ row.consecutiveZeroCount }}
                  </span>
                </div>
                <div v-if="row.status === 'cooldown' && row.cooldownUntil" class="cell-subline is-warn">
                  至 {{ formatTime(row.cooldownUntil) }}
                </div>
                <div v-else-if="row.lastError" class="cell-subline is-err" :title="row.lastError">
                  {{ row.lastError }}
                </div>
              </td>

              <td class="col-yield">
                <div class="cell-yield">
                  <span class="num-strong">{{ row.totalCollected || 0 }}</span>
                  <span class="text-quiet"> / 近 {{ row.lastYieldCount || 0 }}</span>
                </div>
                <div class="cell-subline">
                  {{ row.lastRunAt ? formatTime(row.lastRunAt) : '未运行' }}
                </div>
              </td>

              <td class="col-switch">
                <el-switch
                  size="small"
                  :model-value="row.enabled"
                  :loading="togglingId === row.id"
                  @change="(val: any) => handleToggle(row, Boolean(val))"
                />
              </td>

              <td class="col-ops">
                <div class="row-actions">
                  <el-button link size="small" @click="openTestDialog(row)">试跑</el-button>
                  <el-button
                    link
                    size="small"
                    :loading="runningId === row.id"
                    @click="handleRunSingle(row)"
                  >
                    运行
                  </el-button>
                  <el-button link size="small" @click="openEditDialog(row)">编辑</el-button>
                  <el-dropdown trigger="click" @command="(cmd: string) => handleRowCommand(cmd, row)">
                    <el-button link size="small">更多</el-button>
                    <template #dropdown>
                      <el-dropdown-menu class="collect-ops-menu">
                        <el-dropdown-item command="clearCooldown" :disabled="row.status !== 'cooldown'">
                          解除冷却
                        </el-dropdown-item>
                        <el-dropdown-item command="delete" divided class="is-danger-item">
                          删除
                        </el-dropdown-item>
                      </el-dropdown-menu>
                    </template>
                  </el-dropdown>
                </div>
              </td>
            </tr>

            <tr v-if="!loading && !sources.length">
              <td colspan="7" class="empty-cell">
                <span>暂无采集源</span>
                <el-button link type="primary" size="small" @click="openCreateDialog">
                  立即新增
                </el-button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- 网站收藏（名称 + 网址 + 描述，点开即可浏览） -->
      <div v-show="activeTab === 'bookmarks'" v-loading="bookmarksLoading" class="bookmarks-panel">
        <div v-if="bookmarks.length" class="bookmark-grid">
          <div v-for="item in bookmarks" :key="item.id" class="bookmark-card">
            <div class="bookmark-card__head">
              <a
                :href="item.url"
                target="_blank"
                rel="noopener noreferrer"
                class="bookmark-card__name"
                :title="item.name"
              >
                {{ item.name }}
              </a>
              <div class="bookmark-card__ops">
                <a
                  :href="item.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="bookmark-link-btn"
                >
                  访问
                </a>
                <el-button link size="small" @click="openEditBookmark(item)">编辑</el-button>
                <el-button link size="small" class="is-danger-btn" @click="handleDeleteBookmark(item)">
                  删除
                </el-button>
              </div>
            </div>
            <a
              :href="item.url"
              target="_blank"
              rel="noopener noreferrer"
              class="bookmark-card__url"
              :title="item.url"
            >
              {{ item.url }}
            </a>
            <div class="bookmark-card__desc" :title="item.description || ''">
              {{ item.description || '暂无描述' }}
            </div>
          </div>
        </div>
        <div v-else-if="!bookmarksLoading" class="bookmark-empty">
          <span>暂无收藏网站</span>
          <el-button link type="primary" size="small" @click="openCreateBookmark">
            立即新增
          </el-button>
        </div>
      </div>

      <!-- Google Arts 特殊采集（首次切入后挂载，后续 v-show 瞬切保活） -->
      <div v-if="googleArtMounted" v-show="activeTab === 'google-art'" class="special-body">
        <GoogleArtView />
      </div>

      <!-- 新增 / 编辑采集源全屏弹窗 -->
      <el-dialog
        v-model="editorVisible"
        :title="editingId ? '编辑采集源' : '新增采集源'"
        fullscreen
        destroy-on-close
        class="collect-source-fullscreen-dialog"
      >
        <el-form :model="formState" label-position="top" size="small" class="minimal-form">
          <div class="editor-container">
            <div class="section-label">核心配置</div>
            <div class="core-top-row">
              <el-form-item label="名称" required class="core-top-row__name">
                <el-input v-model="formState.name" placeholder="例如：WallpaperCave" />
              </el-form-item>
              <el-form-item label="驱动模式" required class="core-top-row__driver">
                <el-radio-group v-model="formState.driverMode" size="small">
                  <el-radio-button value="rule">规则提取</el-radio-button>
                  <el-radio-button value="cdp_smart">CDP 智能捞图</el-radio-button>
                  <el-radio-button value="api_script">API / 脚本</el-radio-button>
                </el-radio-group>
              </el-form-item>
              <el-form-item label="启用" class="switch-item">
                <el-switch v-model="formState.enabled" size="small" />
              </el-form-item>
            </div>

            <!-- 规则提取：核心项 -->
            <template v-if="formState.driverMode === 'rule'">
              <div class="core-rule-row">
                <el-form-item label="默认地址模板（支持 {keyword}、{page}）" required class="core-rule-row__url">
                  <el-input
                    v-model="formState.config.urlTemplate"
                    placeholder="填写默认搜索页或列表页地址模板"
                  />
                </el-form-item>
                <el-form-item label="图片选择器（留空自动提取）" class="core-rule-row__sel">
                  <el-input v-model="formState.config.listSelector" placeholder="如：img.wpimg" />
                </el-form-item>
                <el-form-item label="CDP 渲染" class="switch-item">
                  <el-switch v-model="formState.config.useCdp" size="small" />
                </el-form-item>
              </div>
            </template>

            <!-- CDP 智能捞图：核心项 -->
            <template v-else-if="formState.driverMode === 'cdp_smart'">
              <el-form-item label="默认地址模板（支持 {keyword}、{page}）" required>
                <el-input
                  v-model="formState.config.urlTemplate"
                  placeholder="填写默认目标页或搜索页地址模板"
                />
              </el-form-item>
            </template>

            <!-- API / 脚本：核心项 -->
            <template v-else>
              <div class="core-api-row">
                <el-form-item label="默认接口模板（支持 {keyword}、{page}）" required>
                  <el-input
                    v-model="formState.config.apiUrlTemplate"
                    placeholder="填写 JSON 接口地址模板"
                  />
                </el-form-item>
                <el-form-item label="列表路径 (itemsPath)">
                  <el-input v-model="formState.config.itemsPath" placeholder="如：data.items" />
                </el-form-item>
                <el-form-item label="图片地址字段">
                  <el-input v-model="formState.config.imageUrlField" placeholder="如：urls.full" />
                </el-form-item>
              </div>
            </template>

            <!-- 高级配置折叠开关 -->
            <div class="advanced-bar">
              <button
                type="button"
                class="advanced-toggle"
                @click="showAdvanced = !showAdvanced"
              >
                <span>{{ showAdvanced ? '收起高级配置' : '展开高级配置' }}</span>
                <span class="advanced-toggle__hint">
                  {{ showAdvanced ? '' : '标识、选择器进阶、请求头、质量与熔断策略' }}
                </span>
              </button>
            </div>

            <div v-if="showAdvanced" class="advanced-split">
              <div class="advanced-col">
                <div class="section-label">基础信息</div>
                <div class="grid-2">
                  <el-form-item label="站点标识 (siteKey，留空自动生成)">
                    <el-input v-model="formState.siteKey" placeholder="自动按域名或名称生成" />
                  </el-form-item>
                  <el-form-item label="备注">
                    <el-input v-model="formState.description" placeholder="可选" />
                  </el-form-item>
                </div>

                <!-- 规则提取进阶 -->
                <template v-if="formState.driverMode === 'rule'">
                  <div class="section-label">规则提取进阶</div>
                  <div class="grid-3">
                    <el-form-item label="图片地址属性">
                      <el-input v-model="formState.config.imageAttr" placeholder="如：data-src" />
                    </el-form-item>
                    <el-form-item label="起始页码">
                      <el-input-number v-model="formState.config.pageStart" :min="0" :max="1000" style="width: 100%" />
                    </el-form-item>
                    <el-form-item label="CDP 端口">
                      <el-input-number v-model="formState.config.cdpPort" :min="1" :max="65535" style="width: 100%" />
                    </el-form-item>
                  </div>
                  <div class="grid-2">
                    <el-form-item label="详情页链接选择器">
                      <el-input v-model="formState.config.detailLinkSelector" placeholder="需进详情页取原图时填" />
                    </el-form-item>
                    <el-form-item label="详情页原图选择器">
                      <el-input v-model="formState.config.detailImageSelector" placeholder="如：#wallpaper" />
                    </el-form-item>
                  </div>
                  <div class="grid-2">
                    <el-form-item label="大图地址替换正则">
                      <el-input v-model="formState.config.urlReplacePattern" placeholder="如：/thumb/|/small/" />
                    </el-form-item>
                    <el-form-item label="替换为">
                      <el-input v-model="formState.config.urlReplaceTarget" placeholder="如：/full/" />
                    </el-form-item>
                  </div>
                  <div class="grid-2">
                    <el-form-item label="标题选择器">
                      <el-input v-model="formState.config.titleSelector" placeholder="如：h1" />
                    </el-form-item>
                    <el-form-item label="Referer">
                      <el-input v-model="formState.config.referer" placeholder="防盗链站点填写来源地址" />
                    </el-form-item>
                  </div>
                </template>

                <!-- CDP 进阶 -->
                <template v-else-if="formState.driverMode === 'cdp_smart'">
                  <div class="section-label">CDP 捞图进阶</div>
                  <div class="grid-3">
                    <el-form-item label="采集模式">
                      <el-select v-model="formState.config.captureMode" style="width: 100%">
                        <el-option label="DOM + 网络双通道" value="both" />
                        <el-option label="仅 DOM 自然宽高" value="dom" />
                        <el-option label="仅网络响应拦截" value="network" />
                      </el-select>
                    </el-form-item>
                    <el-form-item label="CDP 端口">
                      <el-input-number v-model="formState.config.cdpPort" :min="1" :max="65535" style="width: 100%" />
                    </el-form-item>
                    <el-form-item label="滚动次数">
                      <el-input-number v-model="formState.config.scrollCount" :min="0" :max="50" style="width: 100%" />
                    </el-form-item>
                  </div>
                  <div class="grid-3">
                    <el-form-item label="滚动间隔 (ms)">
                      <el-input-number v-model="formState.config.scrollDelayMs" :min="200" :max="10000" :step="200" style="width: 100%" />
                    </el-form-item>
                    <el-form-item label="最小自然宽度">
                      <el-input-number v-model="formState.config.minNaturalWidth" :min="100" :max="10000" :step="100" style="width: 100%" />
                    </el-form-item>
                    <el-form-item label="最小自然高度">
                      <el-input-number v-model="formState.config.minNaturalHeight" :min="100" :max="10000" :step="100" style="width: 100%" />
                    </el-form-item>
                  </div>
                  <el-form-item label="等待元素选择器">
                    <el-input v-model="formState.config.waitSelector" placeholder="如：.masonry-item img" />
                  </el-form-item>
                  <div class="grid-2">
                    <el-form-item label="仅保留路径正则（每行一条）">
                      <el-input v-model="includePatternsText" type="textarea" :rows="2" placeholder="留空不限" />
                    </el-form-item>
                    <el-form-item label="跳过路径正则（每行一条）">
                      <el-input v-model="skipPatternsText" type="textarea" :rows="2" placeholder="如：avatar|logo|icon" />
                    </el-form-item>
                  </div>
                </template>

                <!-- API 进阶 -->
                <template v-else>
                  <div class="section-label">API / 脚本进阶</div>
                  <div class="grid-4">
                    <el-form-item label="方法">
                      <el-select v-model="formState.config.method" style="width: 100%">
                        <el-option label="GET" value="GET" />
                        <el-option label="POST" value="POST" />
                      </el-select>
                    </el-form-item>
                    <el-form-item label="来源页字段">
                      <el-input v-model="formState.config.originUrlField" placeholder="page_url" />
                    </el-form-item>
                    <el-form-item label="标题字段">
                      <el-input v-model="formState.config.titleField" placeholder="title" />
                    </el-form-item>
                    <el-form-item label="游标字段">
                      <el-input v-model="formState.config.nextCursorField" placeholder="next_cursor" />
                    </el-form-item>
                  </div>
                  <el-form-item v-if="formState.config.method === 'POST'" label="POST 请求体模板 (JSON)">
                    <el-input v-model="formState.config.bodyTemplate" type="textarea" :rows="2" />
                  </el-form-item>
                  <el-form-item label="自定义提取脚本 (JS，可选)">
                    <el-input
                      v-model="formState.config.extractScript"
                      type="textarea"
                      :rows="5"
                      class="code-textarea"
                      placeholder="// 可用变量: response, ctx&#10;// 返回 [{ url, originUrl, title }]"
                    />
                  </el-form-item>
                </template>
              </div>

              <div class="advanced-col advanced-col--side">
                <div class="section-label">请求与过滤</div>
                <div class="grid-2">
                  <el-form-item label="自定义请求头 (JSON)">
                    <el-input v-model="headersJsonText" type="textarea" :rows="3" class="code-textarea" placeholder='{"Accept-Language": "en-US"}' />
                  </el-form-item>
                  <el-form-item label="排除路径正则（每行一条）">
                    <el-input v-model="excludePatternsText" type="textarea" :rows="3" placeholder="如：watermark|placeholder" />
                  </el-form-item>
                </div>

                <div class="section-label">质量去重与熔断策略</div>
                <div class="grid-4">
                  <el-form-item label="最小宽(px)">
                    <el-input-number v-model="formState.qualityConfig.minWidth" :min="0" :max="10000" :step="100" style="width: 100%" />
                  </el-form-item>
                  <el-form-item label="最小高(px)">
                    <el-input-number v-model="formState.qualityConfig.minHeight" :min="0" :max="10000" :step="100" style="width: 100%" />
                  </el-form-item>
                  <el-form-item label="单次上限">
                    <el-input-number v-model="formState.qualityConfig.maxItemsPerRun" :min="1" :max="200" style="width: 100%" />
                  </el-form-item>
                  <el-form-item label="phash 去重">
                    <el-switch v-model="formState.qualityConfig.dedupEnabled" size="small" />
                  </el-form-item>
                </div>
                <el-form-item label="黑名单关键词（逗号或换行分隔）">
                  <el-input v-model="blacklistText" placeholder="如：watermark, shutterstock, sample" />
                </el-form-item>
                <div class="grid-3">
                  <el-form-item label="连败熔断阈值">
                    <el-input-number v-model="formState.circuitBreakerConfig.failureThreshold" :min="1" :max="20" style="width: 100%" />
                  </el-form-item>
                  <el-form-item label="连0产出阈值">
                    <el-input-number v-model="formState.circuitBreakerConfig.zeroOutputThreshold" :min="1" :max="20" style="width: 100%" />
                  </el-form-item>
                  <el-form-item label="冷却阶梯(小时)">
                    <el-input v-model="backoffHoursText" placeholder="2, 6, 24" />
                  </el-form-item>
                </div>
              </div>
            </div>
          </div>
        </el-form>

        <template #footer>
          <div class="editor-footer">
            <el-button @click="openTestFromEditor">试跑预览</el-button>
            <div class="editor-footer__right">
              <el-button @click="editorVisible = false">取消</el-button>
              <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
            </div>
          </div>
        </template>
      </el-dialog>

      <!-- 试跑预览弹窗 -->
      <el-dialog
        v-model="testDialogVisible"
        :title="`试跑预览${testTargetName ? ' · ' + testTargetName : ''}`"
        width="860px"
        top="6vh"
        destroy-on-close
      >
        <div class="test-bar">
          <el-input
            v-model="testForm.keyword"
            size="small"
            placeholder="输入关键词或完整入口网址（如最新页地址）"
            style="flex: 1"
          />
          <el-input-number v-model="testForm.page" size="small" :min="1" :max="999" controls-position="right" style="width: 86px" />
          <el-input-number v-model="testForm.limit" size="small" :min="1" :max="10" controls-position="right" style="width: 86px" />
          <el-radio-group v-model="testForm.dryRun" size="small">
            <el-radio-button :value="true">仅预览</el-radio-button>
            <el-radio-button :value="false">小批入库</el-radio-button>
          </el-radio-group>
          <el-button type="primary" size="small" :loading="testing" @click="executeTestCollect">
            开始
          </el-button>
        </div>

        <div v-if="testResult" class="test-result">
          <div class="test-meta-line">
            <span>{{ testResult.elapsedMs }}ms</span>
            <span class="dot-sep">·</span>
            <span>候选 {{ testResult.candidateCount }}</span>
            <span class="dot-sep">·</span>
            <span v-if="testResult.dryRun">通过 {{ testResult.passedCount ?? 0 }}</span>
            <span v-else>入库 {{ testResult.importedCount ?? 0 }} / 拦截 {{ testResult.rejectedCount ?? 0 }}</span>
            <span class="dot-sep">·</span>
            <span class="test-meta-line__url" :title="testResult.targetUrl">{{ testResult.targetUrl }}</span>
          </div>

          <el-empty v-if="!testResult.previews.length" description="未抓取到图片，请检查规则配置" :image-size="64" />

          <div v-else class="preview-grid">
            <div
              v-for="(item, idx) in testResult.previews"
              :key="item.url + idx"
              class="preview-card"
              :class="{ 'is-rejected': !item.passedQuality || item.ingestStatus === 'rejected' }"
            >
              <div class="preview-card__img-wrap">
                <el-image
                  :src="item.cosUrl || item.url"
                  :preview-src-list="previewImageList"
                  :initial-index="idx"
                  fit="cover"
                  class="preview-card__img"
                />
                <span
                  class="preview-card__badge"
                  :class="
                    item.ingestStatus === 'imported'
                      ? 'is-ok'
                      : item.passedQuality
                        ? 'is-pass'
                        : 'is-fail'
                  "
                >
                  {{
                    item.ingestStatus === 'imported'
                      ? '已入库'
                      : item.passedQuality
                        ? '通过'
                        : '拦截'
                  }}
                </span>
              </div>
              <div class="preview-card__info">
                <div class="preview-card__title" :title="item.title || item.url">
                  {{ item.title || '未命名' }}
                </div>
                <div class="preview-card__sub">
                  <span>{{ item.width && item.height ? `${item.width}×${item.height}` : '未知尺寸' }}</span>
                  <span v-if="item.fileSize">{{ formatFileSize(item.fileSize) }}</span>
                </div>
                <div v-if="item.rejectReason" class="preview-card__err" :title="item.rejectReason">
                  {{ item.rejectReason }}
                </div>
              </div>
            </div>
          </div>
        </div>
      </el-dialog>

      <!-- 新增 / 编辑网站收藏弹窗 -->
      <el-dialog
        v-model="bookmarkDialogVisible"
        :title="editingBookmarkId ? '编辑收藏网站' : '新增收藏网站'"
        width="480px"
        destroy-on-close
      >
        <el-form :model="bookmarkForm" label-position="top" size="small" class="minimal-form">
          <el-form-item label="网站名称" required>
            <el-input v-model="bookmarkForm.name" placeholder="例如：WallpaperCave" maxlength="128" />
          </el-form-item>
          <el-form-item label="网站地址" required>
            <el-input v-model="bookmarkForm.url" placeholder="例如：wallpapercave.com" maxlength="500" />
          </el-form-item>
          <el-form-item label="描述">
            <el-input
              v-model="bookmarkForm.description"
              type="textarea"
              :rows="3"
              placeholder="记录这个网站适合找什么素材"
              maxlength="500"
            />
          </el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="bookmarkDialogVisible = false">取消</el-button>
          <el-button type="primary" :loading="bookmarkSaving" @click="handleSaveBookmark">
            保存
          </el-button>
        </template>
      </el-dialog>
    </div>
  </ContentWrap>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import ContentWrap from '@/components/ContentWrap/src/ContentWrap.vue'
import GoogleArtView from '../google-art/index.vue'
import {
  listCollectSources,
  createCollectSource,
  updateCollectSource,
  deleteCollectSource,
  toggleCollectSource,
  resetCollectSource,
  testCollectSource,
  testPreviewCollectSource,
  runSingleCollectSource,
  runBatchCollectSources,
  listCollectBookmarks,
  createCollectBookmark,
  updateCollectBookmark,
  deleteCollectBookmark,
  type CollectSourceItem,
  type CollectSourceStats,
  type CollectSourceDriverMode,
  type TestCollectResponse,
  type CollectBookmarkItem,
} from '@/api/external/collect-source'

defineOptions({
  name: 'ExternalImageCollect',
})

const route = useRoute()

type PageTab = 'sources' | 'bookmarks' | 'google-art'
const resolveTabFromQuery = (val: unknown): PageTab => {
  if (val === 'google-art') return 'google-art'
  if (val === 'bookmarks') return 'bookmarks'
  return 'sources'
}

const activeTab = ref<PageTab>(resolveTabFromQuery(route.query.tab))
const googleArtMounted = ref(activeTab.value === 'google-art')
const bookmarksLoaded = ref(false)

const switchTab = (tab: PageTab) => {
  if (tab === 'google-art') {
    googleArtMounted.value = true
  }
  if (tab === 'bookmarks' && !bookmarksLoaded.value) {
    fetchBookmarks()
  }
  activeTab.value = tab
}

watch(
  () => route.query.tab,
  (val) => {
    switchTab(resolveTabFromQuery(val))
  },
)

const loading = ref(false)
const saving = ref(false)
const testing = ref(false)
const batchRunning = ref(false)
const runningId = ref('')
const togglingId = ref('')

const sources = ref<CollectSourceItem[]>([])
const stats = ref<CollectSourceStats>({
  total: 0,
  active: 0,
  cooldown: 0,
  disabled: 0,
  totalCollected: 0,
})

const filters = reactive({
  keyword: '',
  driverMode: '',
  status: '',
})

const editorVisible = ref(false)
const editingId = ref<string | null>(null)
const showAdvanced = ref(false)

const createDefaultForm = () => ({
  name: '',
  siteKey: '',
  description: '',
  driverMode: 'rule' as CollectSourceDriverMode,
  enabled: true,
  config: {
    urlTemplate: '',
    referer: '',
    useCdp: false,
    cdpPort: 9339,
    pageStart: 1,
    maxPagesPerRun: 3,
    timeoutMs: 25000,
    delayMs: 800,
    listSelector: '',
    imageAttr: '',
    detailLinkSelector: '',
    detailImageSelector: '',
    urlReplacePattern: '',
    urlReplaceTarget: '',
    titleSelector: '',
    scrollCount: 5,
    scrollDelayMs: 1200,
    waitSelector: '',
    captureMode: 'both' as 'dom' | 'network' | 'both',
    minNaturalWidth: 1000,
    minNaturalHeight: 1000,
    apiUrlTemplate: '',
    method: 'GET' as 'GET' | 'POST',
    bodyTemplate: '',
    itemsPath: '',
    imageUrlField: '',
    originUrlField: '',
    titleField: '',
    nextCursorField: '',
    extractScript: '',
  },
  qualityConfig: {
    minWidth: 1000,
    minHeight: 1000,
    maxItemsPerRun: 20,
    dedupEnabled: true,
    blacklistKeywords: [] as string[],
  },
  circuitBreakerConfig: {
    failureThreshold: 3,
    zeroOutputThreshold: 3,
    backoffHours: [2, 6, 24],
  },
})

const formState = ref(createDefaultForm())
const headersJsonText = ref('')
const excludePatternsText = ref('')
const includePatternsText = ref('')
const skipPatternsText = ref('')
const blacklistText = ref('')
const backoffHoursText = ref('2, 6, 24')

const testDialogVisible = ref(false)
const testTargetId = ref<string | null>(null)
const testTargetName = ref('')
const testUseEditorOverride = ref(false)
const testResult = ref<TestCollectResponse | null>(null)
const testForm = reactive({
  keyword: '',
  page: 1,
  limit: 5,
  dryRun: true,
})

const previewImageList = computed(() =>
  (testResult.value?.previews || []).map((item) => item.cosUrl || item.url).filter(Boolean),
)

const driverShortLabel = (mode: CollectSourceDriverMode) => {
  if (mode === 'rule') return '规则'
  if (mode === 'cdp_smart') return 'CDP'
  return 'API'
}

const statusLabel = (status: string) => {
  if (status === 'active') return '运行中'
  if (status === 'cooldown') return '冷却中'
  return '已停用'
}

const formatTime = (val?: string | null) => {
  if (!val) return '-'
  const d = new Date(val)
  if (Number.isNaN(d.getTime())) return val
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const formatFileSize = (bytes: number) => {
  if (!bytes) return ''
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)}M`
  return `${Math.round(bytes / 1024)}K`
}

const splitLines = (text: string) =>
  text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)

const splitKeywords = (text: string) =>
  text
    .split(/[\r\n,，;；]+/)
    .map((s) => s.trim())
    .filter(Boolean)

const fetchSources = async () => {
  loading.value = true
  try {
    const res = await listCollectSources({
      keyword: filters.keyword.trim() || undefined,
      driverMode: filters.driverMode || undefined,
      status: filters.status || undefined,
    })
    sources.value = Array.isArray(res?.list) ? res.list : []
    if (res?.stats) stats.value = res.stats
  } catch (err: any) {
    ElMessage.error(err?.message || '加载采集源列表失败')
  } finally {
    loading.value = false
  }
}

const openCreateDialog = () => {
  editingId.value = null
  showAdvanced.value = false
  formState.value = createDefaultForm()
  headersJsonText.value = ''
  excludePatternsText.value = ''
  includePatternsText.value = ''
  skipPatternsText.value = ''
  blacklistText.value = ''
  backoffHoursText.value = '2, 6, 24'
  editorVisible.value = true
}

const openEditDialog = (row: CollectSourceItem) => {
  editingId.value = row.id
  showAdvanced.value = false
  const base = createDefaultForm()
  formState.value = {
    name: row.name,
    siteKey: row.siteKey,
    description: row.description || '',
    driverMode: row.driverMode || 'rule',
    enabled: row.enabled,
    config: { ...base.config, ...(row.config || {}) },
    qualityConfig: { ...base.qualityConfig, ...(row.qualityConfig || {}) },
    circuitBreakerConfig: { ...base.circuitBreakerConfig, ...(row.circuitBreakerConfig || {}) },
  }
  headersJsonText.value = row.config?.headers ? JSON.stringify(row.config.headers, null, 2) : ''
  excludePatternsText.value = (row.config?.excludePatterns || []).join('\n')
  includePatternsText.value = (row.config?.includeUrlPatterns || []).join('\n')
  skipPatternsText.value = (row.config?.skipUrlPatterns || []).join('\n')
  blacklistText.value = (row.qualityConfig?.blacklistKeywords || []).join(', ')
  backoffHoursText.value = (row.circuitBreakerConfig?.backoffHours || [2, 6, 24]).join(', ')
  editorVisible.value = true
}

const buildPayloadFromForm = () => {
  let parsedHeaders: Record<string, string> | undefined
  if (headersJsonText.value.trim()) {
    try {
      const obj = JSON.parse(headersJsonText.value.trim())
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        parsedHeaders = obj
      } else {
        throw new Error('请求头必须是 JSON 对象')
      }
    } catch (err: any) {
      throw new Error(`请求头 JSON 格式有误：${err?.message || ''}`)
    }
  }

  const backoffHours = backoffHoursText.value
    .split(/[,，\s]+/)
    .map((v) => Number(v.trim()))
    .filter((n) => Number.isFinite(n) && n > 0)

  const rawUrl =
    (formState.value.driverMode === 'api_script'
      ? formState.value.config.apiUrlTemplate
      : formState.value.config.urlTemplate) || ''
  let autoSiteKey = formState.value.siteKey.trim()
  if (!autoSiteKey && rawUrl) {
    try {
      const parsed = new URL(rawUrl.replace(/\{[^}]+\}/g, 'sample'))
      autoSiteKey = parsed.hostname.replace(/^www\./, '').replace(/[^a-z0-9_-]+/gi, '-').toLowerCase()
    } catch {
      // ignore invalid url template
    }
  }
  if (!autoSiteKey) {
    autoSiteKey = formState.value.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
  }

  return {
    name: formState.value.name.trim(),
    siteKey: autoSiteKey || `source-${Date.now()}`,
    description: formState.value.description.trim() || null,
    driverMode: formState.value.driverMode,
    enabled: formState.value.enabled,
    config: {
      ...formState.value.config,
      headers: parsedHeaders,
      excludePatterns: splitLines(excludePatternsText.value),
      includeUrlPatterns: splitLines(includePatternsText.value),
      skipUrlPatterns: splitLines(skipPatternsText.value),
    },
    queue: [],
    qualityConfig: {
      ...formState.value.qualityConfig,
      blacklistKeywords: splitKeywords(blacklistText.value),
    },
    circuitBreakerConfig: {
      ...formState.value.circuitBreakerConfig,
      backoffHours: backoffHours.length ? backoffHours : [2, 6, 24],
    },
  }
}

const handleSave = async () => {
  let payload: ReturnType<typeof buildPayloadFromForm>
  try {
    payload = buildPayloadFromForm()
  } catch (err: any) {
    ElMessage.warning(err?.message || '表单校验失败')
    return
  }
  if (!payload.name) {
    ElMessage.warning('请填写采集源名称')
    return
  }
  const requiredUrl =
    payload.driverMode === 'api_script' ? payload.config.apiUrlTemplate : payload.config.urlTemplate
  if (!String(requiredUrl || '').trim()) {
    ElMessage.warning('请填写默认地址模板')
    return
  }

  saving.value = true
  try {
    if (editingId.value) {
      await updateCollectSource(editingId.value, payload)
      ElMessage.success('已更新')
    } else {
      await createCollectSource(payload)
      ElMessage.success('已创建')
    }
    editorVisible.value = false
    fetchSources()
  } catch (err: any) {
    ElMessage.error(err?.message || '保存失败')
  } finally {
    saving.value = false
  }
}

const handleToggle = async (row: CollectSourceItem, enabled: boolean) => {
  togglingId.value = row.id
  try {
    await toggleCollectSource(row.id, enabled)
    fetchSources()
  } catch (err: any) {
    ElMessage.error(err?.message || '切换失败')
  } finally {
    togglingId.value = ''
  }
}

const handleRowCommand = async (cmd: string, row: CollectSourceItem) => {
  if (cmd === 'clearCooldown') {
    await resetCollectSource(row.id, { clearCooldown: true })
    ElMessage.success('已解除冷却')
    fetchSources()
    return
  }
  if (cmd === 'delete') {
    await ElMessageBox.confirm(`删除采集源「${row.name}」？`, '确认删除', {
      type: 'warning',
    })
    await deleteCollectSource(row.id)
    ElMessage.success('已删除')
    fetchSources()
  }
}

const openTestDialog = (row: CollectSourceItem) => {
  testTargetId.value = row.id
  testTargetName.value = row.name
  testUseEditorOverride.value = false
  testResult.value = null
  testForm.keyword = ''
  testForm.page = row.config?.pageStart || 1
  testForm.limit = 5
  testForm.dryRun = true
  testDialogVisible.value = true
}

const openTestFromEditor = () => {
  testTargetId.value = null
  testTargetName.value = formState.value.name || '草稿'
  testUseEditorOverride.value = true
  testResult.value = null
  testForm.keyword = ''
  testForm.page = formState.value.config.pageStart || 1
  testForm.limit = 5
  testForm.dryRun = true
  testDialogVisible.value = true
}

const executeTestCollect = async () => {
  testing.value = true
  try {
    if (testUseEditorOverride.value) {
      const payload = buildPayloadFromForm()
      testResult.value = await testPreviewCollectSource({
        keyword: testForm.keyword.trim() || undefined,
        page: testForm.page,
        limit: testForm.limit,
        dryRun: testForm.dryRun,
        override: {
          name: payload.name || '草稿',
          siteKey: payload.siteKey || 'preview',
          driverMode: payload.driverMode,
          config: payload.config,
          qualityConfig: payload.qualityConfig,
        },
      })
    } else if (testTargetId.value) {
      testResult.value = await testCollectSource(testTargetId.value, {
        keyword: testForm.keyword.trim() || undefined,
        page: testForm.page,
        limit: testForm.limit,
        dryRun: testForm.dryRun,
      })
    }
    if (!testForm.dryRun) fetchSources()
  } catch (err: any) {
    ElMessage.error(err?.message || '试跑失败')
  } finally {
    testing.value = false
  }
}

const handleRunSingle = async (row: CollectSourceItem) => {
  runningId.value = row.id
  try {
    const res = await runSingleCollectSource(row.id, { force: row.status === 'cooldown' })
    ElMessage.success(res.summary || `完成，入库 ${res.totalCollected} 张`)
    fetchSources()
  } catch (err: any) {
    ElMessage.error(err?.message || '执行失败')
  } finally {
    runningId.value = ''
  }
}

const handleRunAllActive = async () => {
  batchRunning.value = true
  try {
    const res = await runBatchCollectSources({})
    ElMessage.success(res.summary || `完成，共入库 ${res.totalCollected} 张`)
    fetchSources()
  } catch (err: any) {
    ElMessage.error(err?.message || '执行失败')
  } finally {
    batchRunning.value = false
  }
}

// ── 网站收藏（极简书签） ──
const bookmarks = ref<CollectBookmarkItem[]>([])
const bookmarksLoading = ref(false)
const bookmarkKeyword = ref('')
const bookmarkDialogVisible = ref(false)
const bookmarkSaving = ref(false)
const editingBookmarkId = ref<string | null>(null)
const bookmarkForm = reactive({
  name: '',
  url: '',
  description: '',
})

const fetchBookmarks = async () => {
  bookmarksLoading.value = true
  try {
    const res = await listCollectBookmarks({
      keyword: bookmarkKeyword.value.trim() || undefined,
    })
    bookmarks.value = Array.isArray(res?.list) ? res.list : []
    bookmarksLoaded.value = true
  } catch (err: any) {
    ElMessage.error(err?.message || '加载网站收藏失败')
  } finally {
    bookmarksLoading.value = false
  }
}

const openCreateBookmark = () => {
  editingBookmarkId.value = null
  bookmarkForm.name = ''
  bookmarkForm.url = ''
  bookmarkForm.description = ''
  bookmarkDialogVisible.value = true
}

const openEditBookmark = (item: CollectBookmarkItem) => {
  editingBookmarkId.value = item.id
  bookmarkForm.name = item.name
  bookmarkForm.url = item.url
  bookmarkForm.description = item.description || ''
  bookmarkDialogVisible.value = true
}

const handleSaveBookmark = async () => {
  const name = bookmarkForm.name.trim()
  const url = bookmarkForm.url.trim()
  if (!name) {
    ElMessage.warning('请填写网站名称')
    return
  }
  if (!url) {
    ElMessage.warning('请填写网站地址')
    return
  }
  bookmarkSaving.value = true
  try {
    if (editingBookmarkId.value) {
      await updateCollectBookmark(editingBookmarkId.value, {
        name,
        url,
        description: bookmarkForm.description.trim(),
      })
      ElMessage.success('已更新')
    } else {
      await createCollectBookmark({
        name,
        url,
        description: bookmarkForm.description.trim(),
      })
      ElMessage.success('已收藏')
    }
    bookmarkDialogVisible.value = false
    fetchBookmarks()
  } catch (err: any) {
    ElMessage.error(err?.message || '保存失败')
  } finally {
    bookmarkSaving.value = false
  }
}

const handleDeleteBookmark = async (item: CollectBookmarkItem) => {
  await ElMessageBox.confirm(`删除收藏「${item.name}」？`, '确认删除', {
    type: 'warning',
  })
  try {
    await deleteCollectBookmark(item.id)
    ElMessage.success('已删除')
    fetchBookmarks()
  } catch (err: any) {
    ElMessage.error(err?.message || '删除失败')
  }
}

onMounted(() => {
  fetchSources()
  if (activeTab.value === 'bookmarks') {
    fetchBookmarks()
  }
})
</script>

<style scoped lang="scss">
.source-hub-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: 100%;
  background: transparent;
}

.top-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 36px;
  border-bottom: 1px solid var(--ui-border-default, var(--app-content-border-color));
  flex-wrap: wrap;
}

.top-bar__left {
  display: flex;
  align-items: center;
  gap: 16px;
}

.tab-nav {
  display: inline-flex;
  align-items: center;
  gap: 18px;
}

.tab-nav__item {
  position: relative;
  padding: 6px 2px 10px;
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
  background: transparent;
  border: none;
  cursor: pointer;
  transition: color 0.14s ease;

  &:hover {
    color: var(--el-text-color-primary);
  }

  &.is-active {
    color: var(--el-text-color-primary);
    font-weight: 600;

    &::after {
      content: '';
      position: absolute;
      right: 0;
      bottom: -1px;
      left: 0;
      height: 2px;
      background: var(--el-text-color-primary);
    }
  }
}

.inline-metrics {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding-bottom: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;

  .is-warn {
    color: var(--el-color-warning);
  }
}

.dot-sep {
  opacity: 0.4;
}

.top-bar__right {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 6px;
}

.minimal-search {
  width: 176px;
}

.minimal-select {
  width: 100px;

  &--sm {
    width: 86px;
  }
}

.special-body {
  width: 100%;

  :deep(.el-card) {
    margin-bottom: 0 !important;
  }
}

.sources-panel {
  width: 100%;
  overflow-x: auto;
  background: var(--ui-surface-panel, var(--app-content-surface-color));
  border: 1px solid var(--ui-border-default, var(--app-content-border-color));
  border-radius: var(--ui-radius-md, 12px);
}

.minimal-table {
  width: 100%;
  min-width: 780px;
  border-collapse: collapse;
  table-layout: auto;
  user-select: text;

  thead th {
    padding: 10px 14px;
    font-size: 11.5px;
    font-weight: 600;
    color: var(--el-text-color-secondary);
    text-align: left;
    white-space: nowrap;
    background: var(--ui-surface-muted, var(--app-content-surface-muted-color));
    border-bottom: 1px solid var(--ui-border-default, var(--app-content-border-color));
  }

  tbody td {
    padding: 12px 14px;
    font-size: 12.5px;
    color: var(--el-text-color-primary);
    vertical-align: middle;
    border-bottom: 1px solid var(--ui-border-subtle, var(--app-content-border-color));
  }

  tbody tr:last-child td {
    border-bottom: none;
  }
}

.source-row {
  transition: background-color var(--ui-motion-fast, 0.14s ease);

  &:hover {
    background: var(--ui-surface-hover, var(--app-content-surface-muted-color));
  }
}

.col-driver {
  width: 116px;
  white-space: nowrap;
}

.col-status {
  width: 156px;
}

.col-yield {
  width: 144px;
  white-space: nowrap;
}

.col-switch {
  width: 72px;
}

.col-ops {
  width: 196px;
  text-align: right !important;
}

.cell-source {
  display: flex;
  align-items: baseline;
  gap: 8px;

  &__name {
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__key {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11.5px;
    color: var(--el-text-color-placeholder);
  }

  &__desc {
    margin-top: 2px;
    font-size: 11.5px;
    color: var(--el-text-color-secondary);
  }
}

.driver-text {
  font-size: 12px;
  color: var(--el-text-color-regular);
}

.mono-sub {
  margin-left: 4px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
  color: var(--el-text-color-placeholder);
}

.cell-url {
  display: inline-block;
  max-width: 280px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
  color: var(--el-text-color-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cell-status {
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;

  &.is-active {
    background: var(--el-color-success);
  }

  &.is-cooldown {
    background: var(--el-color-warning);
  }

  &.is-disabled {
    background: var(--el-text-color-placeholder);
  }
}

.status-text {
  font-size: 12.5px;
  color: var(--el-text-color-regular);
}

.status-note {
  font-size: 11.5px;

  &.is-err {
    color: var(--el-color-danger);
  }

  &.is-warn {
    color: var(--el-color-warning);
  }
}

.cell-subline {
  margin-top: 2px;
  font-size: 11.5px;
  color: var(--el-text-color-placeholder);
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;

  &.is-warn {
    color: var(--el-color-warning);
  }

  &.is-err {
    color: var(--el-color-danger);
  }
}

.cell-yield {
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
}

.num-strong {
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.text-quiet {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}

.row-actions {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  white-space: nowrap;

  :deep(.el-button) {
    margin: 0;
    padding: 0;
    font-size: 12.5px;
    font-weight: 500;
  }
}

.empty-cell {
  padding: 40px 14px !important;
  text-align: center;
  color: var(--el-text-color-placeholder);
  font-size: 12.5px;

  :deep(.el-button) {
    margin-left: 8px;
    font-size: 12.5px;
  }
}

.minimal-form {
  width: 100%;
}

.editor-container {
  width: 100%;
}

.core-top-row {
  display: flex;
  align-items: flex-end;
  gap: 16px;
  flex-wrap: wrap;

  &__name {
    flex: 1;
    min-width: 240px;
  }

  &__driver {
    flex-shrink: 0;
  }
}

.core-rule-row {
  display: flex;
  align-items: flex-end;
  gap: 16px;
  flex-wrap: wrap;

  &__url {
    flex: 1.6;
    min-width: 300px;
  }

  &__sel {
    flex: 1;
    min-width: 220px;
  }
}

.core-api-row {
  display: grid;
  grid-template-columns: minmax(280px, 1.8fr) minmax(180px, 1fr) minmax(180px, 1fr);
  gap: 16px;
}

.switch-item {
  flex-shrink: 0;
}

.advanced-bar {
  margin-top: 8px;
  padding-top: 12px;
  border-top: 1px solid var(--ui-border-default, var(--app-content-border-color));
}

.advanced-toggle {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 0;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--el-text-color-regular);
  background: transparent;
  border: none;
  cursor: pointer;

  &:hover {
    color: var(--el-text-color-primary);
  }

  &__hint {
    font-size: 11.5px;
    font-weight: 400;
    color: var(--el-text-color-placeholder);
  }
}

.advanced-split {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
  gap: 28px;
  margin-top: 16px;
}

.advanced-col {
  min-width: 0;

  &--side {
    padding-left: 28px;
    border-left: 1px solid var(--ui-border-default, var(--app-content-border-color));
  }
}

@media (max-width: 1024px) {
  .core-api-row {
    grid-template-columns: 1fr;
  }

  .advanced-split {
    grid-template-columns: 1fr;
  }

  .advanced-col--side {
    padding-left: 0;
    border-left: none;
  }
}

.section-label {
  margin: 18px 0 10px;
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-secondary);

  &:first-child {
    margin-top: 0;
  }
}

.grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.grid-4 {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.code-textarea :deep(textarea) {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
}

.editor-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;

  &__right {
    display: flex;
    gap: 8px;
  }
}

.test-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.test-result {
  margin-top: 14px;
}

.test-meta-line {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);

  &__url {
    max-width: 360px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.preview-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  max-height: 55vh;
  overflow-y: auto;
}

.preview-card {
  border: 1px solid var(--ui-border-default, var(--app-content-border-color));
  border-radius: var(--ui-radius-sm, 9px);
  overflow: hidden;

  &.is-rejected {
    border-color: var(--el-color-danger-light-5);
  }

  &__img-wrap {
    position: relative;
    height: 148px;
  }

  &__img {
    width: 100%;
    height: 100%;
  }

  &__badge {
    position: absolute;
    top: 6px;
    right: 6px;
    padding: 1px 6px;
    font-size: 10px;
    color: #fff;
    border-radius: 4px;

    &.is-ok {
      background: rgb(34 197 94 / 88%);
    }

    &.is-pass {
      background: rgb(59 130 246 / 88%);
    }

    &.is-fail {
      background: rgb(239 68 68 / 88%);
    }
  }

  &__info {
    padding: 8px 10px;
  }

  &__title {
    font-size: 12px;
    font-weight: 500;
    color: var(--el-text-color-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__sub {
    display: flex;
    gap: 8px;
    margin-top: 2px;
    font-size: 11px;
    color: var(--el-text-color-placeholder);
  }

  &__err {
    margin-top: 3px;
    font-size: 11px;
    color: var(--el-color-danger);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.bookmarks-panel {
  width: 100%;
}

.bookmark-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 1100px) {
  .bookmark-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 680px) {
  .bookmark-grid {
    grid-template-columns: 1fr;
  }
}

.bookmark-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 16px;
  background: var(--ui-surface-panel, var(--app-content-surface-color));
  border: 1px solid var(--ui-border-default, var(--app-content-border-color));
  border-radius: var(--ui-radius-md, 12px);
  transition: border-color 0.14s ease;

  &:hover {
    border-color: var(--el-text-color-placeholder);
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  &__name {
    font-size: 13.5px;
    font-weight: 600;
    color: var(--el-text-color-primary);
    text-decoration: none;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;

    &:hover {
      color: var(--el-color-primary);
    }
  }

  &__ops {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    flex-shrink: 0;

    :deep(.el-button) {
      margin: 0;
      padding: 0;
      font-size: 12px;
      font-weight: 500;
    }
  }

  &__url {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11.5px;
    color: var(--el-text-color-placeholder);
    text-decoration: none;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;

    &:hover {
      color: var(--el-color-primary);
    }
  }

  &__desc {
    font-size: 12.5px;
    line-height: 1.5;
    color: var(--el-text-color-secondary);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    min-height: 36px;
  }
}

.bookmark-link-btn {
  font-size: 12px;
  font-weight: 500;
  color: var(--el-color-primary);
  text-decoration: none;

  &:hover {
    opacity: 0.8;
  }
}

.is-danger-btn {
  color: var(--el-color-danger) !important;
}

.bookmark-empty {
  padding: 48px 16px;
  text-align: center;
  font-size: 12.5px;
  color: var(--el-text-color-placeholder);
  background: var(--ui-surface-panel, var(--app-content-surface-color));
  border: 1px solid var(--ui-border-default, var(--app-content-border-color));
  border-radius: var(--ui-radius-md, 12px);

  :deep(.el-button) {
    margin-left: 8px;
    font-size: 12.5px;
  }
}
</style>

<style lang="scss">
.collect-ops-menu .el-dropdown-menu__item {
  height: 32px;
  padding: 0 12px;
  font-size: 12.5px;
  line-height: 32px;
}

.collect-ops-menu .is-danger-item {
  color: var(--el-color-danger);
}

.collect-source-fullscreen-dialog {
  display: flex;
  flex-direction: column;

  .el-dialog__header {
    padding: 16px 24px;
    margin-right: 0;
    border-bottom: 1px solid var(--ui-border-default, var(--app-content-border-color));
  }

  .el-dialog__body {
    flex: 1;
    min-height: 0;
    padding: 20px 24px;
    overflow-y: auto;
  }

  .el-dialog__footer {
    padding: 12px 24px;
    border-top: 1px solid var(--ui-border-default, var(--app-content-border-color));
  }
}
</style>
