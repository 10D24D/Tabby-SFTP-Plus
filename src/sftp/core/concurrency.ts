/**
 * 功能描述：SFTP+ 目录内文件级并发控制（并发限制器）
 * 创建人：DD1024z + Hy3
 * 创建时间：2026-08-10
 * 说明：目录传输内部原为 for await 串行递归（GitHub issue #10），大量小文件
 *   每个都要等一次网络往返。本限制器供目录递归各层共享，把单次目录传输的
 *   在途文件流总数限制在并发上限内（SFTP 请求在同一会话上多路复用，无需多开会话）。
 * @修改时间：2026-11-24 — 新增 setLimit()：上传/下载并发数改为**全局闸门**后，
 *   设置页改值需要即时调整已存在的限制器上限（原先 _limit 是构造时定死的）。
 */

/** 并发限制器：槽位交接模式。acquire/release 必须成对；release 时若有等待者
 *  直接把槽位交接过去（不递减计数），否则递减。单线程事件循环下无竞态。 */
export class ConcurrencyLimiter {
  private _active = 0
  private readonly _waiters: Array<() => void> = []

  constructor(private _limit: number) {}

  /**
   * ★ 2026-11-24：动态调整上限（设置页改并发数即时生效）。
   *   调大：把新空出的槽位立刻交给等待者（与 release 同一套「交接即持有」语义，
   *         唤醒时先 _active++，否则 release 里不会递减，计数会漏）。
   *   调小：**不打断**已在跑的传输，只是不再放行新任务；等在跑的 release 后计数自然回落。
   *   非法值（NaN/0/负数）按 1 处理——宁可串行也不要变成「无上限」。
   */
  setLimit(next: number): void {
    const n = Math.max(1, Math.floor(Number(next) || 1))
    if (n === this._limit) return
    this._limit = n
    while (this._active < this._limit && this._waiters.length) {
      const wake = this._waiters.shift()!
      this._active++
      wake()
    }
  }

  /** 当前上限（诊断/探针用） */
  get limit(): number { return this._limit }

  async acquire(): Promise<void> {
    if (this._active < this._limit) {
      this._active++
      return
    }
    // 槽位由 release() 直接交接，唤醒时即视为已持有
    await new Promise<void>(resolve => this._waiters.push(resolve))
  }

  release(): void {
    // ★ 2026-11-24：先判是否超编——setLimit 调小后 _active 可能 > _limit，
    //   此时再“交接”给等待者会变成 6 个持有者（越限）；只能先递减到回落至上限。
    if (this._active <= this._limit && this._waiters.length) {
      // 槽位交接：一个释放、一个接手，持有者总数不变
      this._waiters.shift()!()
      return
    }
    this._active--
  }

  /** 占用一个槽位执行任务，无论成败都保证释放 */
  async run<T>(fn: () => Promise<T>): Promise<T> {
    await this.acquire()
    try {
      return await fn()
    } finally {
      this.release()
    }
  }
}

/** 目录内并发数范围约束（1-10），非法/缺省回落默认 3 */
export function clampDirConcurrency(v: number | undefined): number {
  if (v == null || !Number.isFinite(v)) return 3
  return Math.min(10, Math.max(1, Math.round(v)))
}
