/**
 * 功能描述：SFTP+ file-utils 逻辑聚合模块（由旧 core 多文件合并）
 * 创建人：DD1024z + Hy3
 * 创建时间：2026-07-16
 * 修改人：DD1024z + Hy4
 * 修改时间：2026-11-24 — 新增批量入队自然序辅助：compareNamesNatural / pathBaseName /
 *             sortedByNameNatural / sortedPathsByNameNatural（localeCompare numeric:true），
 *             供各批量入口（右键上传/下载、拖拽、目录递归）统一排序后入队。
 *              2026-11-09 — getLogFileName 优先读 displayName：多选拖出打包时一条记录对应一个
 *             源文件，不能再一律取 localPath 的 basename（会让 N 行都显示同一个 ZIP 名）。
 *              2026-09-21 — 第六轮审计修复：formatSize 对负值「大小未知」哨兵返回空串（不显示 "-1 B"）
 *              2026-09-20 — issue #23：查看器改虚拟滚动，移除 VIEW_TEXT_RENDER_MAX_CHARS 截断常量
 *              2026-09-17 — 可查看/编辑扩展名统一白名单；allowViewAllAsText；空格分隔与 .ext/ext 兼容
 * 合并来源：file-type-utils, panel-list-utils, panel-format
 */

import { type LocalEntry } from './panel-types'

import { type SFTPFile } from '../../services/sftp.service'

import { type TransferLogEntry } from '../../services/sftp-transfer-log.service'


/**
 * 远程/本地文件类型判断（查看、编辑能力）
 */

const IMAGE_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp', 'ico', 'avif', 'tiff', 'tif', 'svg',
])

const TEXT_EXTENSIONS = new Set([
  'txt', 'log', 'md', 'markdown', 'json', 'jsonc', 'json5', 'xml', 'yml', 'yaml',
  'cfg', 'ini', 'toml', 'properties', 'conf', 'config', 'nginx',
  'js', 'ts', 'jsx', 'tsx', 'mjs', 'cjs', 'vue', 'svelte',
  'py', 'pyw', 'java', 'cpp', 'cc', 'cxx', 'c', 'h', 'hpp', 'hh',
  'go', 'rs', 'rb', 'php', 'html', 'htm', 'xhtml', 'css', 'scss', 'less', 'sass',
  'sql', 'sh', 'bash', 'zsh', 'fish', 'bat', 'cmd', 'ps1', 'psm1',
  'swift', 'kt', 'kts', 'scala', 'lua', 'pl', 'pm', 'r', 'dart', 'ex', 'exs',
  'cs', 'vb', 'fs', 'fsx', 'clj', 'cljs', 'erl', 'hrl', 'vim', 'diff', 'patch',
  'csv', 'tsv', 'gradle', 'cmake', 'make', 'mk',
  'env', 'pem', 'crt', 'key', 'csr', 'pub', 'asc', 'lock',
  'gitignore', 'dockerignore', 'editorconfig', 'prettierrc', 'eslintrc',
  'npmrc', 'nvmrc', 'htaccess', 'reg', 'inf',
])

/** 内置可查看/编辑文本扩展名（排序后供设置页展示与默认回退） */
export const DEFAULT_TEXT_EXTENSIONS: readonly string[] = Object.freeze(
  [...TEXT_EXTENSIONS].sort((a, b) => a.localeCompare(b)),
)

const TEXT_BASENAMES = new Set([
  'dockerfile', 'makefile', 'gemfile', 'rakefile', 'procfile', 'vagrantfile',
  'license', 'readme', 'changelog', 'authors', 'contributors',
  '.gitignore', '.dockerignore', '.env', '.editorconfig', '.prettierrc', '.eslintrc',
  '.npmrc', '.nvmrc', '.htaccess',
])

const IMAGE_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  bmp: 'image/bmp',
  webp: 'image/webp',
  ico: 'image/x-icon',
  avif: 'image/avif',
  tiff: 'image/tiff',
  tif: 'image/tiff',
  svg: 'image/svg+xml',
}

