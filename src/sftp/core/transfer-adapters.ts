/**
 * 功能描述：SFTP+ transfer-adapters 逻辑聚合模块（由旧 core 多文件合并）
 * @创建人：DD1024z + Hy3
 * @创建时间：2026-07-16
 * @修改人：DD1024z + Hy4 flash
 * @修改时间：2026-11-25 — issue #31：持续写入的 log 在下载期间增长时，分块通道按声明大小
 *             裁掉最后一块的多余字节并停止（快照语义），不再触发「wrote > declared」硬上限；
 *             -1 未知大小仍交回整文件通道、绝对硬上限不变。新增可单测的 clipChunkToRemaining()。
 *             此前 2026-10-19 P1 修复：标准传输通道上「暂停/取消被误判为失败」。宿主 upload()/
 *              download() 的 catch 对任何异常都先 transfer.setStatus(msg)（本类 setStatus
 *              会把 failed 置位）再 cancel()——包括我们自己 pause()/cancel() 抛出的
 *              'Transfer paused'/'Transfer cancelled'。2026-09-25 把 isFailed()&&status
 *              提到最前以区分远端真实错误，但分不清「宿主替我们中止后背书」：标准通道上
 *              用户点暂停 ⇒ 首判命中 ⇒ 弹失败通知、unlink 掉供续传的 .tmp、记失败
 *              （isPaused 分支永远走不到）。raw stream 通道不受影响（暂停不抛错）。
 *              修复：上传/下载两个 catch 都改为先认「我们自己的中止标记」
 *              （isPaused → hasUserAbortMark，markUserAbort 只在 pause/cancel 路径写入，
 *              宿主的 cancel() 不会写它），再判远端真实错误，最后未分类错误。
 *              2026-10-13 — 2026-10-13 全量审计第三批修复：
 *              ① P1 现行 Tabby（russh）上传暂停空转：read() 只查 cancelled 不查 paused，
 *                 而 russh 版 SFTPSession 无 createWriteStream ⇒ 上传全走标准 API 分支，
 *                 pause() 仅置标 ⇒ 上传继续到完成（目录内该文件随后还被父级记失败）。
 *                 read() 补 paused 抛错（与 LocalPathFileDownload.write() 对称），
 *                 抛错走宿主 upload() 的 catch：unlink 远端临时文件、保留原文件。
 *              ② P1 目录上传行级实时进度：UploadByteOptions 新增 onTransfer（创建后交出
 *                 up 引用，与 DownloadByteOptions 对称），供面板轮询 getCompletedBytes()。
 *              2026-09-26 — P0 修复（「进度条在动又突然消失 + 下载反复失败」第二轮）：
 *              ★ 同日第三轮（本轮）：单次 read 超时的重试**不再设次数上限**（原 4 次 ≈ 40s 就
 *              放弃整个文件），改为「连续零字节进展 4 分钟」才判死 + 指数退避（350ms→3s 上限）。
 *              依据：4 次的耐心对被 CPU 积分/云盘 IO 卡住的服务端远远不够（零字节停顿 30~60s
 *              是常态，日志里连 heartbeat 探测一起超时），而**同机同目录 Electerm 能跑完** ——
 *              差别就是 ssh2 没有 per-request 硬超时、它只是等。本插件等价地「等到不耐烦为止」。
 *              安全性不变：read 超时时 handle 位置不推进，重读同块幂等；万一位置已推进，
 *              少的字节由收尾 Size mismatch 拦下（不会静默损坏）。
 *              ★ 下载改走**自管分块读取**（downloadViaChunkedRead：session.open → handle.read，
 *              单次 read 请求超时只重试该次 read，已下字节不丢），替代「整文件从头重试」——
 *              实测 84.9MB 文件在 1.5MB/s 下需 ~57s，而 russh 每请求 ~10s 超时，整文件重试
 *              等于把 57s 暴露窗口重放 3 次，必然再中招（日志：retry 1/2 → retry 2/2 → giving up）。
 *              ⚠ 仅对「已知大小」启用 read 级重试：超时若实为「响应丢失但服务端已推进 position」，
 *              重试会少读一块 → 已知大小时由收尾 Size mismatch 拦下（不会静默损坏）；
 *              大小未知（-1）无法察觉错位，故不重试 read，直接交给整文件通道。
 *              ★ throw 前补 .tmp 清理：giving up / 非超时硬错误此前直接抛出，跳过收尾清理，
 *              磁盘残留 bsball-server.jar.tmp 等垃圾（现场截图已确认）。暂停/取消仍保留 .tmp 供续传。
 *              ★ 收尾 rename 前显式 dl.close()：分块通道不再经 Tabby 的 transfer.close()，
 *              而 Windows 上 rename 一个仍被打开的文件可能失败。
 *              ★ 同日续（P0-4）：取远端大小改走 `statSizeWithRetry`（重试 3 次）——单次 stat
 *              超时（通道繁忙时极易发生）会让大小变成 -1，下载随即被降级到**整文件**通道
 *              （分块通道要求已知大小），而整文件通道把 85MB 交给 russh 的**单个请求**，
 *              10s 硬超时下必死（现场日志 `request timed out (retry 1/2), restarting file` ×3
 *              → `giving up`）。即「越忙越丢分块通道」，故小请求值得重试。
 *              同时对上游传值一并纠偏：传 -1（未知哨兵）也去取一次真实大小（原实现只认
 *              `undefined`，采信 -1 会同样丢掉分块通道）；传 0（上游把「未知」写成 0 的入口）
 *              先向远端复核，防「远端 84MB 却只落一个 0 字节文件且返回成功」的静默数据丢失。
 *              ★ 同日续（P0-4）：`LocalPathFileUpload.read` / `LocalPathFileDownload.write`
 *              每成功搬运一块即 `markTransferProgress()`，为心跳提供「字节在流动」的存活证据
 *              （心跳据此不再误判繁忙通道为死亡，见 core/transfer-progress.ts 与 connection-lifecycle）。
 *              2026-09-25 — P0 修复（远程→本地下载反复失败的真因，实测日志
 *              `Custom { kind: TimedOut, error: Timeout }`、7.7MB/s×11.2s≈86MB 才报错）：
 *              russh-sftp 3.0.0 对每个 SFTP 请求有固定超时（~10s），数据收完也可能在收尾阶段超时。
 *              downloadRemoteFile 增加超时处理：① .tmp 已收满（size===声明值）→ 直接按完成落盘，
 *              不再把 86MB 已下好的数据删掉重下；② 否则整文件重试（DOWNLOAD_TIMEOUT_RETRIES=2，
 *              间隔 1.5s），复用同一 dl/进度条目（_resetForFullRetry/_clearTransferFailureMarks）。
 *              ⚠ 勿用「raw 偏移续读」：russh 版 Tabby 的 SFTP 是句柄式（open→handle.read 顺序读、
 *              无 seek），本文件早前照搬 ssh2 回调式 API 的 resumeDownloadViaRaw 从未生效（同因：
 *              协调器 _resumeWithRawRead 的 'Raw SFTP open/read not available' 也一直静默失效）
 *              2026-09-25 — P0 修复：LocalPathFileUpload/Download 补 Tabby FileTransfer 契约的
 *              setStatus/getStatus——缺它会让 tabby-ssh 的 download()/upload() 在 catch 里
 *              抛 "transfer.setStatus is not a function" 把**真实错误顶掉**（现象：下载失败只报这句）；
 *              同时把「远端上报过错误」记为 isFailed()，调用方 catch 优先判它，防补上 setStatus 后
 *              Tabby 的 transfer.cancel() 又让真实错误被 isCancelled() 分支静默吞掉
 *              2026-09-25 — 第七轮审计 P2-1 修复：大小未知（fileSize=-1）下载补绝对上限
 *              （UNKNOWN_SIZE_HARD_CAP_BYTES=64GiB），防异常/恶意服务器无界推送写满磁盘
 *              2026-09-21 — P1/P2 修复：LocalPathFileUpload.getSize 在 stat 失败时返回 -1（原返回 0
 *              与「真的是空文件」不可区分，被 trackTransfer 当空文件秒报成功且脱离追踪）；
 *              未知大小下载补 EOF 后 stat 复核完整性，编辑类调用可要求 requireExactSize / maxBytes；
 *              cancelAllInFlight 显式挂 .catch（cancel 是 async，try/catch 抓不到其 rejection）
 *              2026-09-21 — 修复查看/编辑下载把未知大小误判为空文件，并补临时文件完整性校验；
 *              第六轮审计修复：① P1 上传方向补 activeUploadTargets 同名并发守卫
 *              （与下载对称，防两个并发上传互踩同一 .tabby-upload 临时文件导致内容交叉损坏）；
 *              ② P2 stat 失败的未知大小下载用 -1 哨兵表示「未知」，不再被 trackTransfer 当空文件
 *              立即谎报成功；下载结束按结果 _markComplete/_markFailed 收尾
 * 合并来源：remote-file-transfer, local-transfers
 */

import { log } from '../../services/sftp-logger'

import * as fs from 'fs'

import * as fsPromises from 'fs/promises'

import { FileHandle } from 'fs/promises'

import * as os from 'os'

import * as path from 'path'

import { randomUUID } from 'crypto'

import { type SFTPSessionLike } from '../../services/sftp.service'

import { markTransferProgress } from './transfer-progress'


﻿/**
 * 远程文件内容读取/临时文件（查看、编辑用，不经过传输队列 UI）
 */


/** 将远程文件下载到内存 */
export class BufferCollectingDownload {
  private chunks: Buffer[] = []
  private completedBytes = 0
  private complete = false
  private cancelled = false

  constructor(
    private readonly fileSize: number,
    private readonly mode = 0o644,
    private readonly maxBytes?: number,
  ) {}

  getName(): string { return '' }
  getMode(): number { return this.mode }
  getSize(): number { return this.fileSize }

  async write(buffer: Buffer): Promise<void> {
    if (this.cancelled) return
    this.chunks.push(buffer)
    this.completedBytes += buffer.length
    // ★ 2026-07-25 B8：溢出硬上限（防止远程服务器谎报 size 时整文件进内存 OOM）
    if (this.maxBytes != null && this.completedBytes > this.maxBytes) {
      this.cancelled = true
      throw new Error(`Downloaded data exceeds limit (${this.completedBytes} > ${this.maxBytes})`)
    }
    if (this.fileSize > 0 && this.completedBytes >= this.fileSize) {
      this.complete = true
    }
  }

  close(): void {}
  isComplete(): boolean { return this.complete || this.fileSize === 0 }
  isCancelled(): boolean { return this.cancelled }
  cancel(): void { this.cancelled = true }
  getCompletedBytes(): number { return this.completedBytes }
  increaseProgress(_bytes: number): void {}

  getBuffer(): Buffer {
    // ★ 高危#2修复：拼接前检查总大小，防止大文件OOM
    const totalLen = this.chunks.reduce((sum, c) => sum + c.length, 0)
    if (totalLen > 256 * 1024 * 1024) {
      throw new Error(`getBuffer: total size ${totalLen} exceeds 256MB safety limit`)
    }
    return Buffer.concat(this.chunks)
  }
}

/** ★ 2026-09-26 P0：取远端大小这一小请求的重试次数与间隔。
 *   理由见 `statSizeWithRetry` 注释——一次 stat 超时的代价是「丢掉唯一抗超时的分块通道」。 */
const STAT_FOR_SIZE_ATTEMPTS = 3
const STAT_FOR_SIZE_RETRY_DELAY_MS = 400

/**
 * ★ 2026-09-26 P0：读远端文件大小（带重试），失败返回 -1（未知）。
 *
 * **为什么必须重试（实测日志）**：大小未知会让 `downloadViaChunkedRead()` 返回 `unsupported`
 *   （没有声明大小就无法检出读错位，不敢开 read 级重试），下载被降级到**整文件通道**——
 *   而整文件通道把整个 85MB 交给 russh 的**单个请求**，10s 硬超时下必然失败
 *   （现场日志：`request timed out (retry 1/2), restarting file` ×3 → `giving up`）。
 *   讽刺的是 stat 超时恰恰发生在通道繁忙（＝正在下载大文件）时，于是「越忙越丢分块通道」。
 *
 * stat 是**极小请求**，重试成本远低于丢掉分块通道；且重试会让请求落到通道队列的不同位置，
 * 在大流量间隙里通常能挤进去。
 */
async function statSizeWithRetry(sftpSession: SFTPSessionLike, remotePath: string): Promise<number> {
  // 宿主未暴露 stat：直接认未知，不必空转 3 轮
  if (typeof sftpSession?.stat !== 'function') return -1
  for (let attempt = 1; attempt <= STAT_FOR_SIZE_ATTEMPTS; attempt++) {
    try {
      const st = await sftpSession.stat?.(remotePath)
      const statSize = Number((st as { size?: unknown } | null)?.size)
      if (Number.isFinite(statSize) && statSize >= 0) return statSize
    } catch (e) {
      if (attempt >= STAT_FOR_SIZE_ATTEMPTS) {
        log.warn(`stat failed while resolving remote download size (gave up after ${attempt} attempts):`, remotePath, e)
        break
      }
      log.warn(`stat failed while resolving remote download size (retry ${attempt}/${STAT_FOR_SIZE_ATTEMPTS}):`, remotePath)
      await new Promise(r => setTimeout(r, STAT_FOR_SIZE_RETRY_DELAY_MS))
    }
  }
  return -1
}

