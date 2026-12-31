import { defineStore } from 'pinia'
import { store } from '../index'
import { humpToUnderline, setCssVar } from '@/utils'
import { ElMessage } from 'element-plus'
import { CACHE_KEY, useCache } from '@/hooks/web/useCache'
import { ElementPlusSize } from '@/types/elementPlus'
import { LayoutType } from '@/types/layout'
import { ThemeTypes } from '@/types/theme'
import { getElementPlusPrimaryVars } from '@/utils/color'
import { DEFAULT_LOADING_STYLE, isValidLoadingStyle } from '@/config/loadingTemplates'

const { wsCache } = useCache()

const DARK_THEME: ThemeTypes = {
  elColorPrimary: '#6900ff',
  leftMenuBorderColor: 'rgba(255, 255, 255, 0.13)',
  leftMenuBgColor: '#000000',
  leftMenuBgLightColor: '#0a0a0a',
  leftMenuBgActiveColor: '#141414',
  leftMenuCollapseBgActiveColor: '#141414',
  leftMenuTextColor: 'rgba(255, 255, 255, 0.78)',
  logoTitleTextColor: '#ffffff',
  logoBorderColor: 'inherit',
  topHeaderBgColor: '#000000',
  topHeaderTextColor: '#e5e5e5',
  topHeaderHoverColor: '#141414',
  topToolBorderColor: 'rgba(255, 255, 255, 0.13)'
}

const LIGHT_THEME: ThemeTypes = {
  elColorPrimary: '#6900ff',
  leftMenuBorderColor: '#d9e1ec',
  leftMenuBgColor: '#f7f9fc',
  leftMenuBgLightColor: '#ffffff',
  leftMenuBgActiveColor: '#edf4ff',
  leftMenuCollapseBgActiveColor: '#edf4ff',
  leftMenuTextColor: '#566277',
  logoTitleTextColor: '#162033',
  logoBorderColor: 'inherit',
  topHeaderBgColor: 'rgba(255, 255, 255, 0.9)',
  topHeaderTextColor: '#243041',
  topHeaderHoverColor: '#eef3f9',
  topToolBorderColor: '#d9e1ec'
}

interface AppState {
  breadcrumb: boolean
  breadcrumbIcon: boolean
  collapse: boolean
  uniqueOpened: boolean
  hamburger: boolean
  screenfull: boolean
  search: boolean
  size: boolean
  locale: boolean
  message: boolean
  tagsView: boolean
  tagsViewImmerse: boolean
  tagsViewIcon: boolean
  logo: boolean
  fixedHeader: boolean
  greyMode: boolean
  pageLoading: boolean
  layout: LayoutType
  title: string
  userInfo: string
  isDark: boolean
  currentSize: ElementPlusSize
  sizeMap: ElementPlusSize[]
  mobile: boolean
  footer: boolean
  theme: ThemeTypes
  fixedMenu: boolean
  loadingStyle: string
}