/** 文本查看上限（字节）：允许下载/解码到内存的上限 */
export const VIEW_TEXT_MAX_BYTES = 2 * 1024 * 1024
/** 图片查看上限（字节） */
export const VIEW_IMAGE_MAX_BYTES = 15 * 1024 * 1024
/** 文本编辑上限（字节） */
export const EDIT_TEXT_MAX_BYTES = 5 * 1024 * 1024

export function getFileExtension(fileName: string): string {
  const base = fileName.split(/[/\\]/).pop() ?? fileName
  const lower = base.toLowerCase()
  if (TEXT_BASENAMES.has(lower)) return lower.replace(/^\./, '')
  const dot = base.lastIndexOf('.')
  if (dot <= 0) return ''
  return base.substring(dot + 1).toLowerCase()
}

export function isImageFile(fileName: string): boolean {
  return IMAGE_EXTENSIONS.has(getFileExtension(fileName))
}

/**
 * 将设置页输入的扩展名规范化为小写、无点的形式。
 * 接受 `.conf`、`*.conf`、`conf`；分隔符支持空格 / 逗号 / 分号（展示默认空格）。
 */
export function normalizeEditableExtensions(value: unknown): string[] {
  const raw = Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : (typeof value === 'string' ? value.split(/[\s,;]+/) : [])
  const normalized = raw
    .map(item => item.trim().toLowerCase().replace(/^\*?\./, '').replace(/^\./, ''))
    .filter(item => !!item && !/[\\/]/.test(item))
  return [...new Set(normalized)]
}

/**
 * 有效文本扩展名白名单。
 * - 配置为空：回退内置 DEFAULT_TEXT_EXTENSIONS
 * - 旧版「仅额外扩展名」（每一项都不在内置列表）：与内置合并
 * - 否则：以配置为完整白名单（设置页展示并允许删改预置项）
 */
export function getEffectiveTextExtensions(custom: unknown): string[] {
  const normalized = normalizeEditableExtensions(custom)
  if (!normalized.length) return [...DEFAULT_TEXT_EXTENSIONS]
  const looksLikeExtrasOnly = normalized.every(e => !TEXT_EXTENSIONS.has(e))
  if (looksLikeExtrasOnly) {
    return [...new Set([...DEFAULT_TEXT_EXTENSIONS, ...normalized])].sort((a, b) => a.localeCompare(b))
  }
  return normalized
}

/** 设置页展示用：空格分隔的有效扩展名字符串 */
export function formatTextExtensionsForInput(custom: unknown): string {
  return getEffectiveTextExtensions(custom).join(' ')
}

export function isTextFile(fileName: string, customExtensions: unknown = []): boolean {
  const base = (fileName.split(/[/\\]/).pop() ?? fileName).toLowerCase()
  if (TEXT_BASENAMES.has(base)) return true
  const effective = getEffectiveTextExtensions(customExtensions)
  return effective.includes(getFileExtension(fileName))
}

export function isViewableRemoteFile(
  fileName: string,
  size?: number,
  customExtensions: unknown = [],
  allowViewAllAsText = false,
): boolean {
  if (!isViewableRemoteFileType(fileName, customExtensions, allowViewAllAsText)) return false
  if (size == null) return true
  return size <= getViewMaxBytes(fileName)
}

/** 仅按扩展名判断是否可查看（不含大小限制） */
export function isViewableRemoteFileType(
  fileName: string,
  customExtensions: unknown = [],
  allowViewAllAsText = false,
): boolean {
  if (allowViewAllAsText) return true
  return isImageFile(fileName) || isTextFile(fileName, customExtensions)
}

export function getViewMaxBytes(fileName: string): number {
  return isImageFile(fileName) ? VIEW_IMAGE_MAX_BYTES : VIEW_TEXT_MAX_BYTES
}

export function isRemoteFileTooLargeForView(
  fileName: string,
  size: number,
  customExtensions: unknown = [],
  allowViewAllAsText = false,
): boolean {
  if (!isViewableRemoteFileType(fileName, customExtensions, allowViewAllAsText)) return false
  return size > getViewMaxBytes(fileName)
}