async function resolveRemoteDownloadSize(
  sftpSession: SFTPSessionLike,
  remotePath: string,
  listedSize: number,
): Promise<number> {
  if (Number.isFinite(listedSize) && listedSize > 0) return listedSize
  // -1 明确表示未知；不能把 listing 缺失/错误产生的 0 当成空文件。
  return statSizeWithRetry(sftpSession, remotePath)
}

/**
 * ★ 2026-09-21 P1 修复：大小未知（-1）时补完整性校验。
 * 原实现的两处校验都挂着 `resolvedSize >= 0` 前置条件，listing 缺 size 且 stat 也失败时
 * 直接跳过——服务端提前 EOF 的残缺内容会被当成完整文件返回。对「查看」只是显示不全，
 * 但「编辑」拿到残缺内容后保存会覆盖掉远端完整文件，属数据丢失。
 *
 * 策略分两层：
 *  - requireExactSize（编辑类调用）：大小无法确认即拒绝，不给残缺内容进入可回写的路径；
 *  - 其余调用：EOF 后再 stat 一次复核，能拿到 size 就严格比对，拿不到只告警放行。
 */
async function verifyUnknownSizeDownload(
  sftpSession: SFTPSessionLike,
  remotePath: string,
  actualBytes: number,
): Promise<void> {
  const recheck = await resolveRemoteDownloadSize(sftpSession, remotePath, -1)
  if (recheck >= 0 && actualBytes !== recheck) {
    throw new Error(`Download incomplete: expected=${recheck}, actual=${actualBytes} (size resolved after transfer)`)
  }
  if (recheck < 0) {
    log.warn('[download] remote size unverifiable, integrity not guaranteed:', remotePath, 'bytes:', actualBytes)
  }
}

export async function downloadRemoteToBuffer(
  sftpSession: SFTPSessionLike,
  remotePath: string,
  size: number,
  mode = 0o644,
  maxBytes?: number,
  opts?: { requireExactSize?: boolean },
): Promise<Buffer> {
  const resolvedSize = await resolveRemoteDownloadSize(sftpSession, remotePath, size)
  if (resolvedSize === 0) return Buffer.alloc(0)
  if (resolvedSize < 0 && opts?.requireExactSize) {
    throw new Error('REMOTE_SIZE_UNKNOWN')
  }
  const dl = new BufferCollectingDownload(resolvedSize, mode, maxBytes)
  await sftpSession.download(remotePath, dl as any)
  // ★ 2026-08-10：校验完整性——服务器提前结束流时不得静默返回部分内容（查看/编辑会显示残缺文件）
  if (dl.isCancelled()) throw new Error('Download cancelled')
  if (resolvedSize >= 0) {
    if (dl.getCompletedBytes() !== resolvedSize) {
      throw new Error(`Download incomplete: expected=${resolvedSize}, actual=${dl.getCompletedBytes()}`)
    }
  } else {
    await verifyUnknownSizeDownload(sftpSession, remotePath, dl.getCompletedBytes())
  }
  return dl.getBuffer()
}

/**
 * ★ 2026-10-22（Deepseek-V4.1-Flash）：将任意 stableKey（含 @ : / 等非法字符的连接标识 + 路径）
 * 映射为文件系统安全的短目录名。相同 key 必得相同目录，保证「同一文件复用同一临时路径」。
 * 采用 djb2 哈希 → 36 进制，无需引入额外依赖。
 */
function stableDirName(key: string): string {
  let h = 5381
  for (let i = 0; i < key.length; i++) {
    h = ((h << 5) + h + key.charCodeAt(i)) | 0
  }
  return 'k' + (h >>> 0).toString(36)
}

export async function downloadRemoteToTempFile(
  sftpSession: SFTPSessionLike,
  remotePath: string,
  size: number,
  mode = 0o644,
  opts?: { requireExactSize?: boolean; maxBytes?: number; stableKey?: string },
): Promise<string> {
  const baseName = path.basename(remotePath) || 'file'
  // ★ 2026-10-22（Deepseek-V4.1-Flash）：方案 C —— 传入 stableKey 时，临时目录按 key 哈希固定，
  //   使「同一远程文件」的多次编辑复用同一临时路径，避免外部编辑器（VS Code 重开历史 / 最近文件）打开到
  //   上一轮的旧副本、保存到旧路径导致改动永不触发 watch（issue #28 根因之一）。
  //   不传 stableKey ⇒ 仍用随机 UUID（查看器 / 「系统中打开」等一次性场景，无需稳定）。
  const dir = opts?.stableKey
    ? path.join(os.tmpdir(), 'tabby-sftp-plus', 'edit', stableDirName(opts.stableKey))
    : path.join(os.tmpdir(), 'tabby-sftp-plus', randomUUID())
  await fsPromises.mkdir(dir, { recursive: true })
  const localPath = path.join(dir, baseName)

  try {
    const resolvedSize = await resolveRemoteDownloadSize(sftpSession, remotePath, size)
    if (resolvedSize === 0) {
      const fd = await fsPromises.open(localPath, 'w')
      await fd.close()
      return localPath
    }
    // ★ 2026-09-21 P1 修复：编辑类调用在大小无法确认时直接拒绝（详见 verifyUnknownSizeDownload）
    if (resolvedSize < 0 && opts?.requireExactSize) {
      throw new Error('REMOTE_SIZE_UNKNOWN')
    }
    // ★ 2026-09-21 P2 修复：上限用实际 stat 出来的 size 复核——调用方的前置检查依赖
    //   listing 的 size，listing 为 0 或谎报时超大文件会被放进来读满内存
    if (opts?.maxBytes != null && resolvedSize > opts.maxBytes) {
      throw new Error('FILE_TOO_LARGE')
    }

    const dl = new LocalPathFileDownload(localPath, mode, resolvedSize)
    try {
      await sftpSession.download(remotePath, dl as any)
      if (dl.isCancelled()) throw new Error('Download cancelled')
      const actualSize = (await fsPromises.stat(localPath)).size
      if (resolvedSize >= 0) {
        if (actualSize !== resolvedSize) {
          throw new Error(`Download incomplete: expected=${resolvedSize}, actual=${actualSize}`)
        }
      } else {
        await verifyUnknownSizeDownload(sftpSession, remotePath, actualSize)
      }
      await dl._markComplete()
    } finally {
      await dl.close()
    }
    return localPath
  } catch (err) {
    // ★ 2026-07-25 B10：下载失败清理临时目录，避免残留
    try { await fsPromises.rm(dir, { recursive: true, force: true }) } catch { /* ignore */ }
    throw err
  }
}

export async function writeTextToFile(filePath: string, text: string, encoding: BufferEncoding = 'utf8'): Promise<void> {
  await fsPromises.writeFile(filePath, text, encoding)
}

export async function readTextFromFile(filePath: string): Promise<string> {
  return fsPromises.readFile(filePath, 'utf8')
}

export async function writeBufferToTemp(buf: Buffer, fileName: string): Promise<string> {
  const baseName = path.basename(fileName) || 'file'
  const dir = path.join(os.tmpdir(), 'tabby-sftp-plus', randomUUID())
  await fsPromises.mkdir(dir, { recursive: true })
  const localPath = path.join(dir, baseName)
  try {
    await fsPromises.writeFile(localPath, buf)
    return localPath
  } catch (err) {
    // ★ 2026-07-25 B10：写入失败清理临时目录，避免残留
    try { await fsPromises.rm(dir, { recursive: true, force: true }) } catch { /* ignore */ }
    throw err
  }
}

export async function readLocalFileToBuffer(localPath: string, maxBytes?: number): Promise<Buffer> {
  if (maxBytes != null) {
    const st = await fsPromises.stat(localPath)
    if (st.size > maxBytes) {
      throw new Error('FILE_TOO_LARGE')
    }
  }
  return fsPromises.readFile(localPath)
}

export async function removeTempFile(filePath: string): Promise<void> {
  try {
    const dir = path.dirname(filePath)
    await fsPromises.unlink(filePath)
    const remaining = await fsPromises.readdir(dir)
    if (remaining.length === 0) {
      await fsPromises.rmdir(dir)
    }
  } catch {
    try {
      if (fs.existsSync(filePath)) await fsPromises.unlink(filePath)
    } catch { /* ignore */ }
  }
}

/**
 * 本地文件传输适配器
 * 功能描述：实现 tabby-core 的 FileUpload/FileDownload 接口，用于本地文件传输
 *           支持暂停/继续 + 断点续传
 * 创建人：DD1024z + Claude
 * 创建时间：2026-06-21
 * 修改人：DD1024z + Deepseek-V4-Flash
 * 修改时间：2026-06-25 — 添加暂停/继续/断点续传支持
 */

export class LocalPathFileUpload {
  private fd: FileHandle | null = null
  private position = 0
  private completedBytes = 0
  private cancelled = false
  private complete = false
  private paused = false
  /** ★ 2026-08-15 修复 #1：上传失败标记（与 LocalPathFileDownload 对称），
   *  续传流错误时由外部调用 _markFailed()，避免 UI 僵尸态 */
  private failed = false
  /**
   * ★ 2026-09-25 P0：远端上报的失败原因（Tabby FileTransfer 契约要求实现 setStatus/getStatus）。
   *   见 setStatus() 上方注释：不实现它会**把真实错误顶掉**成
   *   "transfer.setStatus is not a function"。空串表示「远端未上报错误」。
   */
  private status = ''
  /** 是否从指定偏移量恢复（续传模式） */
  private resumeMode = false

  constructor(private filePath: string, resumeOffset?: number) {
    if (resumeOffset !== undefined && resumeOffset > 0) {
      this.position = resumeOffset
      this.completedBytes = resumeOffset
      this.completedBytesForProgress = resumeOffset
      this.resumeMode = true
    }
    // 空文件的 complete 标记已移至 read() 中异步处理（构造函数无法使用 async）
  }

  getName(): string {
    return path.basename(this.filePath)
  }

  getMode(): number {
    return 0o644
  }

  /**
   * ★ 2026-09-21 P1 修复：stat 失败原返回 0，与「真的是空文件」不可区分——
   * PanelTransferRuntime.trackTransfer 对 sz===0 会立刻写成功日志并 return，
   * 既不登记传输条目也不启动进度 tick，而真实上传仍在后台跑（trackTransfer 是
   * fire-and-forget 调用的）：结果是日志显示成功、列表里没有条目、用户无法取消。
   * 改为 -1 表示「大小未知」，与 resolveRemoteDownloadSize 的既有约定一致。
   */
  async getSize(): Promise<number> {
    try {
      return (await fs.promises.stat(this.filePath)).size
    } catch (e) {
      log.warn('[upload] stat failed, size unknown:', this.filePath, e)
      return -1
    }
  }

  async read(): Promise<Buffer> {
    // ★ 2026-07-25 B11：取消时必须抛错中断，绝不能返回空 Buffer——
    //   tabby-ssh 的 upload() 把"空块"当作正常传输完成：会先 unlink 远端原文件，
    //   再把半截的 `路径.tabby-upload` 临时文件 rename 成原始名称，
    //   导致"暂停/取消上传后，远端出现未传完的假文件（且原文件被删）"。
    //   抛错则走其 catch 分支：unlink 远端临时文件、保留原文件，行为正确。
    if (this.cancelled) {
      markUserAbort(this)
      throw new Error('Transfer cancelled')
    }
    // ★ 2026-10-13 P1 修复：暂停同样必须抛错——与 LocalPathFileDownload.write() 的
    //   paused 分支（下方约 588 行）对称。新版 Tabby（russh）的 SFTPSession 无
    //   createWriteStream，上传全走 session.upload() 标准 API，该分支下 pause()
    //   只置 paused 标记、read() 原先不检查 ⇒ 上传继续到完成（暂停空转），
    //   且目录内该文件随后被父级记失败。抛错走 upload() 的 catch：unlink 远端
    //   临时文件、保留原文件，与取消路径同款，行为安全。
    if (this.paused) {
      markUserAbort(this)
      throw new Error('Transfer paused')
    }
    if (this.fd === null) {
      this.fd = await fs.promises.open(this.filePath, 'r')
      // 续传模式：seek 到已上传的位置
      if (this.resumeMode && this.position > 0) {
        try {
          await this.fd.read(Buffer.alloc(0), 0, 0, this.position)
        } catch (e) {
          await this.close()
          throw e
        }
      }
    }
    // ★ 2026-08-10 提速：读块 256KB → 1MB。新版 Tabby（russh）的 upload() 循环每块 await writeAll，
    //   而 russh-sftp 的 write_all 内部已流水线化（最多 8 个 WRITE 请求在途，不等单块 ACK），
    //   更大读块 → 更少 JS↔napi 往返与磁盘读系统调用，单文件上传吞吐接近 electerm（fastPut 64×32KB≈2MB 在途）
    const buf = Buffer.alloc(1024 * 1024)
    const { bytesRead } = await this.fd.read(buf, 0, buf.length, this.position)
    if (bytesRead === 0) {
      this.complete = true
      return Buffer.alloc(0)
    }
    this.position += bytesRead
    this.completedBytes += bytesRead
    this.increaseProgress(bytesRead)
    // ★ 2026-09-26 P0：上传方向同样打点——心跳据此判定「通道是否真的在搬数据」
    markTransferProgress()
    // ★ 低危#42修复：使用slice替代subarray，避免subarray视图长期持有底层1MB buffer
    return buf.slice(0, bytesRead)
  }