export const useAppStore = defineStore('app', {
  state: (): AppState => {
    return {
      userInfo: 'userInfo', // 登录信息存储字段-建议每个项目换一个字段，避免与其他项目冲突
      sizeMap: ['small', 'default', 'large'],
      mobile: false, // 是否是移动端
      title: import.meta.env.VITE_APP_TITLE, // 标题
      pageLoading: false, // 路由跳转loading

      breadcrumb: true, // 面包屑
      breadcrumbIcon: true, // 面包屑图标
      collapse: false, // 折叠菜单
      uniqueOpened: true, // 是否只保持一个子菜单的展开
      hamburger: false, // 折叠图标
      screenfull: true, // 全屏图标
      search: true, // 搜索图标
      size: true, // 尺寸图标
      locale: true, // 多语言图标
      message: true, // 消息图标
      tagsView: true, // 标签页
      tagsViewImmerse: false, // 标签页沉浸
      tagsViewIcon: true, // 是否显示标签图标
      logo: true, // logo
      fixedHeader: true, // 固定toolheader
      footer: false, // 显示页脚
      greyMode: false, // 是否开始灰色模式，用于特殊悼念日
      fixedMenu: wsCache.get('fixedMenu') || false, // 是否固定菜单

      layout: wsCache.get(CACHE_KEY.LAYOUT) || 'classic', // layout布局
      isDark: wsCache.get(CACHE_KEY.IS_DARK) || false, // 是否是暗黑模式
      currentSize: wsCache.get('currentSize') || 'small', // 组件尺寸
      theme: wsCache.get(CACHE_KEY.THEME) || DARK_THEME,
      loadingStyle: (() => {
        const v = wsCache.get(CACHE_KEY.LOADING_STYLE)
        return isValidLoadingStyle(v) ? v : DEFAULT_LOADING_STYLE
      })(),
    }
  },
  getters: {
    getBreadcrumb(): boolean {
      return this.breadcrumb
    },
    getBreadcrumbIcon(): boolean {
      return this.breadcrumbIcon
    },
    getCollapse(): boolean {
      return this.collapse
    },
    getUniqueOpened(): boolean {
      return this.uniqueOpened
    },
    getHamburger(): boolean {
      return this.hamburger
    },
    getScreenfull(): boolean {
      return this.screenfull
    },
    getSize(): boolean {
      return this.size
    },
    getLocale(): boolean {
      return this.locale
    },
    getMessage(): boolean {
      return this.message
    },
    getTagsView(): boolean {
      return this.tagsView
    },
    getTagsViewImmerse(): boolean {
      return this.tagsViewImmerse
    },
    getTagsViewIcon(): boolean {
      return this.tagsViewIcon
    },
    getLogo(): boolean {
      return this.logo
    },
    getFixedHeader(): boolean {
      return this.fixedHeader
    },
    getGreyMode(): boolean {
      return this.greyMode
    },
    getFixedMenu(): boolean {
      return this.fixedMenu
    },
    getPageLoading(): boolean {
      return this.pageLoading
    },
    getLayout(): LayoutType {
      return this.layout
    },
    getTitle(): string {
      return this.title
    },
    getUserInfo(): string {
      return this.userInfo
    },
    getIsDark(): boolean {
      return this.isDark
    },
    getCurrentSize(): ElementPlusSize {
      return this.currentSize
    },
    getSizeMap(): ElementPlusSize[] {
      return this.sizeMap
    },
    getMobile(): boolean {
      return this.mobile
    },
    getTheme(): ThemeTypes {
      return this.theme
    },
    getLoadingStyle(): string {
      return this.loadingStyle
    },
    getFooter(): boolean {
      return this.footer
    }
  },
  actions: {
    setBreadcrumb(breadcrumb: boolean) {
      this.breadcrumb = breadcrumb
    },
    setBreadcrumbIcon(breadcrumbIcon: boolean) {
      this.breadcrumbIcon = breadcrumbIcon
    },
    setCollapse(collapse: boolean) {
      this.collapse = collapse
    },
    setUniqueOpened(uniqueOpened: boolean) {
      this.uniqueOpened = uniqueOpened
    },
    setHamburger(hamburger: boolean) {
      this.hamburger = hamburger
    },
    setScreenfull(screenfull: boolean) {
      this.screenfull = screenfull
    },
    setSize(size: boolean) {
      this.size = size
    },
    setLocale(locale: boolean) {
      this.locale = locale
    },
    setMessage(message: boolean) {
      this.message = message
    },
    setTagsView(tagsView: boolean) {
      this.tagsView = tagsView
    },
    setTagsViewImmerse(tagsViewImmerse: boolean) {
      this.tagsViewImmerse = tagsViewImmerse
    },
    setTagsViewIcon(tagsViewIcon: boolean) {
      this.tagsViewIcon = tagsViewIcon
    },
    setLogo(logo: boolean) {
      this.logo = logo
    },
    setFixedHeader(fixedHeader: boolean) {
      this.fixedHeader = fixedHeader
    },
    setGreyMode(greyMode: boolean) {
      this.greyMode = greyMode
    },
    setFixedMenu(fixedMenu: boolean) {
      wsCache.set('fixedMenu', fixedMenu)
      this.fixedMenu = fixedMenu
    },
    setPageLoading(pageLoading: boolean) {
      this.pageLoading = pageLoading
    },
    setLayout(layout: LayoutType) {
      if (this.mobile && layout !== 'classic') {
        ElMessage.warning('移动端模式下不支持切换其他布局')
        return
      }
      this.layout = layout
      wsCache.set(CACHE_KEY.LAYOUT, this.layout)
    },
    setTitle(title: string) {
      this.title = title
    },
    setIsDark(isDark: boolean) {
      const htmlElement = document.documentElement
      this.isDark = isDark
      if (this.isDark) {
        document.documentElement.classList.add('dark')
        document.documentElement.classList.remove('light')
        htmlElement.dataset.vxeUiTheme = 'dark'
      } else {
        document.documentElement.classList.add('light')
        document.documentElement.classList.remove('dark')
        htmlElement.dataset.vxeUiTheme = 'light'
      }
      this.setCssVarTheme()
      wsCache.set(CACHE_KEY.IS_DARK, this.isDark)
    },
    setCurrentSize(currentSize: ElementPlusSize) {
      this.currentSize = currentSize
      wsCache.set('currentSize', this.currentSize)
    },
    setMobile(mobile: boolean) {
      this.mobile = mobile
    },
    setTheme(theme: ThemeTypes) {
      this.theme = Object.assign(this.theme, theme)
      wsCache.set(CACHE_KEY.THEME, this.theme)
    },
    setCssVarTheme() {
      const primaryOverride = this.theme?.elColorPrimary
        ? { elColorPrimary: this.theme.elColorPrimary }
        : {}
      const currentTheme = this.isDark
        ? { ...DARK_THEME, ...primaryOverride }
        : { ...LIGHT_THEME, ...primaryOverride }

      for (const key in currentTheme) {
        setCssVar(`--${humpToUnderline(key)}`, currentTheme[key])
      }

      // 根据主色生成 Element Plus 的 light-3/5/7/8/9 与 dark-2 全套变量，
      // 否则仅覆盖 --el-color-primary 时按钮等组件的浅色变体仍是默认蓝。
      const primary = String((currentTheme as ThemeTypes).elColorPrimary || '').trim()
      if (primary) {
        const primaryVars = getElementPlusPrimaryVars(primary, this.isDark)
        for (const key in primaryVars) {
          setCssVar(key, primaryVars[key])
        }
      }
    },
    setFooter(footer: boolean) {
      this.footer = footer
    },
    setLoadingStyle(key: string) {
      if (!isValidLoadingStyle(key)) return
      this.loadingStyle = key
      document.documentElement.dataset.loader = key
      wsCache.set(CACHE_KEY.LOADING_STYLE, key)
    },
    applyLoadingStyle() {
      document.documentElement.dataset.loader = this.loadingStyle
    }
  },
  persist: false
})

export const useAppStoreWithOut = () => {
  return useAppStore(store)
}