export function isEditableRemoteFile(
  fileName: string,
  size?: number,
  customExtensions: readonly string[] | unknown = [],
  allowAllFiles = false,
): boolean {
  if (!isEditableRemoteFileType(fileName, customExtensions, allowAllFiles)) return false
  if (size == null) return true
  return size <= EDIT_TEXT_MAX_BYTES
}

/** 仅按扩展名判断是否可编辑（不含大小限制） */
export function isEditableRemoteFileType(
  fileName: string,
  customExtensions: readonly string[] | unknown = [],
  allowAllFiles = false,
): boolean {
  if (allowAllFiles) return true
  const ext = getFileExtension(fileName)
  // svg 属于图片扩展，但仍允许文本编辑（与历史行为一致）
  if (ext === 'svg') return true
  if (isImageFile(fileName)) return false
  return isTextFile(fileName, customExtensions)
}

export function isRemoteFileTooLargeForEdit(
  fileName: string,
  size: number,
  customExtensions: readonly string[] | unknown = [],
  allowAllFiles = false,
): boolean {
  if (!isEditableRemoteFileType(fileName, customExtensions, allowAllFiles)) return false
  return size > EDIT_TEXT_MAX_BYTES
}

export function formatBytesLimit(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    const mb = bytes / (1024 * 1024)
    return Number.isInteger(mb) ? `${mb} MB` : `${mb.toFixed(1)} MB`
  }
  if (bytes >= 1024) {
    const kb = bytes / 1024
    return Number.isInteger(kb) ? `${kb} KB` : `${kb.toFixed(1)} KB`
  }
  return `${bytes} B`
}

export function getImageMimeType(fileName: string): string {
  const ext = getFileExtension(fileName)
  return IMAGE_MIME[ext] ?? 'application/octet-stream'
}

export function isBinaryBuffer(buf: Buffer): boolean {
  const sample = buf.subarray(0, Math.min(buf.length, 8192))
  return sample.includes(0)
}

/**
 * 把字节缓冲区解码为文本，并**如实报告**用了哪种编码。
 *
 * ★ 2026-10-09 审计根治（原 latin1 回退会永久损坏用户文件）：
 *   原实现对「非合法 UTF-8」回退到 `buf.toString('latin1')`。latin1 是「字节 ↔ 码点一一映射」，
 *   **不是任何真实字符编码**。中文 Windows 上大量 .txt / .csv / .ini / .sql 是 GBK / GB18030：
 *     · TextDecoder('utf-8', {fatal:true}) 对它们抛错 → 落到该分支；
 *     · isBinaryBuffer（只看前 8192 字节有没有 NUL）不会把它们判为二进制
 *       （汉字双字节高位 0x81-0xFE、低位可含 0x40-0x7E 但不等于 0x00）→ 被当文本打开；
 *     · 用户看到乱码，**一旦按保存**，panel-viewer-controller 的 saveEditor 就把 latin1
 *       映射后的字符串按 UTF-8 写回 → 原文的 GBK 字节被永久替换成 mojibake。
 *   返回的 encoding: 'latin-1' 也从未被调用方用于阻止保存（三处都是直接取 .text）。
 *
 *   根治：按「真实编码」解码，顺序符合中文用户实际分布：
 *     ① BOM 显式指定（utf-8 / utf-16le），与原逻辑一致；
 *     ② 严格 UTF-8 —— 成功即最常见情形，不变；
 *     ③ 严格 UTF-8 失败 ⇒ 用 **GB18030**（GBK 的超集，覆盖简繁中文与生僻字）严格解码：
 *        Node 内置 TextDecoder 全 ICU 构建支持它，无需任何依赖；
 *     ④ GB18030 也失败（真正的二进制内容）⇒ 返回 text:'' 由调用方按二进制处理，
 *        绝不用 latin1 假映射「看起来能显示」的乱码去污染文件。
 *
 * ⚠ **重要约束（实测得出）**：Node 运行时**只有 gb18030 解码器、没有编码器**
 *   （Buffer.from(text,'gb18030') 抛 "Unknown encoding"；TextEncoder 按 WHATWG 规范
 *   只支持 utf-8）。因此本模块返回 gb18030 后，**无法按同一编码写回**。
 *   调用方（编辑器保存路径）必须据此**禁止保存**并提示改用系统编辑器 ——
 *   若强行按 UTF-8 写回，只会把「打开时乱码」升级成「保存后编码被改」，
 *   依然破坏用户的文件。见 canRoundTripSafely()。
 */