  async close(): Promise<void> {
    if (this.fd !== null) {
      try {
        await this.fd.close()
      } catch {
        // ignore
      }
      this.fd = null
    }
  }

  isComplete(): boolean {
    return this.complete
  }

  isCancelled(): boolean {
    return this.cancelled
  }

  isPaused(): boolean {
    return this.paused
  }

  async cancel(): Promise<void> {
    this.cancelled = true
    await this.close()
  }

  /** 暂停传输，返回当前已**写入远端**的字节偏移量（用于后续续传） */
  async pause(): Promise<number> {
    // ★ 2026-07-25 B18：暂停不再 close fd。否则若此刻 read() 正在 fd.read()，
    //   fd 被关会抛 EBADF，被 uploadViaRawToTemp 的 readNext.catch 误判为错误，
    //   进而删掉半截 .tabby-upload 临时文件并 reject——与"暂停保留供续传"预期相反。
    //   保留 fd 直到传输结束（finish/取消/error 分支统一 close）；续传用新实例会重开 fd。
    this.paused = true
    // ★ 2026-11-24：续传偏移必须取「已交给写流」的量。旧实现返回 completedBytes（本地已读）：
    //   暂停分支在 write 之前，最后一块 1MB 可能**读了但没写**，按已读偏移续传会跳过它 ⇒
    //   远端文件缺一块。写侧游标启用后取两者的较小值，偏移与远端真实长度一致。
    return this.writeCursor >= 0 ? Math.min(this.completedBytes, this.writeCursor) : this.completedBytes
  }

  /** 获取当前读取位置（用于续传恢复） */
  getPosition(): number {
    return this.position
  }

  /** ★ 2026-08-15 修复 #1：上传失败检测（与 LocalPathFileDownload 对称） */
  isFailed(): boolean {
    return this.failed
  }

  getStatus(): string {
    return this.status
  }

  /**
   * ★ 2026-09-25 P0：Tabby 的 FileTransfer 基类（tabby-core api/platform.ts 第 57 行）带
   *   setStatus/getStatus，本插件早期的 transfer 对象是**鸭子类型**、没继承它，于是：
   *
   *   tabby-ssh 的 SFTPSession.upload()（src/session/sftp.ts 第 129-133 行）在 catch 里依次执行
   *     transfer.setStatus(e.message) → transfer.cancel() → throw e
   *
   *   ① 缺 setStatus：第 1 步自身抛 TypeError，把**真实错误顶掉**——现场只剩
   *      "transfer.setStatus is not a function"，`throw e` 永不执行；
   *   ② 补上 setStatus：第 2 步 cancel() 会执行，使本文件 catch 里的 isCancelled() 分支
   *      抢先命中，真实错误又被当成「用户取消」静默吞掉。
   *
   *   因此这里两件事一起做：记下原因字符串，并把 failed 置位作为「远端确实报错」的标记，
   *   调用方 catch 必须**优先**读 isFailed()/getStatus()，再判 paused/cancelled。
   */
  setStatus(status: string): void {
    this.status = String(status ?? '')
    if (this.status) {
      this.failed = true
      log.error('[transfer] remote reported failure (upload):', this.filePath, this.status)
    }
  }

  /** 外部标记传输失败（raw stream 写错误等）；UI 定时器据此记为失败并移除，避免误报成功或挂死 */
  async _markFailed(): Promise<void> {
    this.failed = true
    await this.close()
  }

  // 进度跟踪（兼容 tabby-core FileTransfer）
  private completedBytesForProgress = 0
  /**
   * ★ 2026-11-24（用户：「每个任务都显示 2.5MB/s？合计 17.3MB/s，这台服务器不可能有这个吞吐；
   *   而且并发数加一条、合计就再涨一份」）：raw 写流通道的「**已交给写流**」字节游标。
   *   -1 = 未启用（标准 upload() 通道仍走读侧口径，行为不变）。
   *
   *   为什么必须加：`read()` 一读到本地数据就 increaseProgress，而 raw 写流未 drain 时
   *   用户态缓冲里可能压着大量尚未发出的数据 ⇒ 「读进度」无限领先于真实发送量。
   *   面板的单条速度、合计速度、百分比全部取自 getCompletedBytes，于是 N 条并发流
   *   各自都报出虚高速度，合计随并发数线性膨胀。
   *   启用后 getCompletedBytes 取「读侧」与「已交出」的较小值：进度再也不会超过
   *   真正交给写流的字节（配合 uploadViaRawToTemp 的 drain 门控，领先量收敛到
   *   写流 highWaterMark 之内）。
   */
  private writeCursor = -1

  /** 启用写侧游标（raw 通道专用）。以当前进度为起点 —— 续传偏移（resumeOffset）不会丢 */
  enableWriteCursor(): void {
    if (this.writeCursor < 0) this.writeCursor = this.completedBytesForProgress
  }

  /** 记录「本块已交给写流」；只在 enableWriteCursor() 之后生效 */
  noteBytesHandedToStream(bytes: number): void {
    if (this.writeCursor >= 0) this.writeCursor += bytes
  }

  increaseProgress(bytes: number): void {
    this.completedBytesForProgress += bytes
  }

  getCompletedBytes(): number {
    // 未启用（标准 upload() 通道）：保持原口径
    if (this.writeCursor < 0) return this.completedBytesForProgress
    return Math.min(this.completedBytesForProgress, this.writeCursor)
  }
}

/** ★ 2026-09-25 P2-1 修复：大小未知（fileSize=-1，stat 失败）时的绝对上限。
 *   此时没有「声明大小」可依据，异常/恶意服务器可无界推送写满磁盘；
 *   给一个宽松但有限的上限兜底（正常文件 stat 极少失败，误伤概率极低）。命中即抛错中断。
 * @修改人：DD1024z + Deepseek-V4.1-Flash @修改时间：2026-09-25 */
const UNKNOWN_SIZE_HARD_CAP_BYTES = 64 * 1024 * 1024 * 1024

export class LocalPathFileDownload {
  private fd: FileHandle | null = null
  private completedBytes = 0
  private completedBytesForProgress = 0
  private cancelled = false
  private complete = false
  private paused = false
  private failed = false
  /** ★ 2026-09-25 P0：远端上报的失败原因（Tabby FileTransfer 契约），空串=未上报。见 setStatus() */
  private status = ''
  private resumeOffset = 0

  constructor(
    readonly targetPath: string,
    private mode: number,
    private fileSize: number,
    resumeOffset?: number,
  ) {
    this.resumeOffset = resumeOffset ?? 0
    this.completedBytes = this.resumeOffset
    this.completedBytesForProgress = this.resumeOffset
    // ★ 2026-09-21：fileSize 传 -1 表示「大小未知」（stat 失败的下载）——
    //   不得在构造/写入时判定完成，由下载结束的收尾路径显式 _markComplete/_markFailed
    // 如果续传偏移量等于文件总大小，则标记为已完成
    if (this.fileSize > 0 && this.resumeOffset >= this.fileSize) {
      this.complete = true
    }
    // 空文件直接标记为已完成（-1 未知大小不在此列）
    if (this.fileSize === 0) {
      this.complete = true
    }
  }

  getName(): string {
    return path.basename(this.targetPath)
  }

  getMode(): number {
    return this.mode
  }

  getSize(): number {
    return this.fileSize
  }

  /** ★ 2026-11-25 issue #31：已写字节数（含续传偏移）— 分块通道据此裁掉增长中的多余内容 */
  getWrittenBytes(): number {
    return this.completedBytes
  }

  async write(buffer: Buffer): Promise<void> {
    // ★ 2026-07-25：B6 修复——取消时主动抛错中断底层 SFTP 下载流，
    //   否则流会持续回调 write()（空写），完成后在 _doDownload 中仍触发 rename 落盘，
    //   导致"已取消/面板已销毁"却得到文件。
    // ★ 2026-08-10：暂停同样必须抛错——pause() 关闭 fd 后，在途 chunk 若见 fd=null
    //   会以 'w' 重新打开（首次下载 resumeOffset=0）截断已下载部分 → 稀疏损坏文件，
    //   续传后仅大小校验通过即被 rename 成目标。必须先于 cancelled 检查（cancel 紧跟 pause）。
    if (this.paused) {
      markUserAbort(this)
      throw new Error('Transfer paused')
    }
    if (this.cancelled) {
      markUserAbort(this)
      throw new Error('Transfer cancelled')
    }
    if (this.fd === null) {
      // 确保目录存在
      const dir = path.dirname(this.targetPath)
      try {
        await fs.promises.mkdir(dir, { recursive: true })
      } catch {
        // ignore - directory may already exist
      }
      // 续传或已部分写入后重开 fd 时用 r+（不截断）接续，避免 'w' 截断已有内容
      const resumeAt = this.resumeOffset > 0 ? this.resumeOffset : this.completedBytes
      const flags = resumeAt > 0 ? 'r+' : 'w'
      this.fd = await fs.promises.open(this.targetPath, flags)
      if (resumeAt > 0) {
        // ★ 2026-09-20 P0-3 审计修复：校验 .tmp 实际大小与续传偏移一致，
        //   防止磁盘满/截断后 resumeAt > 实际大小 → write 空 buffer 创建稀疏区域 → 文件含未初始化数据
        try {
          const actualStat = await fs.promises.stat(this.targetPath)
          if (actualStat.size < resumeAt) {
            log.warn(`Resume offset mismatch: .tmp actual=${actualStat.size} < resumeAt=${resumeAt}, truncating to actual`)
            await this.fd.truncate(actualStat.size)
            this.completedBytes = actualStat.size
            this.completedBytesForProgress = actualStat.size
          } else if (actualStat.size > resumeAt) {
            // .tmp 比预期大（如上次写入后未更新 offset），truncate 到正确位置
            await this.fd.truncate(resumeAt)
          }
        } catch {
          // stat 失败则按原逻辑 truncate
          try { await this.fd.truncate(resumeAt) } catch { /* ignore */ }
        }
      }
    }
    await this.fd.write(buffer, 0, buffer.length, this.completedBytes)
    this.completedBytes += buffer.length
    this.increaseProgress(buffer.length)
    // ★ 2026-09-26 P0：下载方向打点。分块通道与整文件通道都经此处落盘，
    //   是「通道确实在搬运数据」最权威的证据来源（心跳据此放弃误判死亡）。
    markTransferProgress()
    // ★ 2026-08-26：硬上限——超过声明 fileSize 时拒绝继续写（防谎报更小 size）
    if (this.fileSize > 0 && this.completedBytes > this.fileSize) {
      throw new Error(`Download exceeded declared size: wrote=${this.completedBytes} declared=${this.fileSize}`)
    }
    // ★ 2026-09-25 P2-1 修复：大小未知（-1，stat 失败）时没有声明大小可依据 →
    //   加绝对上限，防止异常/恶意服务器无界推送把磁盘写满
    if (this.fileSize < 0 && this.completedBytes > UNKNOWN_SIZE_HARD_CAP_BYTES) {
      throw new Error(`Unknown-size download exceeded hard cap: wrote=${this.completedBytes} cap=${UNKNOWN_SIZE_HARD_CAP_BYTES}`)
    }
    // 检查是否已写完（★ 2026-09-21：fileSize=-1 未知大小不参与完成判定，等收尾路径显式标记）
    if (this.fileSize >= 0 && this.completedBytes >= this.fileSize) {
      this.complete = true
    }
  }

  async close(): Promise<void> {
    if (this.fd !== null) {
      try {
        await this.fd.close()
      } catch {
        // ignore
      }
      this.fd = null
    }
  }

  isComplete(): boolean {
    return this.complete
  }

  isCancelled(): boolean {
    return this.cancelled
  }

  isPaused(): boolean {
    return this.paused
  }

  isFailed(): boolean {
    return this.failed
  }

  getStatus(): string {
    return this.status
  }

  /**
   * ★ 2026-09-25 P0：**这是本轮下载失败一直定位不到的原因**。
   *   Tabby 的 FileTransfer 基类（tabby-core api/platform.ts 第 57 行）带 setStatus/getStatus，
   *   而本插件早期的 transfer 对象是鸭子类型、未继承它。tabby-ssh 的
   *   SFTPSession.download()（resources/builtin-plugins/tabby-ssh/src/session/sftp.ts 第 150-153 行）：
   *
   *     } catch (e) {
   *         transfer.setStatus(e instanceof Error ? e.message : String(e))  // ← 缺此方法即 TypeError
   *         transfer.cancel()                                              // ← 置 cancelled
   *         throw e
   *     }
   *
   *   ① 缺 setStatus：第 1 步自身抛 TypeError → **真实错误被顶掉**（日志里只剩
   *      "Download failed (raw): <path> :: transfer.setStatus is not a function"），`throw e` 永不执行；
   *   ② 只补 setStatus 还不够：第 2 步 cancel() 会执行，本文件 catch 的 isCancelled() 分支
   *      会把真实错误当成「用户取消」静默吞掉（只 unlink 临时文件）。
   *
   *   故此处同时置 failed=true 作为「远端确实报错」标记，调用方 catch 必须**优先**判它。
   */
  setStatus(status: string): void {
    this.status = String(status ?? '')
    if (this.status) {
      this.failed = true
      log.error('[transfer] remote reported failure (download):', this.targetPath, this.status)
    }
  }

