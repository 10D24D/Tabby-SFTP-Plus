/**
 * Webpack 配置
 * 功能描述：Tabby 插件构建配置，将 tabby 核心模块和 Node 内置模块设为 external；
 *           .html 模板经 asset/source 内联为字符串
 *           （原配置误用 raw-loader 但未安装，属隐藏债；2026-07-11 抽模板时发现并改为 webpack5 内置 asset/source，零新依赖）
 * 创建人：DD1024z + Claude
 * 创建时间：2026-06-21
 * 修改人：DD1024z + Deepseek-V4.1-Flash
 * 修改时间：2026-09-29 — 构建模式默认改为 production（原默认 development，而 npm run build 未设 NODE_ENV，
 *              导致发布产物长期是未压缩的开发模式，index.js 体积偏大）；需开发构建时设 NODE_ENV=development
 */

const path = require('path')
const webpack = require('webpack')

module.exports = {
  target: 'node',
  entry: 'src/index.ts',
  devtool: 'source-map',
  context: __dirname,
  // ★ 2026-09-29：默认 production（压缩 + 去开发期运行时，发布更小）；需开发构建时设 NODE_ENV=development
  mode: process.env.NODE_ENV === 'development' ? 'development' : 'production',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'index.js',
    libraryTarget: 'commonjs2',
    devtoolModuleFilenameTemplate: 'webpack-tabby-sftp-plus:///[resource-path]',
  },
  resolve: {
    modules: ['.', 'src', 'node_modules'].map(x => path.join(__dirname, x)),
    extensions: ['.ts', '.js', '.json'],
    alias: {
      // 指向仓库内副本（自包含，CI 可构建）；开发唯一真源仍是 monorepo 根
      // tabby-plugin-common，prebuild 时由 scripts/check-common-sync.mjs 自动同步进来
      '@common': path.resolve(__dirname, 'tabby-plugin-common/src'),
    },
  },
  module: {
    rules: [
      {
        test: /\.ts$/,
        loader: 'ts-loader',
        options: {
          configFile: path.resolve(__dirname, 'tsconfig.json'),
        },
      },
      {
        test: /\.scss$/,
        use: ['style-loader', 'css-loader', 'sass-loader'],
      },
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader'],
      },
      {
        // webpack5 内置，零依赖：将 .html 文件作为字符串导出，供 Angular 组件 `template: require('./x.html')` 使用
        // （勿改回 raw-loader：该包已废弃且本项目未安装，会导致构建失败）
        test: /\.html$/,
        type: 'asset/source',
      },
      {
        // 将 .po 文件内联为字符串，供 i18n 服务运行时解析
        test: /\.po$/,
        type: 'asset/source',
      },
      {
        // ★ 2026-11-23：将 CHANGELOG.md 内联为字符串，供设置页「关于」更新日志弹窗显示。
        //   运行时按 __dirname 读文件不可靠：webpack 单文件打包后 __dirname 恒指向 dist/，
        //   而 Link/Copy/npm 三种安装形态下 dist 与插件根的层级各不相同，路径推算必然失配。
        test: /CHANGELOG\.md$/,
        type: 'asset/source',
      },
    ],
  },
  externals: [
    'fs',
    'path',
    'os',
    'crypto',
    'net',
    'stream',
    'http',
    'readline',
    'electron',
    // ★ 2026-11-09（DeepSeek-V4.1-Flash）：拖出到系统要走主进程 webContents.startDrag，
    //   只能经 @electron/remote 调用（渲染进程拿不到 File.path）。该包由宿主提供
    //   （tabby-electron 自身也 require 它），必须外置，否则 webpack 会去插件 node_modules 找而报错。
    '@electron/remote',
    /^rxjs/,
    /^@angular/,
    /^tabby-/,
  ],
  plugins: [
    new webpack.DefinePlugin({
      // 每次 npm run build 时写入当前时间，供设置页「关于」展示
      __SFTP_PLUS_BUILD_TIME__: JSON.stringify(new Date().toISOString()),
    }),
  ],
}