export function bufferToText(buf: Buffer): { text: string; encoding: string } {
  const strictUtf8 = (b: Buffer): string => new TextDecoder('utf-8', { fatal: true }).decode(b)
  const strictGb = (b: Buffer): string => new TextDecoder('gb18030', { fatal: true }).decode(b)

  // ★ 2026-10-13 P2 修复：两条 BOM 分支原先都是**非致命**解码
  //   （`subarray(n).toString('utf8')` / `'utf16le'`），无效字节被静默替换成 U+FFFD。
  //   典型受害者是「UTF-8 BOM + GBK 正文」的混合文件（记事本另存、跨工具拼接极易产生）：
  //   有 BOM ⇒ 直接进本分支 ⇒ 整篇汉字变成 ￿，看起来"打开成功了"，用户一保存就
  //   把替换字符写回磁盘，原文永久丢失。其余路径早已是 fatal 严格解码后逐级回落，
  //   唯独这两条漏了。现统一改为严格解码，失败即回落到通用顺序。
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    try {
      return { text: strictUtf8(buf.subarray(3)), encoding: 'utf-8' }
    } catch { /* BOM 后并非合法 UTF-8 */ }
    // BOM + GBK 正文：按 GB18030 解 BOM 之后的部分（不把 BOM 三个字节当正文，
    // 否则会解出「ï»¿」前缀）
    try {
      return { text: strictGb(buf.subarray(3)), encoding: 'gb18030' }
    } catch { /* 继续走通用顺序 */ }
  }
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    try {
      return { text: new TextDecoder('utf-16le', { fatal: true }).decode(buf.subarray(2)), encoding: 'utf-16le' }
    } catch { /* BOM 后并非合法 UTF-16LE：继续走通用顺序 */ }
  }
  // ① 严格 UTF-8（最常见，必须先试且不能用非致命模式 —— 非致命会把坏字节替换成 U+FFFD）
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true })
    return { text: decoder.decode(buf), encoding: 'utf-8' }
  } catch { /* 不是合法 UTF-8，继续尝试中文编码 */ }
  // ② GB18030（GBK 超集）：中文 Windows 存量文本的绝大多数
  try {
    const gb = new TextDecoder('gb18030', { fatal: true })
    return { text: gb.decode(buf), encoding: 'gb18030' }
  } catch { /* 连 GB18030 都不合法 → 真二进制 */ }
  // ③ 真二进制：交由调用方按二进制处理（图片/压缩包等）。**绝不** latin1 假映射 ——
  //    那会把「无法解码」变成「看起来能显示的乱码」，用户一保存就永久损坏文件。
  return { text: '', encoding: 'binary' }
}

/**
 * ★ 2026-10-09 新增：该编码能否「解码→编码」往返无损（决定能否允许保存）。
 *
 * 判据：
 *   · utf-8 / utf-16le —— Node 原生支持双向读写 ⇒ 可安全往返，允许保存；
 *   · gb18030 —— **只能解码不能编码**（实测 Buffer.from(text,'gb18030') 抛
 *     "Unknown encoding"，TextEncoder 规范限定 utf-8）⇒ 无法按原编码写回，
 *     强行按 UTF-8 保存会把用户的 GBK 文件改成 UTF-8（依赖原编码的软件全部失效）。
 *     故此类文件**只读**：编辑器应禁用保存并提示改用系统编辑器。
 *   · binary —— 不进入文本编辑路径。
 *
 * 这是「根治」的必要一环：仅修解码方向，只能把「打开即乱码」升级为
 * 「显示正常但保存后编码被改」，两者都是破坏。
 */
export function canRoundTripSafely(encoding: string): boolean {
  return encoding === 'utf-8' || encoding === 'utf-16le'
}

export function bufferToDataUrl(buf: Buffer, fileName: string): string {
  const mime = getImageMimeType(fileName)
  const b64 = buf.toString('base64')
  return `data:${mime};base64,${b64}`
}