  /** 外部标记传输失败（raw stream 读错误等）；UI 定时器据此记为失败并移除，避免误报成功或挂死 */
  async _markFailed(): Promise<void> {
    this.failed = true
    await this.close()
  }

  /**
   * ★ 2026-09-25 P0：清掉 Tabby `SFTPSession.download()` 失败路径顺手置上的标记。
   *   其 catch 会依次 `transfer.setStatus(原因)` → `transfer.cancel()`（置 cancelled + 关 fd），
   *   这些都不是用户操作；不清掉的话后续 write() 会以 'Transfer cancelled' 直接抛错。
   *   （fd 已被关也没关系——`write()` 见 fd=null 会自动重开并按 completedBytes 校准。）
   */
  _clearTransferFailureMarks(): void {
    this.cancelled = false
    this.paused = false
    this.failed = false
    this.status = ''
  }

  /**
   * ★ 2026-09-25 P0：超时后**整文件重试**前归零进度。
   *   复用同一 dl 对象（同一进度条目、同一 cancelRef/onTransfer 登记），避免重复条目；
   *   fd 已被上面的 cancel() 关闭，重试时 `write()` 会以 'w' 重新创建 .tmp。
   */
  _resetForFullRetry(): void {
    this._clearTransferFailureMarks()
    this.complete = false
    this.completedBytes = 0
    this.completedBytesForProgress = 0
  }

  async cancel(): Promise<void> {
    this.cancelled = true
    await this.close()
  }

  /** 暂停传输，返回当前已写入的字节数（用于后续续传） */
  async pause(): Promise<number> {
    this.paused = true
    // ★ 2026-07-24：暂停前 flush OS 缓冲 + 同步磁盘，避免续传偏移量 > 实际磁盘字节
    if (this.fd) {
      try { await this.fd.sync?.() } catch { /* ignore */ }
    }
    await this.close()
    return this.completedBytes
  }

  /** 获取续传偏移量 */
  getResumeOffset(): number {
    return this.resumeOffset
  }

  /** 外部标记传输完成（用于原始 SFTP stream 续传下载） */
  async _markComplete(): Promise<void> {
    this.complete = true
    await this.close()
  }

  increaseProgress(bytes: number): void {
    this.completedBytesForProgress += bytes
  }

  getCompletedBytes(): number {
    return this.completedBytesForProgress
  }
}

// ─── 字节级上传/下载（原 floating-panel._doUpload/_doDownload 收敛至此） ───

/**
 * ★ 2026-07-30 B14：重命名临时文件为目标路径，兼容"rename 不自动覆盖已存在目标"的 SFTP 服务端。
 * 现象：覆盖上传时把 `x.tabby-upload` rename 成已存在的 `x`，OpenSSH 会直接覆盖，
 *       但部分服务端（某些 NAS / 云 SFTP 网关 / ProFTPD mod_sftp 等）的 SSH_FXP_RENAME
 *       遇到已存在目标会失败 → 上传报"失败"。这里先尝试直接 rename（覆盖语义），
 *       失败后再尝试"删已存在目标 → 重试 rename"，使覆盖上传在所有服务端都能成功。
 * 安全：仅在首次 rename 失败时才 unlink 目标；若 unlink 本身失败（目标本就不存在/无权限）
 *       则保留原始 rename 错误抛出，绝不误删用户文件。
 */
async function renameWithOverwrite(rawSftp: any, tempPath: string, remotePath: string): Promise<void> {
  try {
    await rawSftp.rename(tempPath, remotePath)
    return
  } catch (renameErr) {
    // ★ 2026-08-26 M6：先把原文件挪到 backup，再把临时文件 rename 为目标；失败可回滚
    if (typeof rawSftp.rename !== 'function') throw renameErr
    if (typeof rawSftp.stat === 'function') {
      try { await rawSftp.stat(remotePath) } catch { throw renameErr } // 目标不存在 → 保留原始错误
    }
    // ★ 高危#4修复：使用randomUUID替代Date.now，避免并发上传同一文件时backup文件名冲突
    const backup = remotePath + `.sftp-plus-bak-${randomUUID()}`
    let backedUp = false
    try {
      await rawSftp.rename(remotePath, backup)
      backedUp = true
      await rawSftp.rename(tempPath, remotePath)
      if (typeof rawSftp.unlink === 'function') {
        try { await rawSftp.unlink(backup) } catch { /* 留下 backup 总比丢数据好 */ }
      }
    } catch (e2) {
      if (backedUp) {
        try { await rawSftp.rename(backup, remotePath) } catch { /* 无法恢复 */ }
      }
      throw e2
    }
  }
}


/**
 * ★ 2026-10-09：实现已迁到 transfer-types.ts（工具层，供 conflict.ts 等复用），此处改为转发，
 *   保持既有 `import { errText } from './transfer-adapters'` 的外部调用点全部可用（不破坏导出面）。
 *   语义不变：把 Error 压成「code + message」文本——
 *   Tabby 的文件日志（log.txt）只写出第一个字符串参数——`log.error('X', path, e)` 里的
 *   path 与 e 会被整体丢弃，导致线上传输失败**完全无法定位**。故所有失败日志改为
 *   把详情内联进首参字符串，用本函数拼装。
 */
import { errText } from './transfer-types'
export { errText }

export interface TransferCancelRef {
  current: any
  /** ★ 2026-08-26 H2：目录并发时登记全部在途子传输，取消时广播 */
  active?: Set<any>
}

function registerCancelRef(ref: TransferCancelRef | null | undefined, transfer: any): void {
  if (!ref) return
  ref.current = transfer
  if (!ref.active) ref.active = new Set()
  ref.active.add(transfer)
}

function unregisterCancelRef(ref: TransferCancelRef | null | undefined, transfer: any): void {
  if (!ref) return
  ref.active?.delete(transfer)
  if (ref.current === transfer) ref.current = null
}

/**
 * ★ 2026-10-13 P2：用户主动取消 / 暂停的**显式标记**（由抛出方自己置位）。
 *   此前判定「是否用户主动中止」是对宿主转述的 status 文案做正则 /cancel|pause/i
 *   ——属于从文案反推意图，两个方向都会错：
 *   ① status 由宿主 `setStatus(e.message)` 写入，除我们自己的 'Transfer cancelled'/
 *      'Transfer paused' 外也可能是远端/底层错误原文，含 cancel 字样时真实错误被
 *      误判成「用户取消」而静默吞掉、不报错；
 *   ② 文案一旦被改写（含 Tabby 侧本地化包装）正则即失配，真的取消反而被记失败并弹
 *      错误通知（用户视角：我点了取消，却弹了个传输失败）。
 *   现在由 read()/write() 抛出前自行置位，判定只认标记，文案降级为兜底。
 */
export function markUserAbort(t: unknown): void {
  try { if (t) (t as { __sftpPlusUserAbort?: boolean }).__sftpPlusUserAbort = true } catch { /* 不可写则忽略 */ }
}

/** 配合 {@link markUserAbort}：读取用户主动中止标记 */
export function hasUserAbortMark(t: unknown): boolean {
  try { return (t as { __sftpPlusUserAbort?: boolean } | null | undefined)?.__sftpPlusUserAbort === true } catch { return false }
}

/**
 * 取消 TransferCancelRef 上登记的全部在途传输。
 * 注：cancel() 内部先同步置 cancelled 再 await close()，所以「停止写入」在调用瞬间即生效，
 * 无需 await；但 cancel() 是 async，返回的 Promise 若 reject 是 try/catch 抓不到的
 * （catch 只能捕获同步抛出），会变成 unhandled rejection。
 * ★ 2026-09-21 P2 修复：显式挂 .catch() 吞掉清理阶段的失败。
 */
export function cancelAllInFlight(ref: TransferCancelRef | null | undefined): void {
  if (!ref) return
  const list = ref.active ? [...ref.active] : (ref.current ? [ref.current] : [])
  for (const t of list) {
    try {
      const r = typeof t?.cancel === 'function' ? t.cancel()
        : typeof t?.destroy === 'function' ? t.destroy()
        : undefined
      void Promise.resolve(r).catch((e: unknown) => log.warn('cancelAllInFlight: cancel failed', e))
    } catch (e) { log.warn('cancelAllInFlight: cancel threw', e) }
  }
  ref.current = null
  ref.active?.clear()
}

export type TrackTransferFn = (
  t: LocalPathFileUpload | LocalPathFileDownload,
  direction: 'upload' | 'download',
  remotePath: string,
  localPath: string,
  logOperation?: 'upload' | 'download' | 'edit-upload' | 'edit-download',
) => void

export interface ByteTransferContext {
  session: SFTPSessionLike
  /** 并发同名下载守卫（B3） */
  activeDownloadTargets: Set<string>
  /** ★ 2026-09-21 P1：并发同名上传守卫——两个并发上传写同一 .tabby-upload 会交叉损坏内容 */
  activeUploadTargets?: Set<string>
  /** 文件夹传输取消时中断当前子文件（B1） */
  cancelRef?: TransferCancelRef | null
  trackTransfer?: TrackTransferFn
  onUploadError?: (remotePath: string, localPath: string, err: unknown) => void
  onDownloadError?: (remotePath: string, err: unknown) => void
  /**
   * ★ 2026-11-24：分块间让路（传输/浏览优先级）。返回本块写/读之前要等待的毫秒数，
   *   0/未提供 = 不让路（「传输优先」，与升级前一致）。
   *   机理：SFTP 浏览请求与传输数据共用同一条 SSH 通道，大块数据写满发送队列后，
   *   readdir/stat 只能排在后面 —— 每块之间主动休息几毫秒，浏览请求才能插队进来。
   */
  browsePace?: () => number
}

export interface UploadByteOptions {
  /** 是否走 UI 进度/传输日志 */
  track?: boolean
  logOperation?: 'upload' | 'edit-upload'
  /** 暴露 transfer 引用供 cancelRef */
  exposeCancel?: boolean
  /** ★ 2026-10-13 P1 修复：传输对象创建后回调（与 DownloadByteOptions.onTransfer 对称）——
   *  目录上传的行级实时进度靠面板轮询 up.getCompletedBytes()，需要先拿到引用 */
  onTransfer?: (up: LocalPathFileUpload) => void
}

export interface DownloadByteOptions {
  track?: boolean
  logOperation?: 'download' | 'edit-download'
  exposeCancel?: boolean
  /** 传输对象创建后回调（拖拽预缓存等需独立持有 cancel 引用时使用） */
  onTransfer?: (dl: LocalPathFileDownload) => void
  /** ★ 2026-09-26：外部中止信号（tar 打包通道的 shouldAbort）——分块通道每块检查一次，
   *   命中即刻收手，不必等到下一次整文件超时才察觉用户已取消 */
  shouldAbort?: () => boolean
}

/** 上传本地文件到远程路径（不含冲突检测） */
/**
 * ★ 2026-07-25 B13：以 raw stream 把本地文件写到 `remotePath.tabby-upload` 临时文件，
 *   全部写完后再 rename 成原始名。相比 tabby-ssh 的 upload()：
 *   - 暂停（paused，非 cancelled）：只结束流、保留临时文件，供续传；
 *   - 取消（cancelled）：销毁流并删除临时文件，远端原文件始终保留；
 *   - 续传：以 r+ flag 从远端临时文件实际大小处接写，实现真正的断点续传。
 *   这样上传与下载语义一致：暂停保留半截、取消才删除。
 */
