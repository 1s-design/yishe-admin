import { resolve } from 'path'
import Vue from '@vitejs/plugin-vue'
import VueJsx from '@vitejs/plugin-vue-jsx'
import progress from 'vite-plugin-progress'
import PurgeIcons from 'vite-plugin-purge-icons'
import { ViteEjsPlugin } from 'vite-plugin-ejs'
// @ts-ignore
import ElementPlus from 'unplugin-element-plus/vite'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'
import viteCompression from 'vite-plugin-compression'
import { createSvgIconsPlugin } from 'vite-plugin-svg-icons'
import UnoCSS from 'unocss/vite'

export function createVitePlugins(root = process.cwd()) {
  const skipAutoImportDts = process.env.SKIP_VITE_DTS_WRITE === 'true'
  const skipProgressCache = process.env.SKIP_VITE_PROGRESS_CACHE === 'true'
  const generatedTypesDir = resolve(root, 'types/vite-generated')

  // 路径查找
  function pathResolve(dir: string) {
    return resolve(root, '.', dir)
  }

  const customComponentResolver = (name: string) => {
    if (name === 'ElEmpty') {
      return {
        name: 'default',
        from: pathResolve('src/components/ElEmpty/index.vue')
      }
    }
    return undefined
  }

  // Vue 3.6 Vapor 编译器会将单次使用的组件优化为 _createAssetComponent("Name", ...)，
  // 而 unplugin-vue-components 仅扫描 _resolveComponent("Name")，导致单次使用的自动导入组件漏解析。
  // 在 @vitejs/plugin-vue 之后、unplugin-vue-components（enforce: 'post'）之前桥接一次。
  const vaporUnpluginComponentsCompat = () => ({
    name: 'yishe:vapor-unplugin-components-compat',
    transform(code: string, id: string) {
      if (!id.includes('.vue') || !code.includes('_createAssetComponent(')) {
        return null
      }
      const transformed = code.replace(
        /_createAssetComponent\("([^"]+)"/g,
        '__vaporResolveAsset(_resolveComponent99("$1")'
      )
      if (transformed === code) {
        return null
      }
      const header =
        `import { createComponentWithFallback as __vaporCCWF, resolveComponent as _resolveComponent99 } from 'vue';\n` +
        `const __vaporResolveAsset = (c, p, s, r, o, _m, n, a) => __vaporCCWF(c, p, s, r, o, n, a);\n`
      return {
        code: header + transformed,
        map: null
      }
    }
  })

  // 智能全局 Vapor 编排：
  // 盲目开启 Vue({ features: { vapor: true } }) 会把含 Element Plus 下拉/浮层（依赖 VDOM slot/ref 透传）
  // 以及 v-loading 等 VDOM 对象指令的组件强行编成 Vapor 导致下拉异常与指令报错。
  // 这里自动识别干净的 <script setup> 组件开启 Vapor，含不兼容 VDOM 特性/指令/下拉浮层或 vue-i18n@9 的组件自动回退 Vue 3.6 VDOM。
  const VAPOR_UNSAFE_RE =
    /\b(v-loading|v-hasPermi|v-hasRole|v-adminOnly|v-mountedFocus|v-dialogdrag|v-memo|getCurrentInstance|useSlots|useAttrs)\b|from\s+['"]vue-i18n['"]|<\/?(el-?select|el-?dropdown|el-?popover|el-?tooltip|el-?table|el-?form|el-?tabs|el-?menu|el-?date-?picker|el-?cascader|el-?tree|el-?autocomplete|context-?menu|vxe-|a-|keep-?alive|transition|component|router-?view)\b/i

  const yisheAutoVapor = () => ({
    name: 'yishe:auto-vapor',
    enforce: 'pre' as const,
    transform(code: string, id: string) {
      const cleanId = id.split('?')[0]
      if (!cleanId.endsWith('.vue') || cleanId.includes('/node_modules/')) {
        return null
      }
      if (code.includes('@no-vapor') || /<script\b[^>]*\bvapor\b/i.test(code)) {
        return null
      }
      if (!/<script\b[^>]*\bsetup\b/i.test(code)) {
        return null
      }
      if (VAPOR_UNSAFE_RE.test(code)) {
        return null
      }
      const next = code.replace(/<script\b([^>]*\bsetup\b[^>]*)>/i, '<script$1 vapor>')
      return next === code ? null : { code: next, map: null }
    }
  })

  return [
    yisheAutoVapor(),
    Vue(),
    vaporUnpluginComponentsCompat(),
    VueJsx(),
    UnoCSS(),
    ...(skipProgressCache ? [] : [progress()]),
    PurgeIcons(),
    ElementPlus({}),
    AutoImport({
      include: [
        /\.[tj]sx?$/, // .ts, .tsx, .js, .jsx
        /\.vue$/,
        /\.vue\?vue/, // .vue
        /\.md$/ // .md
      ],
      imports: [
        'vue',
        'vue-router',
        // 可额外添加需要 autoImport 的组件
        {
          '@/hooks/web/useI18n': ['useI18n'],
          '@/hooks/web/useMessage': ['useMessage'],
          '@/hooks/web/useTable': ['useTable'],
          '@/hooks/web/useCrudSchemas': ['useCrudSchemas'],
          '@/utils/formRules': ['required'],
          '@/utils/dict': ['DICT_TYPE']
        }
      ],
      dts: skipAutoImportDts ? false : resolve(generatedTypesDir, 'auto-imports.d.ts'),
      resolvers: [ElementPlusResolver()],
      eslintrc: {
        enabled: false, // Default `false`
        filepath: './.eslintrc-auto-import.json', // Default `./.eslintrc-auto-import.json`
        globalsPropValue: true // Default `true`, (true | false | 'readonly' | 'readable' | 'writable' | 'writeable')
      }
    }),
    Components({
      // 生成自定义 `auto-components.d.ts` 全局声明
      dts: skipAutoImportDts ? false : resolve(generatedTypesDir, 'auto-components.d.ts'),
      // 自定义组件的解析器
      resolvers: [customComponentResolver, ElementPlusResolver()],
      globs: ["src/components/**/**.{vue, md}", '!src/components/DiyEditor/components/mobile/**']
    }),
    createSvgIconsPlugin({
      iconDirs: [pathResolve('src/assets/svgs')],
      symbolId: 'icon-[dir]-[name]',
      svgoOptions: true
    }),
    viteCompression({
      verbose: true, // 是否在控制台输出压缩结果
      disable: false, // 是否禁用
      threshold: 10240, // 体积大于 threshold 才会被压缩,单位 b
      algorithm: 'gzip', // 压缩算法,可选 [ 'gzip' , 'brotliCompress' ,'deflate' , 'deflateRaw']
      ext: '.gz', // 生成的压缩包后缀
      deleteOriginFile: false //压缩后是否删除源文件
    }),
    ViteEjsPlugin()
  ]
}