﻿/**
 * 文件列表排序 / 过滤 / mode 位判断（纯函数）
 */

export type PaneSortField = 'name' | 'size' | 'modified' | 'birthtime'

/** 通过 POSIX mode 位判断是否为目录 */
export function isDirByMode(mode: number | undefined): boolean {
  if (mode === undefined) return false
  return (mode & 0o170000) === 0o040000
}

/** 通过 POSIX mode 位判断是否为符号链接 */
export function isSymlinkByMode(mode: number | undefined): boolean {
  if (mode === undefined) return false
  return (mode & 0o170000) === 0o120000
}

export function filterByHidden<T extends { name: string }>(entries: T[], showHidden: boolean): T[] {
  if (showHidden) return entries
  return entries.filter(e => !e.name.startsWith('.'))
}

export function filterByName<T extends { name: string }>(entries: T[], filter: string): T[] {
  const t = filter.trim().toLowerCase()
  if (!t) return entries
  return entries.filter(e => e.name.toLowerCase().includes(t))
}

/**
 * ★ 2026-10-30 P3 修复（SF-37）：名称排序启用**自然序**。
 *
 *   原实现是裸 `localeCompare`：`file10` 排在 `file2` 前面（用户最容易报的「排序不对」），
 *   且顺序随客户端 locale 变化 —— 同一台服务器，两台不同语言环境的机器看到不同顺序。
 *   加 `numeric: true` 让数字段按数值比较、`sensitivity: 'base'` 让大小写差异不参与比较；
 *   完全相等的项交给 V8 的稳定排序，不会来回抖动。
 */
export function sortLocalEntries(
  entries: LocalEntry[],
  sortBy: PaneSortField,
  asc: boolean,
  pinFolders = true,
): LocalEntry[] {
  const dir = (a: LocalEntry, b: LocalEntry) =>
    pinFolders ? Number(b.isDirectory) - Number(a.isDirectory) : 0
  return [...entries].sort((a, b) => {
    const d = dir(a, b)
    if (d !== 0) return d
    if (sortBy === 'size') return ((a.size ?? 0) - (b.size ?? 0)) * (asc ? 1 : -1)
    if (sortBy === 'modified') return ((a.mtimeMs ?? 0) - (b.mtimeMs ?? 0)) * (asc ? 1 : -1)
    if (sortBy === 'birthtime') return ((a.birthtimeMs ?? 0) - (b.birthtimeMs ?? 0)) * (asc ? 1 : -1)
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }) * (asc ? 1 : -1)
  })
}

export function sortRemoteEntries(
  entries: SFTPFile[],
  sortBy: PaneSortField,
  asc: boolean,
  pinFolders = true,
): SFTPFile[] {
  const dir = (a: SFTPFile, b: SFTPFile) =>
    pinFolders ? Number(b.isDirectory) - Number(a.isDirectory) : 0
  return [...entries].sort((a, b) => {
    const d = dir(a, b)
    if (d !== 0) return d
    if (sortBy === 'size') return ((a.size ?? 0) - (b.size ?? 0)) * (asc ? 1 : -1)
    if (sortBy === 'modified') return ((a.modified?.getTime() ?? 0) - (b.modified?.getTime() ?? 0)) * (asc ? 1 : -1)
    if (sortBy === 'birthtime') return ((a.modified?.getTime() ?? 0) - (b.modified?.getTime() ?? 0)) * (asc ? 1 : -1)
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }) * (asc ? 1 : -1)
  })
}

/**
 * ★ 2026-11-24 修复（修改人：DD1024z）：批量传输入队顺序与「用户点选顺序」解耦。
 *
 *   多选/框选/拖拽的选中顺序是随意的（框选方向不同、逐个点选时乱序），此前该顺序
 *   原样成为入队顺序 ⇒ 队列与传输记录里分卷文件（tiles18.tar.001~083）显得像是
 *   「随机跳」。现在各批量入口（右键上传/下载、端点直传、拖拽、目录递归）统一按
 *   **文件名自然序**（numeric:true）排序后入队，顺序恒定、且与客户端语言环境无关。
 */
export function compareNamesNatural(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
}