export async function uploadViaRawToTemp(
  rawSftp: any,
  remotePath: string,
  up: LocalPathFileUpload,
  offset: number,
  /** ★ 2026-11-24：每块写前让路毫秒数（浏览优先/智能模式），0/缺省 = 不让路 */
  pace?: () => number,
): Promise<void> {
  const tempPath = remotePath + '.tabby-upload'
  // ★ 2026-11-24：启用写侧进度游标（getCompletedBytes 取「读侧 / 已交出」的较小值）
  up.enableWriteCursor()
  const writeStream = rawSftp.createWriteStream(tempPath, {
    flags: offset > 0 ? 'r+' : 'w',
    start: offset,
  })
  const safeUnlinkTemp = () => { try { rawSftp.unlink(tempPath).catch(() => null) } catch { /* ignore */ } }
  return new Promise<void>((resolve, reject) => {
    const cleanupListeners = () => { try { writeStream.removeAllListeners() } catch { /* ignore */ } }
    writeStream.on('finish', () => {
      // ★ 2026-10-13 P2 修复：原分支把 paused 与 cancelled 一视同仁地「不改名、不删除」→
      //   若取消发生在 writeStream.end() 之后、'finish' 之前（大文件最后一块写完的窗口），
      //   流已结束、没有 error 事件、readNext 的取消分支也早已退出，于是既没 rename 也没
      //   safeUnlinkTemp —— 远端留下一个**完整大小**的 `xxx.tabby-upload` 孤儿，
      //   且因为大小与源文件一致，用户很容易误以为上传成功了。
      //   现在区分：暂停保留临时文件供续传（原行为），取消则删除。
      if (up.isCancelled?.() && !up.isPaused()) {
        safeUnlinkTemp()
        up.close().catch(() => {})
        cleanupListeners()
        resolve()
        return
      }
      // 暂停：保留临时文件供续传，不改名
      if (up.isPaused()) { up.close().catch(() => {}); cleanupListeners(); resolve(); return }
      // ★ 2026-07-30 B14：用 renameWithOverwrite 兼容不覆盖已存在目标的服务端（覆盖上传）
      renameWithOverwrite(rawSftp, tempPath, remotePath)
        .then(() => { up.close().catch(() => {}); cleanupListeners(); resolve() })
        .catch((e: unknown) => { safeUnlinkTemp(); up.close().catch(() => {}); cleanupListeners(); reject(e) })
    })
    writeStream.on('error', (err: Error) => {
      if (!up.isCancelled?.()) log.error('Raw upload stream error', err)
      safeUnlinkTemp()
      up.close().catch(() => {})
      cleanupListeners()
      reject(err)
    })
    /**
     * ★ 2026-11-24（用户：「每个任务 2.5MB/s、合计 17.3MB/s，这台服务器不可能有这个吞吐；
     *   而且并发数加一条，合计就再涨一份」）：写一块，并按**背压**决定何时读下一块。
     *
     * 旧写法 `writeStream.write(buf, () => readNext())` 只认 cb：写流在数据进入用户态
     * **缓冲**时就可能回调（不等对端 ACK / socket flush），于是 read() 能一路跑到文件尾，
     * 而「读到的字节」正是面板单条/合计速度的唯一来源（getCompletedBytes）⇒ 每条流都
     * 报出远高于真实发送量的速度，N 条相加就随并发数线性膨胀。
     * 现在：write() 返回 false（内部缓冲已超 highWaterMark）时**必须等 drain** 再读下一块，
     * 返回 true 时才继续 —— 读进度最多领先一个 highWaterMark，跟着真实发送节奏走。
     */
    const writeAndContinue = (buf: Buffer) => {
      let continued = false
      const continueRead = () => {
        if (continued) return
        continued = true
        readNext()
      }
      let accepted: boolean
      try {
        // ⚠ 不传 cb：cb 在部分实现里「数据入队即回调」，正是虚高的根源（见上）。
        //   只认返回值：true = 未超 highWaterMark，可直接读下一块；false = 必须等 drain。
        accepted = writeStream.write(buf)
      } catch {
        // 已结束的流：后续由 error/finish 事件收口
        return
      }
      // 本块已交给写流（进度游标；见 LocalPathFileUpload.writeCursor 注释）
      up.noteBytesHandedToStream(buf.length)
      if (accepted) {
        continueRead()
      } else {
        // 兜底：极少数实现可能不 emit drain —— 不能让传输永久卡在这一块
        const guard = setTimeout(continueRead, 30000)
        writeStream.once('drain', () => { clearTimeout(guard); continueRead() })
      }
    }
    const readNext = () => {
      up.read().then((buf) => {
        // 取消（非暂停）：销毁流 + 删除临时文件
        if (up.isCancelled?.() && !up.isPaused()) {
          try { writeStream.destroy() } catch { /* ignore */ }
          safeUnlinkTemp()
          up.close().catch(() => {})
          resolve()
          return
        }
        // 暂停：结束流，保留临时文件（finish 中不再改名）
        if (up.isPaused()) {
          writeStream.end()
          up.close().catch(() => {})
          return
        }
        if (buf.length === 0) { writeStream.end(); return }
        // ★ 2026-11-24：块间让路——浏览优先/智能模式下给 readdir/stat 插队的机会；
        //   定时器期间的暂停/取消由下一轮 readNext 开头的判定兵接（流不会多写一块）
        const waitMs = pace?.() ?? 0
        if (waitMs > 0) {
          setTimeout(() => writeAndContinue(buf), waitMs)
        } else {
          writeAndContinue(buf)
        }
      }).catch((e: unknown) => {
        // 暂停：fd 保留未关，read() 正常返回不会走到这里；但若竞态下 read 抛错，
        // 安全结束并保留 .tabby-upload 临时文件（供续传），不得删除。
        if (up.isPaused()) {
          up.close().catch(() => {})
          resolve()
          return
        }
        // read() 在取消时抛 'Transfer cancelled'
        if (up.isCancelled?.() && !up.isPaused()) {
          try { writeStream.destroy() } catch { /* ignore */ }
          safeUnlinkTemp()
          up.close().catch(() => {})
          resolve()
          return
        }
        log.error('Raw upload read error', e)
        try { writeStream.destroy() } catch { /* ignore */ }
        safeUnlinkTemp()
        up.close().catch(() => {})
        reject(e)
      })
    }
    readNext()
  })
}

/** 上传本地文件到远程路径（不含冲突检测）。
 *  ★ 2026-08-10：返回是否传输完整成功（取消/暂停/失败均为 false），
 *  供剪切粘贴等调用方在删源前校验，防止"传输失败仍删源"的数据丢失。 */
export async function uploadLocalFile(
  ctx: ByteTransferContext,
  remotePath: string,
  localPath: string,
  opts: UploadByteOptions = {},
): Promise<boolean> {
  // ★ 2026-09-21 P1：并发同名上传守卫（与下载方向 activeDownloadTargets 对称）——
  //   并发队列（多选/拖拽，默认并发 3）中不同源目录的同名文件会得到同一 remoteTarget，
  //   冲突检测都看到「不存在」后并发开传，两个 raw 流写同一 .tabby-upload 临时文件
  //   → 内容交叉损坏。第二个直接判失败，由用户重试（冲突对话框或稍后重传）。
  if (ctx.activeUploadTargets?.has(remotePath)) {
    log.warn('skip duplicate concurrent upload:', remotePath)
    return false
  }
  ctx.activeUploadTargets?.add(remotePath)
  const up = new LocalPathFileUpload(localPath)
  // ★ 2026-10-13 P1 修复：创建后即交出引用（目录上传行级实时进度用，见 UploadByteOptions.onTransfer）
  opts.onTransfer?.(up)
  if (opts.track && ctx.trackTransfer) {
    ctx.trackTransfer(up, 'upload', remotePath, localPath, opts.logOperation)
  }
  if (opts.exposeCancel && ctx.cancelRef) registerCancelRef(ctx.cancelRef, up)
  try {
    const rawSftp = ctx.session as any
    if (typeof rawSftp?.createWriteStream === 'function') {
      // ★ 2026-07-25 B13：优先走 raw stream 写 .tabby-upload 临时文件，
      //   支持暂停保留 / 取消删除 / 续传，规避 tabby-ssh upload() 的"空块=完成"陷阱
      await uploadViaRawToTemp(rawSftp, remotePath, up, 0, ctx.browsePace)
    } else {
      // 兜底：无 raw stream 时用标准 upload API（取消即 abort，不支持续传）
      await ctx.session.upload(remotePath, up as any)
    }
    // ★ 2026-07-25 B13：raw stream 取消/暂停时以 resolve() 结束（不抛错），据状态判定
    if (up.isCancelled() || up.isPaused()) {
      if (opts.track) log.info('Upload cancelled/paused:', localPath)
      return false
    }
    if (opts.track) log.info('Upload completed:', localPath)
    return true
  } catch (e) {
    // ★ 2026-10-19 P1 修复：判据顺序重整。宿主 upload() 的 catch 对**任何**异常都先
    //   transfer.setStatus(e.message)（本类的 setStatus 会把 failed 置位）再 cancel()——
    //   包括我们自己的 pause()/cancel() 抛出的 'Transfer paused'/'Transfer cancelled'。
    //   2026-09-25 把 isFailed()&&status 提到最前是为区分「远端真实错误」，但它分不清
    //   「宿主替我们中止后背书」：标准通道上用户点暂停 ⇒ write/read 抛错 ⇒ 宿主 setStatus
    //   ⇒ 首判命中 ⇒ 弹失败通知、记失败（isPaused 分支永远走不到）。
    //   正确顺序：先认**我们自己的中止标记**（markUserAbort 只在 pause/cancel 路径写入，
    //   宿主的 cancel() 不会写它），再判远端真实错误，最后未分类错误。
    if (up.isPaused()) {
      if (opts.track) log.info('Upload paused:', localPath)
      return false
    }
    if (hasUserAbortMark(up)) {
      if (opts.track) log.info('Upload cancelled:', localPath)
      return false
    }
    // ★ 2026-09-25 P0：远端确实上报过错误（用户未中止时才可能到达这里）
    if (up.isFailed() && up.getStatus()) {
      log.error(`Upload failed: ${remotePath} :: ${up.getStatus()}`)
      if (opts.track) ctx.onUploadError?.(remotePath, localPath, new Error(up.getStatus()))
      return false
    }
    // ★ 2026-07-25 B11：用户主动取消（read() 抛错中断）不算失败，但也不是"传输成功"
    if (up.isCancelled() || up.isPaused()) {
      if (opts.track) log.info('Upload cancelled/paused:', localPath)
      return false
    }
    // ★ 2026-09-25：内联错误详情（同下载侧）
    log.error(`${opts.track ? 'Upload failed' : 'Upload failed (raw)'}: ${remotePath} :: ${errText(e)}`)
    if (opts.track) ctx.onUploadError?.(remotePath, localPath, e)
    return false
  } finally {
    ctx.activeUploadTargets?.delete(remotePath)
    if (opts.exposeCancel && ctx.cancelRef) unregisterCancelRef(ctx.cancelRef, up)
  }
}

/** ★ 2026-09-25 P0：下载遇 russh 请求超时时的重试次数（不含首次） */
const DOWNLOAD_TIMEOUT_RETRIES = 2
/** ★ 2026-09-25 P0：重试前等待——给服务端喘息（磁盘 flush / 并发拥挤消退） */
const DOWNLOAD_RETRY_DELAY_MS = 1500

/**
 * ★ 2026-09-26 P0：自管分块下载用的打开模式常量。
 *   russh-sftp 的 OpenFlags::READ = 0x1（只读）。插件不依赖 russh 包（package.json 无此依赖），
 *   故此处硬编码；若模式不对，open 会失败或 read 立即报错 → 自动降级回整文件通道，无副作用。
 */
const RUSSH_OPEN_READ = 0x0001
/**
 * ★ 2026-09-26 P0（第二轮，取代「4 次即放弃」）：单次 read 超时后的重试**不设次数上限**，
 *   改为按「本文件连续零字节进展」的时间上限兜底。
 *
 * **为什么必须去掉次数上限**：4 次 × ~10s ≈ 40s 的耐心，对一台被 CPU 积分/云盘 IO 卡住的
 *   ECS 远远不够（实测服务端跑打包时零字节停顿 30~60s 是常态，日志里连 heartbeat 探测一起超时）。
 *   而**同机同目录用 Electerm 能跑完** —— 差别就在 ssh2 没有 per-request 硬超时，它**只是等**。
 *   这里等价地「等到不耐烦为止」：只有连续 4 分钟一个字节都没收到才判死。
 *
 * **安全性不变**：read 超时意味着该次响应未达、handle 位置不推进，重读同一块幂等，
 *   已落盘字节一分不丢；万一「响应丢失但位置已推进」，少读的字节会被收尾的
 *   Size mismatch 校验拦下（不会静默损坏）。故放大重试次数不引入新的正确性风险。
 */
const READ_STALL_LIMIT_MS = 240_000
/** ★ 2026-09-26 P0：单个 read 请求超时后的首次重试间隔 */
const READ_RETRY_DELAY_MS = 350
/** ★ 2026-09-26 P0：重试间隔退避上限（连续失败越多等得越久，别对着已卡死的服务端每秒敲一次） */
const READ_RETRY_DELAY_MAX_MS = 3000
/** ★ 2026-09-26 P0：重试日志节流——前 N 次逐条打，之后每 M 次打一条（日志爆量会淹没有效信息） */
const READ_RETRY_LOG_FIRST = 3
const READ_RETRY_LOG_EVERY = 5

/**
 * ★ 2026-09-25 P0：判断是否属 russh 的「请求超时」。
 *   Tabby 的 SFTP 底层是 russh（napi 绑定，russh-sftp 3.0.0），对**每个 SFTP 请求**都有
 *   固定超时（实测 ~10s），超时抛 `io::Error{ kind: TimedOut }`，经 napi 传到 JS 后 message 形如
 *   `Custom { kind: TimedOut, error: Timeout }`（实测日志原文）。
 */
export function isTimeoutLike(e: unknown): boolean {
  if (e == null) return false
  // ★ 中危#24修复：优先检查code属性，避免正则误报文件路径等无关内容
  const code = (e as any)?.code
  if (code === 'ETIMEDOUT' || code === 'TimedOut' || code === 'Timeout') return true
  const s = typeof e === 'string'
    ? e
    : `${(e as any)?.code ?? ''} ${(e as any)?.message ?? ''} ${typeof e === 'object' && e !== null ? errText(e) : String(e)}`
  return /timed?\s*out|etimedout/i.test(s)
}

/**
 * 把一块下载数据裁到「声明大小的剩余字节」（issue #31：持续写入的日志在下载期间增长）。
 * ⛔ 只裁超出部分：声明大小以内的字节一个不少；remaining<=0 返回空块让调用方直接收尾。
 * @创建人：DD1024z + Hy4 flash
 * @创建时间：2026-11-25
 */
export function clipChunkToRemaining(chunk: Buffer, remaining: number): Buffer {
  if (remaining <= 0) return Buffer.alloc(0)
  return chunk.length > remaining ? chunk.subarray(0, remaining) : chunk
}

/** ★ 2026-09-26 P0：分块下载结果四态 */
type ChunkedReadOutcome =
  | { kind: 'done' }
  /** 宿主不支持句柄式读取（或大小未知）→ 调用方回退整文件通道 */
  | { kind: 'unsupported' }
  | { kind: 'aborted'; reason: 'paused' | 'cancelled' | 'external' }
  | { kind: 'failed'; error: unknown }

/**
 * ★ 2026-09-26 P0：自管分块下载（`session.open` → `handle.read()` 循环，单次 read 超时只重试该次）。
 *
 * **为什么不复用 `session.download()`**：它是**整文件**循环，任何一次 read 抛错都会让整个文件的下载
 * 中断（tabby-ssh 的 catch 还会顺手 setStatus + cancel）。既有对策是「.tmp 收满即按完成」+
 * 「整文件重试」，但实测 84.9MB 在 1.5MB/s 下要 ~57s，暴露窗口远超 russh 的 ~10s 单请求超时，
 * 整文件重试等于把同一窗口重放（现场日志：retry 1/2 → retry 2/2 → giving up 三连超时）。
 * 改为在**单请求粒度**重试后，一次抖动只损失一次 256KB 读，既丢不了已下字节、也不用重头再来。
 *
 * ★ 2026-09-26 第二轮：单请求重试**去掉次数上限**（原 4 次 ≈ 40s 就放弃整个文件）。
 *   实测 4 次的耐心不够 —— 服务端被自己的 gzip 打包/CPU 积分限流压住时，零字节停顿 30~60s
 *   是常态，于是「每次都在第 4 次左右撞上放弃点」= 必失败。而同机同目录 Electerm 能跑完，
 *   差别就是 ssh2 没有 per-request 硬超时、它**只是等**。现改为：只要不是暂停/取消/外部中止，
 *   就一直重试（指数退避到 3s 上限），仅当**连续 4 分钟一个字节都没收到**才判死。
 *
 * **协议安全性**：russh 的 read 沿 handle 位置顺序推进，服务端「未回响应」时位置不推进，
 * 所以重读同一块是幂等的；万一响应丢失而位置已推进，后果是**少读**一块 ——
 * 已知大小时会被收尾的 Size mismatch 校验拦下（不会静默损坏）。
 * 大小未知（-1）无从察觉错位，故本通道直接返回 `unsupported` 交回整文件通道，不引入新风险。
 */
async function downloadViaChunkedRead(
  session: SFTPSessionLike,
  remotePath: string,
  dl: LocalPathFileDownload,
  declaredSize: number,
  externalAbort?: () => boolean,
  /** ★ 2026-11-24：每块读前让路毫秒数（浏览优先/智能模式），0/缺省 = 不让路 */
  pace?: () => number,
): Promise<ChunkedReadOutcome> {
  // 大小未知 → 无法用 size 校验发现错位，交回整文件通道（保持既有语义）
  if (!(declaredSize > 0)) return { kind: 'unsupported' }
  const openFn = session?.open
  if (typeof openFn !== 'function') return { kind: 'unsupported' }

  let handle: { read?: () => Promise<Uint8Array>; close?: () => Promise<void> } | null = null
  try {
    try {
      handle = await openFn.call(session, remotePath, RUSSH_OPEN_READ)
    } catch (e) {
      // 打开失败（模式不兼容/权限/服务端拒绝）：交回整文件通道，其错误分类更完整
      log.warn(`[download] chunked open failed, falling back to whole-file transfer: ${remotePath} :: ${errText(e)}`)
      return { kind: 'unsupported' }
    }
    const readFn = handle?.read
    if (!handle || typeof readFn !== 'function') return { kind: 'unsupported' }

    // ★ 2026-09-26 P0：本文件最近一次「成功收到字节」的时刻 —— 耐心重试的兜底依据。
    //   只有连续 READ_STALL_LIMIT_MS 一个字节都没收到才判死，避免把「服务端慢」当「服务端死」。
    let lastByteAt = Date.now()
    let retryCount = 0

    for (;;) {
      if (dl.isPaused()) return { kind: 'aborted', reason: 'paused' }
      if (dl.isCancelled()) return { kind: 'aborted', reason: 'cancelled' }
      if (externalAbort?.()) return { kind: 'aborted', reason: 'external' }
      // 已收满声明大小：不必再等 EOF（少一次请求，也避免服务端迟迟不返 EOF 时挂住）
      if (dl.isComplete()) return { kind: 'done' }
      // ★ 2026-11-25 issue #31：文件在读取期间持续增长时，写满快照大小就收尾，不再多读一块
      if (dl.getWrittenBytes() >= declaredSize) return { kind: 'done' }

      // ★ 2026-11-24：读下一块前让路——浏览请求与传输共用同一 SSH 通道，
      //   块间休息几毫秒能让 readdir/stat 插进请求队列，显著降低浏览卡顿
      const paceMs = pace?.() ?? 0
      if (paceMs > 0) await new Promise(r => setTimeout(r, paceMs))

      let chunk: Uint8Array | null = null
      let lastErr: unknown = null
      // ★ 2026-09-26 P0：内层不再用固定次数上限，只由「零字节进展时长」决定退出
      for (;;) {
        // ★ 2026-10-13 P2：退避醒来后立刻复查一次外部中止，避免白等一个退避周期
        if (externalAbort?.()) return { kind: 'aborted', reason: 'external' }
        try {
          chunk = await readFn.call(handle)
          lastErr = null
          break
        } catch (e) {
          lastErr = e
          // ★ 2026-10-13 P2 修复：这里原先只查 dl.isPaused()/isCancelled()，漏了 externalAbort
          //   ——tar 打包通道的取消正是走 externalAbort 信号。漏查的后果：点取消后内层仍按
          //   指数退避重试到「零字节进展 READ_STALL_LIMIT_MS（240s）」才退出，用户要等最多
          //   4 分钟才看到取消生效（外层循环开头的检查要等内层跑完才轮得到）。
          if (externalAbort?.()) return { kind: 'aborted', reason: 'external' }
          if (dl.isPaused() || dl.isCancelled()) return { kind: 'aborted', reason: dl.isPaused() ? 'paused' : 'cancelled' }
          // 非「请求超时」类错误（句柄失效 / 权限 / 协议错）重试无意义，交回调用方分类
          if (!isTimeoutLike(e)) break
          const stalledMs = Date.now() - lastByteAt
          if (stalledMs >= READ_STALL_LIMIT_MS) break
          retryCount++
          if (retryCount <= READ_RETRY_LOG_FIRST || retryCount % READ_RETRY_LOG_EVERY === 0) {
            log.warn(
              `[download] read timed out (retry ${retryCount}, no data for ${Math.round(stalledMs / 1000)}s), keeping partial data: ${remotePath}`,
            )
          }
          // 指数退避到上限：抖动过去就恢复，真卡住也不会把服务端敲爆
          const backoff = Math.min(READ_RETRY_DELAY_MS * 2 ** Math.min(retryCount - 1, 4), READ_RETRY_DELAY_MAX_MS)
          await new Promise(r => setTimeout(r, backoff))
        }
      }
      if (lastErr != null || chunk === null) {
        log.error(
          `[download] chunked read failed (${retryCount} retries, no data for ${Math.round((Date.now() - lastByteAt) / 1000)}s): ${remotePath} :: ${errText(lastErr)}`,
        )
        return { kind: 'failed', error: lastErr }
      }
      if (!chunk.length) return { kind: 'done' } // EOF
      const raw = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength)
      // ★ 2026-11-25 issue #31：最后一块可能超出 readdir 记下的大小（日志持续追加），
      //   只写快照大小内的字节；write() 写满即标记 complete，下一轮 isComplete() 直接收尾。
      //   ⛔ 未知大小（-1）根本不进本通道，绝对硬上限与超声明大小的兜底抛错均原样保留。
      const buf = clipChunkToRemaining(raw, declaredSize - dl.getWrittenBytes())
      if (!buf.length) return { kind: 'done' }
      try {
        await dl.write(buf)
      } catch (e) {
        // dl.write 的失败必须在此收口：分块通道不经过 Tabby 的 download() catch，
        // 没人替我们把「暂停/取消中断」「超声明大小」「本地磁盘错误」分类（原先会直接冒泡）
        if (dl.isPaused()) return { kind: 'aborted', reason: 'paused' }
        if (dl.isCancelled()) return { kind: 'aborted', reason: 'cancelled' }
        log.error(`[download] chunked write failed: ${remotePath} :: ${errText(e)}`)
        return { kind: 'failed', error: e }
      }
      lastByteAt = Date.now() // 有字节落盘 → 重新计时
    }
  } finally {
    try { await handle?.close?.() } catch { /* ignore */ }
  }
}

/** ★ 2026-09-26 P0：静默删除临时文件（失败残留清理；不存在/被占用都不抛） */
async function unlinkQuiet(tmpPath: string): Promise<void> {
  try { await fsPromises.unlink(tmpPath) } catch { /* ignore */ }
}

/**
 * ★ 2026-09-25 P0（远程→本地下载反复失败的真因与对策）
 *
 * **现象（实测日志）**：`Download failed: <path> :: Custom { kind: TimedOut, error: Timeout }`；
 *   同一时刻 readdir/stat/readlink（响应体极小）全部正常 —— 超时只发生在**要搬运数据**的请求上。
 *   传输记录还显示 7.7MB/s × 11.2s ≈ 86MB：**数据其实几乎收完了，失败发生在收尾阶段**
 *   （russh-sftp 3.0.0 的 read/EOF/close 之一超时）。
 *
 * **机理**：russh-sftp 对每个 SFTP 请求有固定超时（~10s）。ECS 云盘抖动、或服务端同时在跑
 *   `tar czf` / `cp` / `du`（本插件的打包加速与扫描、以及用户自己的粘贴复制都会造成）时，
 *   某个 read 就会超时。Tabby 原生 SFTP 面板是**严格串行**（一次只读一个文件、无打包无扫描），
 *   压力小得多；本插件并发 3 + tar/du/扫描把压力放大，所以更容易触发。
 *
 * **对策（两层，且都不依赖 russh 不存在的 seek 能力）**：
 *   1. **超时后先看 `.tmp` 是否其实已经收完**（`sz > 0 && tmpStat.size === sz`）——
 *      收尾阶段超时时数据往往已全部落盘，直接按完成处理（走正常 rename），
 *      避免把 86MB 已下好的数据白白删掉重下；
 *   2. 否则**整文件重试**（最多 `DOWNLOAD_TIMEOUT_RETRIES` 次，间隔 `DOWNLOAD_RETRY_DELAY_MS`）。
 *      注意不能用「raw 偏移续读」：russh 版 Tabby 的 SFTP 是句柄式
 *      （`session.open()` → `SFTPFileHandle.read()`，顺序读、**无 seek**），
 *      本文件早期版本照搬 ssh2 回调式 API 的 `resumeDownloadViaRaw` 因此从未生效
 *      （同因：协调器 `_resumeWithRawRead` 的 `Raw SFTP open/read not available` 也是一直静默失效）。
 *
 *   两条路径都复用**同一个 dl 对象**（先 `_resetForFullRetry()` 清状态），避免重复的进度条目。
 */

/** 下载远程文件到本地路径（.tmp 原子改名；不含冲突检测）。
 *  ★ 2026-08-10：返回是否传输完整成功（跳过/取消/暂停/失败均为 false），供剪切粘贴删源前校验。 */