/** 路径 basename（兼容 POSIX '/' 与 Windows '\'），用于按文件名排序 OS 拖入的绝对路径 */
export function pathBaseName(p: string): string {
  const i = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'))
  return i >= 0 ? p.slice(i + 1) : p
}

/** 返回按 name 自然序排序后的副本（不修改原数组，避免扰动面板的选中顺序） */
export function sortedByNameNatural<T extends { name?: string }>(entries: T[]): T[] {
  return [...entries].sort((a, b) => compareNamesNatural(a.name || '', b.name || ''))
}

/** 返回按路径 basename 自然序排序后的副本（OS 拖入的字符串路径） */
export function sortedPathsByNameNatural(paths: string[]): string[] {
  return [...paths].sort((a, b) => compareNamesNatural(pathBaseName(a), pathBaseName(b)))
}

/**
 * SFTP+ 面板纯函数格式化工具
 * 修改人：DD1024z + Hy3
 * 修改时间：2026-07-23
 *   新增自定义时间格式化：setDateFormatPattern/formatDateWithPattern，formatDate 走可配置 pattern
 * 修改时间：2026-07-12
 *   修复 formatSize/formatDuration/formatSpeedFromSize/formatTransferSpeed 对字符串入参崩溃：
 *   旧日志 size/duration 可能被序列化成字符串，.toFixed 抛 TypeError → *ngFor 该行渲染失败被丢弃 → "共N条只显示1行"
 *   统一 Number() 强转 + isFinite 守卫；formatLogTime/formatDate 增加 Invalid Date 守卫
 */

export function isUploadLikeOperation(op: TransferLogEntry['operation']): boolean {
  return op === 'upload' || op === 'edit-upload'
}

export function formatSize(bytes?: number | bigint | string): string {
  if (bytes == null) return ''
  // ★ BUG-9 修复：支持 BigInt，避免超大文件精度丢失
  if (typeof bytes === 'bigint') {
    const n = bytes
    if (n === BigInt(0)) return '0 B'
    const u = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
    let v: bigint = n, i = 0
    const k = BigInt(1024)
    while (v >= k && i < u.length - 1) { v = v / k; i++ }
    return `${v.toString()} ${u[i]}`
  }
  // 强转 Number：旧 config.yaml/JSON 导入的日志 size 可能被序列化成字符串，
  // 字符串 < 1024 时 v.toFixed 会抛 TypeError，导致 *ngFor 该行渲染失败被丢弃
  const n = Number(bytes)
  if (!isFinite(n)) return ''
  // ★ 2026-09-21：负值是「大小未知」哨兵（stat 失败的下载），不显示 "-1 B" 误导
  if (n < 0) return ''
  if (n === 0) return '0 B'
  const u = ['B', 'KB', 'MB', 'GB', 'TB']
  let v = n, i = 0
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++ }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${u[i]}`
}

/**
 * 自定义时间格式化（兼容性设置）
 * 创建人：DD1024z + Hy3
 * 创建时间：2026-07-23
 *   模块级 pattern 由设置页/面板通过 setDateFormatPattern() 注入；
 *   formatDate 保持原签名，所有调用点（文件列表 _cells 预计算、冲突对话框、属性对话框）自动生效。
 *   注意：pattern 变化后 formatDate 不再"纯"，面板侧需失效 _cells 预计算缓存（见 _readBehaviorConfig）。
 */
export const DEFAULT_DATE_FORMAT = 'YYYY-MM-DD HH:mm:ss'

let _dateFormatPattern = ''

/** 设置全局时间格式 pattern（空串 = 使用默认格式） */
export function setDateFormatPattern(pattern: string): void {
  _dateFormatPattern = (pattern || '').trim()
}

export function getDateFormatPattern(): string {
  return _dateFormatPattern
}

/**
 * 按 pattern 格式化时间。支持 token：
 * YYYY/YY 年、MM/M 月、DD/D 日、HH/H 24时、hh/h 12时、mm/m 分、ss/s 秒、A/a 上下午
 * 其余字符原样输出
 */
export function formatDateWithPattern(ms: number, pattern: string): string {
  const d = new Date(Number(ms))
  if (isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  const h24 = d.getHours()
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  const map: Record<string, string> = {
    YYYY: String(d.getFullYear()),
    YY: String(d.getFullYear()).slice(-2),
    MM: pad(d.getMonth() + 1),
    M: String(d.getMonth() + 1),
    DD: pad(d.getDate()),
    D: String(d.getDate()),
    HH: pad(h24),
    H: String(h24),
    hh: pad(h12),
    h: String(h12),
    mm: pad(d.getMinutes()),
    m: String(d.getMinutes()),
    ss: pad(d.getSeconds()),
    s: String(d.getSeconds()),
    A: h24 < 12 ? 'AM' : 'PM',
    a: h24 < 12 ? 'am' : 'pm',
  }
  return pattern.replace(/YYYY|YY|MM|M|DD|D|HH|H|hh|h|mm|m|ss|s|A|a/g, t => map[t])
}

export function formatDate(ms?: number): string {
  if (ms == null) return ''
  return formatDateWithPattern(Number(ms), _dateFormatPattern || DEFAULT_DATE_FORMAT)
}

export function formatPercent(n: number): string {
  return Math.round(Number(n) || 0).toString()
}

export function formatLogTime(ts?: number | Date): string {
  if (ts == null) return ''
  const d = ts instanceof Date ? ts : new Date(Number(ts))
  if (isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

export function formatLogTimeRange(entry: TransferLogEntry): string {
  const st = entry.startTime || entry.timestamp
  const et = entry.endTime
  if (!et) {
    const d = new Date(Number(st))
    if (isNaN(d.getTime())) return ''
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  }
  const ds = new Date(Number(st))
  const de = new Date(Number(et))
  if (isNaN(ds.getTime()) || isNaN(de.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  const fmt = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  return `${fmt(ds)} → ${fmt(de)}`
}

export function formatFailReason(entry: TransferLogEntry, t: (key: string, params?: Record<string, string | number>) => string): string {
  if (entry.success) return ''
  switch (entry.failReason) {
    case 'cancelled': return t('fail.cancelled')
    case 'interrupted': return t('fail.interrupted')
    default: return t('fail.unknown')
  }
}

export function getLogFileName(entry: TransferLogEntry): string {
  // 源文件名覆盖值（多选拖出打包 / 原生多文件）：优先于落盘路径的 basename
  if (entry.displayName) return entry.displayName
  if (entry.localPath) {
    const name = entry.localPath.replace(/\\/g, '/').split('/').filter(Boolean).pop()
    if (name) return name
  }
  if (entry.remotePath) {
    const name = entry.remotePath.replace(/\\/g, '/').split('/').filter(Boolean).pop()
    if (name) return name
  }
  return entry.operation
}

export function formatDuration(ms?: number): string {
  if (ms == null) return ''
  const n = Number(ms)
  if (!isFinite(n) || n < 0) return ''
  if (n < 1000) return `${n}ms`
  if (n < 60000) return `${(n / 1000).toFixed(1)}s`
  const m = Math.floor(n / 60000)
  const s = Math.round((n % 60000) / 1000)
  return `${m}m${s}s`
}

export function formatSpeedFromSize(size?: number, duration?: number): string {
  const s = Number(size), d = Number(duration)
  if (!isFinite(s) || !isFinite(d) || s <= 0 || d <= 0) return '--'
  const bps = (s / d) * 1000
  if (bps >= 1024 * 1024) return (bps / 1024 / 1024).toFixed(1) + ' MB/s'
  if (bps >= 1024) return (bps / 1024).toFixed(1) + ' KB/s'
  return Math.round(bps) + ' B/s'
}

export function formatTransferSpeed(bytes?: number, ms?: number): string {
  const b = Number(bytes), t = Number(ms)
  if (!isFinite(b) || !isFinite(t) || b <= 0 || t <= 0) return ''
  const bps = (b / t) * 1000
  if (bps >= 1024 * 1024) return (bps / 1024 / 1024).toFixed(1) + ' MB/s'
  if (bps >= 1024) return (bps / 1024).toFixed(1) + ' KB/s'
  return Math.round(bps) + ' B/s'
}