export async function downloadRemoteFile(
  ctx: ByteTransferContext,
  remotePath: string,
  localPath: string,
  mode?: number,
  size?: number,
  opts: DownloadByteOptions = {},
): Promise<boolean> {
  if (ctx.activeDownloadTargets.has(localPath)) {
    log.warn(opts.exposeCancel ? 'skip duplicate concurrent download (raw):' : 'skip duplicate concurrent download:', localPath)
    return false
  }
  ctx.activeDownloadTargets.add(localPath)
  /** ★ 2026-09-26 P0：cancelRef 注销统一挪到最外层 finally（见函数末尾）。
   *   原实现把它放在收尾 try 的 finally 里，而「超时放弃 / 非超时硬错误」是直接 throw
   *   跳过收尾 try 的 ⇒ 登记在 ctx.cancelRef.active 里的 transfer 永不注销：
   *   既强引用 dl 闭包，又会被后续「取消全部在途」广播到已结束的传输上。 */
  let dlRef: LocalPathFileDownload | null = null
  try {
    let resolvedSize = size
    // ★ 2026-09-26 P0：`undefined` 与 `<0`（即 -1「未知」哨兵）都必须真去取一次大小。
    //   上游有多个入口会传「未知」——包括冲突队列的 `remoteFileSize`（来自
    //   `entry.size ?? 0` / `remoteMeta.size`，可能为 undefined）——若这里直接采信 -1，
    //   分块通道会因「大小未知」被判 unsupported，下载退化成整文件通道（必死）。
    //   另：取值换用带重试版本——单次 stat 超时（通道繁忙时极易发生）同样会丢掉分块通道，
    //   见 statSizeWithRetry 注释。
    if (resolvedSize === undefined || resolvedSize < 0) {
      resolvedSize = await statSizeWithRetry(ctx.session, remotePath)
    }
    // ★ 2026-09-21：stat 不可用/失败时用 -1 表示「大小未知」——
    //   此前收成 0 会被 trackTransfer 当空文件立即记「成功」（传输实际还在跑，日志已谎报），
    //   且 fileSize=0 的适配器构造即 complete，条目一闪而过。
    let sz = resolvedSize ?? -1
    const tmpPath = localPath + '.tmp'

    // ★ 2026-09-26 P0：**调用方声称空文件时，也向远端复核一次**。上游存在把「未知」写成 0 的入口
    //   （拖拽落点 `size: entry.size ?? 0`、下载用例 `file.size ?? 0`），此时若直接短路，
    //   会在「远端其实是个 84MB 文件」的情况下**只落一个 0 字节文件并返回成功**——
    //   静默数据丢失，用户看到的是「下载成功了但文件是空的」。一次小 stat 的代价远低于此风险。
    if (sz === 0 && size !== undefined && size === 0) {
      const confirmed = await statSizeWithRetry(ctx.session, remotePath)
      if (confirmed > 0) {
        log.warn(`[download] caller declared size=0 but remote reports ${confirmed} bytes, downloading with real size:`, remotePath)
        sz = confirmed
      }
    }

    // 已知空文件：直接落盘并（可选）登记进度
    // ★ 2026-08-26 M3：仅当调用方显式传入 size===0 时才走空文件短路；
    //   stat 失败收成 0 时 size 为 undefined，不得跳过完整性校验
    // ★ 2026-10-30 P1 修复（SF-09）：两处口径统一。
    //   (1) 判定改成 `sz === 0`：此前要求「调用方显式传 size===0」，于是**stat 确认远端就是 0 字节**
    //       但调用方传 undefined/-1 时反而落到整文件通道 —— 适配器构造即 complete、write() 一次不调、
    //       `.tmp` 从未创建 ⇒ 收尾必然抛 "missing local temp file" ⇒ **0 字节文件下载必失败**。
    //       sz===0 只可能来自「调用方显式 0」或「stat 明确返回 0」（stat 失败是 -1，不会误入），
    //       且上方已对「调用方声称 0 但远端其实有大内容」做过复核。
    //   (2) catch 不再吞错：EACCES / ENOSPC / EPERM 时返回 false 走失败分类，
    //       而不是「返回 true + 记成功 + 目标位置没有文件」。
    if (sz === 0) {
      try {
        const fd = await fsPromises.open(tmpPath, 'w')
        await fd.close()
        await fsPromises.rename(tmpPath, localPath)
      } catch (e) {
        log.error(`${opts.track ? 'Empty file download failed' : 'Empty file download failed (raw)'}: ${remotePath} :: ${errText(e)}`)
        await unlinkQuiet(tmpPath)
        if (opts.track) ctx.onDownloadError?.(remotePath, e)
        return false
      }
      if (opts.track && ctx.trackTransfer) {
        const dl = new LocalPathFileDownload(localPath, mode ?? 0o644, 0)
        ctx.trackTransfer(dl, 'download', remotePath, localPath, opts.logOperation)
      }
      return true
    }

    // ★ 2026-09-25 P0：同一 dl 对象跨（可能的）重试复用——重置内部状态即可，
    //   避免重新 trackTransfer 产生重复进度条目
    const dl = new LocalPathFileDownload(tmpPath, mode ?? 0o644, sz)
    dlRef = dl
    if (opts.track && ctx.trackTransfer) {
      ctx.trackTransfer(dl, 'download', remotePath, localPath, opts.logOperation)
    }
    if (opts.exposeCancel && ctx.cancelRef) registerCancelRef(ctx.cancelRef, dl)
    opts.onTransfer?.(dl)

    // ★ 2026-09-26 P0：优先走「自管分块读取」——单次 read 请求超时只重试该次（不设次数上限，
    //   连续 4 分钟零字节进展才判死），已落盘字节不丢、不必整文件从头再来。
    //   宿主无句柄式 open()、或文件大小未知（无从检出读错位）时返回
    //   unsupported，回退下方整文件通道，完整保留其超时重试与「.tmp 已收满」兜底能力。
    const chunked = await downloadViaChunkedRead(ctx.session, remotePath, dl, sz, opts.shouldAbort, ctx.browsePace)
    if (chunked.kind === 'failed') {
      // 分块通道已耐心重试到「连续 4 分钟零字节进展」仍失败 —— 此刻服务端已被证明完全无响应，
      // 再退回整文件通道只是把同一处境重放一遍，如实记失败并清掉 .tmp 残留即可
      log.error(`${opts.track ? 'Download failed' : 'Download failed (raw)'}: ${remotePath} :: ${errText(chunked.error)}`)
      await unlinkQuiet(tmpPath)
      try { await dl._markFailed?.() } catch { /* ignore */ }
      if (opts.track) ctx.onDownloadError?.(remotePath, chunked.error)
      return false
    }
    if (chunked.kind === 'aborted') {
      // 暂停：保留 .tmp 供续传；取消 / 外部中止：清掉临时文件
      // ★ 2026-10-30 P2 修复（SF-13）：两条分支都先关 fd 再走。
      //   分块通道不经 Tabby 的 transfer.close()，fd 一直开着；原实现暂停时直接 return，
      //   每暂停一次泄漏一个打开的写句柄，Windows 上还会让 .tmp「仍被打开」——
      //   后续 rename/unlink 更易失败（上传侧的对称分支一直是先 up.close() 的）。
      try { await dl.close() } catch { /* 已关闭或已失效：忽略 */ }
      if (chunked.reason === 'paused') {
        if (opts.track) log.info('Download paused:', remotePath)
        return false
      }
      await unlinkQuiet(tmpPath)
      return false
    }
    if (chunked.kind === 'unsupported') {
      // ── 整文件通道（宿主无 open()，或大小未知时保持既有语义） ──
      let timeoutAttempts = 0
      for (;;) {
        try {
          await ctx.session.download(remotePath, dl)
          break
        } catch (dlErr) {
          // ★ 2026-09-25 P0：区分「用户主动暂停/取消」与「russh 请求超时」。
          //   注意 Tabby 的失败路径会顺手 transfer.cancel()，不能用 isCancelled() 判断用户意图，
          //   要看 status 文案（我们的 cancel()/pause() 会写入 'Transfer cancelled'/'Transfer paused'）。
          const status = dl.getStatus()
          // ★ 2026-10-13 P2：优先认显式标记（markUserAbort），正则仅作兜底
          const userAbort = dl.isPaused() || hasUserAbortMark(dl) || /cancel|pause/i.test(status)
          if (userAbort) throw dlErr
          if (!(isTimeoutLike(dlErr) || isTimeoutLike(status))) {
            // ★ 2026-09-26 P0：非超时硬错误 = 彻底失败，先清 .tmp 再抛（原先直接 throw 会留残留）
            await unlinkQuiet(tmpPath)
            throw dlErr
          }

          // ★ 第一优先：**数据可能其实已经全部收到了**（实测 7.7MB/s×11.2s≈86MB 才报超时，
          //   即失败发生在收尾阶段）——.tmp 大小与远端声明大小一致就直接按完成处理，
          //   走下面的正常 rename，绝不能把已经下好的 86MB 删掉重下。
          const tmpStat = await fsPromises.stat(tmpPath).catch(() => null)
          if (tmpStat && sz > 0 && tmpStat.size === sz) {
            log.warn(`[download] timed out but all ${sz} bytes already received, completing:`, remotePath)
            dl._clearTransferFailureMarks()
            try { await dl._markComplete?.() } catch { /* ignore */ }
            break
          }

          if (timeoutAttempts >= DOWNLOAD_TIMEOUT_RETRIES) {
            log.error(`[download] request timed out ${timeoutAttempts + 1} times, giving up:`, remotePath)
            // ★ 2026-09-26 P0：放弃前清掉 .tmp（原先 throw 跳过收尾清理，磁盘残留 xxx.tmp）
            await unlinkQuiet(tmpPath)
            throw dlErr
          }
          timeoutAttempts++
          log.warn(`[download] request timed out (retry ${timeoutAttempts}/${DOWNLOAD_TIMEOUT_RETRIES}), restarting file:`, remotePath)
          dl._resetForFullRetry()
          await unlinkQuiet(tmpPath)
          await new Promise(r => setTimeout(r, DOWNLOAD_RETRY_DELAY_MS))
        }
      }
    }
    // ↓ 下载（分块 / 整文件通道）结束后：完整性校验 + 原子改名落盘
    try {
      // B6：改名前二次校验，已取消则不落盘
      if (dl.isCancelled()) {
        await unlinkQuiet(tmpPath)
        return false
      }
      // ★ 2026-09-26 P0：显式关 fd 再 rename。分块通道不经 Tabby 的 transfer.close()，
      //   fd 会一直开着；Windows 上 rename 一个仍被打开的文件可能直接失败（EPERM/EBUSY）。
      try { await dl.close() } catch { /* ignore */ }
      const localStat = await fsPromises.stat(tmpPath).catch(() => null)
      // ★ 2026-08-26 M3：未知大小（sz===0 且非显式空文件）时至少要求本地有可读 stat
      if (!localStat) throw new Error('Download integrity check failed: missing local temp file')
      if (sz > 0 && localStat.size !== sz) {
        throw new Error(`Size mismatch: remote=${sz} local=${localStat.size}`)
      }
      // ★ 2026-10-30 P1 修复（SF-08）：大小未知时补一次落盘前复核。
      //   原实现 `sz > 0 &&` 让 sz === -1 整段跳过 ⇒ 远端中途 EOF（文件被别人截断 / 服务端异常 /
      //   网关提前收流）但 download() 正常 resolve 时，**残缺文件被 rename 成正式文件并记成功**，
      //   用户后续基于它覆盖/编辑就是二次数据丢失。
      //   同文件的另两条路径（downloadRemoteToTempFile / _rawReadLoop）本来就有这道兜底，
      //   只有主通道漏了。拿不到远端大小时 verifyUnknownSizeDownload 只 warn，不误杀。
      if (sz <= 0) {
        await verifyUnknownSizeDownload(ctx.session, remotePath, localStat.size)
      }
      await fsPromises.rename(tmpPath, localPath)
      // ★ 2026-09-21：未知大小（sz=-1）的适配器不会自行置 complete，在此显式收尾，
      //   让 UI tick 能按完成移除条目并记成功
      try { await dl._markComplete?.() } catch { /* ignore */ }
      if (opts.track) log.info('Download completed:', remotePath)
      return true
    } catch (e) {
      // ★ 2026-10-19 P1 修复：判据顺序重整（与上传侧同因）。宿主 download() 的 catch 对
      //   **任何**异常都先 setStatus(msg)（本类 setStatus 置 failed）再 cancel()——包括
      //   我们 pause 时 write() 抛出的 'Transfer paused'。原先首判 isFailed()&&getStatus()
      //   ⇒ 用户暂停被当成「远端上报失败」：弹失败通知、unlink 掉供续传的 .tmp、
      //   记失败（下方 isPaused 分支永远走不到，续传链断裂）。
      //   正确顺序：先认我们自己的中止标记，再判远端真实错误。
      if (dl.isPaused()) {
        if (opts.track) log.info('Download paused:', remotePath)
        return false
      }
      if (hasUserAbortMark(dl)) {
        // 用户取消（非暂停）：清掉半截 .tmp
        try { await fsPromises.unlink(tmpPath) } catch { /* ignore */ }
        return false
      }
      // ★ 2026-09-25 P0：远端确实上报过错误（用户未中止时才可能到达这里）
      if (dl.isFailed() && dl.getStatus()) {
        log.error(`Download failed: ${remotePath} :: ${dl.getStatus()}`)
        try { await fsPromises.unlink(tmpPath) } catch { /* ignore */ }
        try { await dl._markFailed?.() } catch { /* ignore */ }
        if (opts.track) ctx.onDownloadError?.(remotePath, new Error(dl.getStatus()))
        return false
      }
      if (dl.isCancelled()) {
        try { await fsPromises.unlink(tmpPath) } catch { /* ignore */ }
        return false
      }
      // ★ 2026-09-25：内联错误详情（Tabby 文件日志只写首参，多参数会被丢弃）
      log.error(`${opts.track ? 'Download failed' : 'Download failed (raw)'}: ${remotePath} :: ${errText(e)}`)
      await unlinkQuiet(tmpPath)
      // ★ 2026-09-21：未知大小（sz=-1）下载失败时显式标 failed，避免条目挂到 stall 超时
      try { await dl._markFailed?.() } catch { /* ignore */ }
      if (opts.track) ctx.onDownloadError?.(remotePath, e)
      return false
    }
  } finally {
    // ★ 2026-09-26 P0：注销放在最外层 —— 超时放弃 / 非超时硬错误都是 throw 跳出的，
    //   原先挂在收尾 try 的 finally 上会被整段跳过，登记的 transfer 永久残留在
    //   cancelRef.active 里（强引用 dl 闭包，且被后续「取消全部在途」误广播）
    if (opts.exposeCancel && dlRef && ctx.cancelRef) unregisterCancelRef(ctx.cancelRef, dlRef)
    ctx.activeDownloadTargets.delete(localPath)
  }
}


// ─────────────────────────────────────────────────────────────
// ★ issue #27 P2：远程↔远程（内存流式，双 SFTP 会话，不落本地磁盘）
//
// 背景：左栏端点可切换为远程（_leftKind==='remote'）后，传输的两端都是 SFTP 会话。
//   - 读取侧：源会话 open() + handle.read()（句柄式分块读，与 downloadViaChunkedRead 同款
//     抗压重试：单次读超时只重试该次、连续 4 分钟零字节进展才判死）。
//   - 写入侧：目标会话 createWriteStream（raw）或 upload()（标准）——复用 uploadViaRawToTemp
//     的「.tabby-upload 临时文件 + renameWithOverwrite」全链路（暂停保留 / 取消删除 / 覆盖语义一致）。
//   全程在内存里「读一块、写一块」，不写本地磁盘。
//
// 无 open() 能力的会话（罕见精简镜像）：退回「整文件缓冲到内存再上传」——仅对小文件安全，
// 由 downloadRemoteToBuffer 的 256MB 上限兜底防 OOM。
//
// 创建人：DD1024z + Hy3
// 创建时间：2026-10-17
// ─────────────────────────────────────────────────────────────

/** 远程↔远程传输的共享状态（暂停 / 取消 / 已传字节），供面板与源对象双向读写 */
export interface RemoteToRemoteState {
  paused: boolean
  cancelled: boolean
  completedBytes: number
}

export function createRemoteToRemoteState(): RemoteToRemoteState {
  return { paused: false, cancelled: false, completedBytes: 0 }
}

/**
 * ★ 2026-10-30 P2 修复（SF-14）：远程↔远程「同一目标会话 + 同一目标路径」的并发守卫。
 *
 * 原实现没有任何同名守卫，且两端都会落到固定的 `dstPath + '.tabby-upload'` 临时文件：
 * 两条 r2r 同时写同一目标（例如同一批里既「复制到此」又「移动到此处」，或多拖了一次）时，
 * 两个 raw 写流会**交叉写入同一个临时文件** → 内容错位 → 先后 rename 成正式文件互相覆盖，
 * 最终得到一个大小对、内容坏的成品，且两条传输都报成功。
 * 上传（B3/2026-09-21）与下载侧早就加了同名守卫，只有 r2r 这条通道漏了。
 */
const activeR2rTargets = new WeakMap<object, Set<string>>()

/**
 * 把「源会话句柄读」封装成一个 upload 源对象（鸭子类型），喂给目标会话的
 * upload 通道（uploadViaRawToTemp / session.upload）。其 read() 每次向下游交付从
 * 源句柄读到的下一块；暂停 / 取消以异常形式中断（与 LocalPathFileUpload 对称，
 * 下游据此保留 / 删除 .tabby-upload 临时文件）。
 */
class RemoteReadSource {
  private complete = false
  private failed = false
  private status = ''
  private bytes = 0
  constructor(
    private readonly handle: any,
    private readonly readFn: (() => Promise<Uint8Array>) | null,
    private readonly fileSize: number,
    private readonly mode: number,
    private readonly state: RemoteToRemoteState,
    private readonly onProgress?: (bytes: number) => void,
  ) {}

  getName(): string { return '' }
  getMode(): number { return this.mode }
  getSize(): number { return this.fileSize > 0 ? this.fileSize : -1 }
  isComplete(): boolean { return this.complete }
  isCancelled(): boolean { return this.state.cancelled }
  isPaused(): boolean { return this.state.paused }
  isFailed(): boolean { return this.failed }
  getStatus(): string { return this.status }
  increaseProgress(_b: number): void {}
  getCompletedBytes(): number { return this.bytes }
  close(): void {}

  async cancel(): Promise<void> { this.state.cancelled = true }
  async pause(): Promise<number> { this.state.paused = true; return this.bytes }

  setStatus(status: string): void {
    this.status = String(status ?? '')
    if (this.status) {
      this.failed = true
      log.error('[r2r] remote reported failure (upload target):', this.status)
    }
  }
  async _markFailed(): Promise<void> { this.failed = true }

  async read(): Promise<Buffer> {
    if (this.state.cancelled) { markUserAbort(this); throw new Error('Transfer cancelled') }
    if (this.state.paused) { markUserAbort(this); throw new Error('Transfer paused') }
    if (this.complete) return Buffer.alloc(0)
    if (!this.readFn) { this.complete = true; return Buffer.alloc(0) }
    let chunk: Uint8Array | null = null
    let lastErr: unknown = null
    // ★ 与 downloadViaChunkedRead 同款：连续零字节进展 4 分钟才判死（服务端慢 ≠ 死）
    const start = Date.now()
    let retry = 0
    for (;;) {
      if (this.state.cancelled) { markUserAbort(this); throw new Error('Transfer cancelled') }
      if (this.state.paused) { markUserAbort(this); throw new Error('Transfer paused') }
      try {
        chunk = await this.readFn.call(this.handle)
        lastErr = null
        break
      } catch (e) {
        if (this.state.cancelled) { markUserAbort(this); throw new Error('Transfer cancelled') }
        if (this.state.paused) { markUserAbort(this); throw new Error('Transfer paused') }
        // 非「请求超时」类错误（句柄失效 / 权限 / 协议错）重试无意义，直接抛出
        if (!isTimeoutLike(e)) throw e
        const stalled = Date.now() - start
        if (stalled >= READ_STALL_LIMIT_MS) throw e
        retry++
        const backoff = Math.min(READ_RETRY_DELAY_MS * 2 ** Math.min(retry - 1, 4), READ_RETRY_DELAY_MAX_MS)
        await new Promise(r => setTimeout(r, backoff))
      }
    }
    if (!chunk || !chunk.length) { this.complete = true; return Buffer.alloc(0) }
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength)
    this.bytes += buf.length
    this.state.completedBytes = this.bytes
    this.onProgress?.(this.bytes)
    // ★ 心跳打点：两端都在搬数据，必须如实上报，避免被连接保活误判为死亡
    markTransferProgress()
    return buf
  }
}

/** 无 open() 能力时的缓冲上传源：把整段 Buffer 按 1MB 切片喂给下游 */
class BufferUpload {
  private pos = 0
  private complete = false
  private failed = false
  private status = ''
  private static readonly CHUNK = 1024 * 1024
  constructor(
    private readonly buf: Buffer,
    private readonly mode: number,
    private readonly state: RemoteToRemoteState,
    private readonly onProgress?: (bytes: number) => void,
  ) {}

  getName(): string { return '' }
  getMode(): number { return this.mode }
  getSize(): number { return this.buf.length }
  isComplete(): boolean { return this.complete }
  isCancelled(): boolean { return this.state.cancelled }
  isPaused(): boolean { return this.state.paused }
  isFailed(): boolean { return this.failed }
  getStatus(): string { return this.status }
  increaseProgress(_b: number): void {}
  getCompletedBytes(): number { return this.pos }
  close(): void {}

  async cancel(): Promise<void> { this.state.cancelled = true }
  async pause(): Promise<number> { this.state.paused = true; return this.pos }

  setStatus(status: string): void {
    this.status = String(status ?? '')
    if (this.status) {
      this.failed = true
      log.error('[r2r] buffered upload failure:', this.status)
    }
  }
  async _markFailed(): Promise<void> { this.failed = true }

  async read(): Promise<Buffer> {
    if (this.state.cancelled) { markUserAbort(this); throw new Error('Transfer cancelled') }
    if (this.state.paused) { markUserAbort(this); throw new Error('Transfer paused') }
    if (this.pos >= this.buf.length) { this.complete = true; return Buffer.alloc(0) }
    const end = Math.min(this.pos + BufferUpload.CHUNK, this.buf.length)
    const slice = this.buf.subarray(this.pos, end)
    this.pos = end
    this.state.completedBytes = this.pos
    this.onProgress?.(this.pos)
    markTransferProgress()
    return slice
  }
}

/** 写一个 upload 源到目标会话（raw 流优先，否则标准 upload API） */
async function writeUploadSourceToRemote(
  dstSession: SFTPSessionLike,
  dstPath: string,
  up: any,
): Promise<void> {
  const rawDst = dstSession as any
  if (typeof rawDst?.createWriteStream === 'function') {
    await uploadViaRawToTemp(rawDst, dstPath, up, 0)
  } else {
    await rawDst.upload(dstPath, up)
  }
}

/**
 * 单文件：远程会话 → 远程会话（内存流式）。
 * 返回 true 表示传输完成（取消 / 暂停 / 失败均为 false），与 uploadLocalFile / downloadRemoteFile 对齐。
 */
export async function transferRemoteToRemoteFile(
  srcSession: SFTPSessionLike,
  srcPath: string,
  dstSession: SFTPSessionLike,
  dstPath: string,
  opts: {
    size?: number
    mode?: number
    state?: RemoteToRemoteState
    onProgress?: (bytes: number) => void
  } = {},
): Promise<boolean> {
  // ★ 2026-10-30 P2 修复（SF-14）：同一目标会话 + 同一目标路径只允许一条在途
  let guard: Set<string> | null = null
  if (dstSession && typeof dstSession === 'object') {
    guard = activeR2rTargets.get(dstSession) ?? null
    if (!guard) {
      guard = new Set<string>()
      activeR2rTargets.set(dstSession, guard)
    }
    if (guard.has(dstPath)) {
      log.warn('[r2r] skip duplicate concurrent transfer to same target:', dstPath)
      return false
    }
    guard.add(dstPath)
  }
  try {
    return await transferRemoteToRemoteFileInner(srcSession, srcPath, dstSession, dstPath, opts)
  } finally {
    try { guard?.delete(dstPath) } catch { /* ignore */ }
  }
}

async function transferRemoteToRemoteFileInner(
  srcSession: SFTPSessionLike,
  srcPath: string,
  dstSession: SFTPSessionLike,
  dstPath: string,
  opts: {
    size?: number
    mode?: number
    state?: RemoteToRemoteState
    onProgress?: (bytes: number) => void
  } = {},
): Promise<boolean> {
  const state = opts.state ?? createRemoteToRemoteState()
  let size = opts.size
  if (size === undefined || size < 0) {
    size = await statSizeWithRetry(srcSession, srcPath)
  }
  const openFn = (srcSession as any)?.open
  // ── 无句柄读能力：退回整文件缓冲（小文件安全，downloadRemoteToBuffer 有 256MB 上限） ──
  if (typeof openFn !== 'function') {
    try {
      const buf = await downloadRemoteToBuffer(srcSession, srcPath, size, opts.mode ?? 0o644)
      const up = new BufferUpload(buf, opts.mode ?? 0o644, state, opts.onProgress)
      await writeUploadSourceToRemote(dstSession, dstPath, up)
      return !up.isCancelled() && !up.isPaused()
    } catch (e) {
      log.error(`[r2r] buffered fallback failed: ${srcPath} -> ${dstPath} :: ${errText(e)}`)
      return false
    }
  }
  let handle: any = null
  try {
    handle = await openFn.call(srcSession, srcPath, RUSSH_OPEN_READ)
    const readFn = handle?.read ?? null
    if (typeof readFn !== 'function') {
      // 打开了却拿不到读方法：同样退回缓冲
      const buf = await downloadRemoteToBuffer(srcSession, srcPath, size, opts.mode ?? 0o644)
      const up = new BufferUpload(buf, opts.mode ?? 0o644, state, opts.onProgress)
      await writeUploadSourceToRemote(dstSession, dstPath, up)
      return !up.isCancelled() && !up.isPaused()
    }
    const up = new RemoteReadSource(handle, readFn, size, opts.mode ?? 0o644, state, opts.onProgress)
    await writeUploadSourceToRemote(dstSession, dstPath, up)
    return !up.isCancelled() && !up.isPaused()
  } catch (e) {
    log.error(`[r2r] transfer failed: ${srcPath} -> ${dstPath} :: ${errText(e)}`)
    return false
  } finally {
    try { await handle?.close?.() } catch { /* ignore */ }
  }
}

/**
 * 递归目录：远程会话 → 远程会话。目标目录不存在时先 mkdir；逐条目分发到文件 / 子目录。
 * 返回是否全部成功（任一子项失败即 false，但会继续传其余项）。
 */
export async function transferRemoteDirToRemote(
  srcSession: SFTPSessionLike,
  srcDir: string,
  dstSession: SFTPSessionLike,
  dstDir: string,
  opts: {
    state?: RemoteToRemoteState
    onProgress?: (bytes: number) => void
  } = {},
): Promise<boolean> {
  const readdirFn = (srcSession as any)?.readdir
  if (typeof readdirFn !== 'function') {
    log.error('[r2r] source session has no readdir, cannot transfer directory:', srcDir)
    return false
  }
  // 确保目标目录存在（已存在 / 无权限时忽略，交后续子项报错）
  try { await (dstSession as any).mkdir(dstDir) } catch { /* ignore */ }
  let entries: any[] = []
  try {
    entries = (await readdirFn.call(srcSession, srcDir)) || []
  } catch (e) {
    log.error('[r2r] readdir failed:', srcDir, errText(e))
    return false
  }
  let allOk = true
  for (const e of entries) {
    const name = e?.name
    if (!name || name === '.' || name === '..') continue
    const srcChild = path.posix.join(srcDir, name)
    const dstChild = path.posix.join(dstDir, name)
    if (e.isDirectory) {
      const ok = await transferRemoteDirToRemote(srcSession, srcChild, dstSession, dstChild, opts)
      if (!ok) allOk = false
    } else {
      const ok = await transferRemoteToRemoteFile(
        srcSession, srcChild, dstSession, dstChild,
        { size: e.size ?? -1, mode: e.mode ?? 0o644, state: opts.state, onProgress: opts.onProgress },
      )
      if (!ok) allOk = false
    }
  }
  return allOk
}

