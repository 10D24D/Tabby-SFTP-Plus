/**
 * SFTP+ 文件内容比对结果对话框
 *
 * 功能描述：双栏模式下两栏各选中一个文件后，右键「比对文件」的结果展示。
 *   左列为「本栏」、右列为「对端」，逐项列出路径 / 大小 / 修改时间 / 内容摘要，
 *   底部给出结论（内容相同 / 内容不同 / 无法比对）及依据。
 *
 * 判定口径（与冲突对话框的「内容相同自动跳过」共用同一个 ContentDigestService）：
 *   - 大小不同 ⇒ 立即判「内容不同」，**不再计算摘要**（省掉大文件的两端 hash）；
 *   - 大小相同 ⇒ 并行计算两端摘要；两侧都拿到且相等 ⇒ 相同；不相等 ⇒ 不同；
 *   - 任一端拿不到摘要（超过上限 / 远端无 sha1sum·sha256sum·openssl / 无 exec 权限 /
 *     读取失败）⇒ 判「无法比对」，绝不猜（与 digest.ts 的安全优先原则一致）。
 *
 * @创建人：DD1024z
 * @创建时间：2026-11-24（用户诉求：双栏各选一个文件后，右键比对两个文件是否相同）
 */
import { Component, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges, ViewChild } from '@angular/core'

import { SftpI18nService } from '../../services/sftp-i18n.service'
import { handleOverlayKeydown } from './dialog-focus'
import { formatDate, formatSize } from '../core/file-utils'

/** 单侧文件信息（用于展示 + 结论） */
export type CompareSideInfo = {
  name: string
  path: string
  size: number
  mtimeMs: number
  isRemote: boolean
  /** 端点标识：本机 / user@host（取不到时为空串） */
  hostLabel: string
  /** 内容摘要；null = 尚未算出或无法计算 */
  digest: string | null
}

export type CompareVerdict = 'pending' | 'same' | 'different' | 'unknown'
/** 判定依据：size=大小不同 / digest=摘要比对 / too-large=超出上限 / digest-unavailable=摘要不可得 */
export type CompareReason = 'size' | 'digest' | 'too-large' | 'digest-unavailable' | null

export type CompareFilesInfo = {
  left: CompareSideInfo
  right: CompareSideInfo
  verdict: CompareVerdict
  reason: CompareReason
  /** 摘要算法（'sha1' / 'sha256'），用于摘要行的标题 */
  algo: string
  /** 摘要上限（MB），超限时用于提示文案插值 */
  maxSizeMB: number
}

@Component({
  selector: 'sftp-compare-files-dialog',
  template: `
    <div class="overlay" #overlayEl *ngIf="visible && data" tabindex="-1" (keydown)="onKeyDown($event)">
      <div class="compare-dialog">
        <div class="compare-header">
          <span class="compare-title">🔍 {{ i18n.t('compare.title') }}</span>
          <button type="button" class="compare-close" (click)="close.emit()"
                  [title]="i18n.t('app.close')">×</button>
        </div>

        <div class="compare-body">
          <ng-container *ngFor="let side of sides; let i = index">
            <div class="compare-col">
              <div class="compare-col-head">
                <span class="compare-side-tag">{{ i === 0 ? i18n.t('compare.thisPane') : i18n.t('compare.peerPane') }}</span>
                <span class="compare-host" [title]="side.hostLabel">{{ side.hostLabel }}</span>
              </div>
              <div class="compare-file-name" [title]="side.name">{{ side.name }}</div>
              <div class="compare-row">
                <span class="compare-k">{{ i18n.t('compare.size') }}</span>
                <span class="compare-v">{{ formatSize(side.size) }}</span>
              </div>
              <div class="compare-row">
                <span class="compare-k">{{ i18n.t('compare.modified') }}</span>
                <span class="compare-v">{{ formatDate(side.mtimeMs) }}</span>
              </div>
              <div class="compare-row">
                <span class="compare-k">{{ algoLabel }}</span>
                <span class="compare-v compare-digest" [title]="side.digest || ''">{{ side.digest || '—' }}</span>
              </div>
              <div class="compare-path" [title]="side.path">{{ side.path }}</div>
            </div>
          </ng-container>
        </div>

        <div class="compare-verdict"
             [class.v-same]="data.verdict === 'same'"
             [class.v-different]="data.verdict === 'different'"
             [class.v-unknown]="data.verdict === 'unknown'"
             [class.v-pending]="data.verdict === 'pending'">
          <span class="compare-verdict-icon">{{ verdictIcon }}</span>
          <span class="compare-verdict-text">{{ verdictText }}</span>
        </div>
        <div class="compare-hint" *ngIf="hintText">{{ hintText }}</div>

        <div class="compare-footer">
          <button type="button" (click)="close.emit()">{{ i18n.t('app.close') }}</button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .overlay {
      position: absolute; inset: 0;
      background: rgba(0,0,0,0.6);
      display: flex; align-items: center; justify-content: center;
      /* 高于查看器/编辑器（110），与删除/确认对话框同档（120） */
      z-index: 120;
      transition: none !important; animation: none !important;
      outline: none;
    }
    .overlay:focus { outline: none; }
    .compare-dialog {
      background: var(--_bg);
      border: 1px solid var(--_border);
      border-radius: 12px;
      /* 两侧摘要（sha1=40 hex / sha256=64 hex）必须能一行放下，否则用户要横向滚动比对 */
      width: min(780px, 96%);
      max-height: 86%;
      display: flex; flex-direction: column;
      box-shadow: 0 8px 32px rgba(0,0,0,0.2);
      box-sizing: border-box;
    }
    .compare-header {
      display: flex; align-items: center; gap: 8px;
      padding: 12px 14px; border-bottom: 1px solid var(--_border);
    }
    .compare-title { font-size: 15px; font-weight: 600; color: var(--_text); flex: 1; }
    .compare-close {
      border: none; background: transparent; color: var(--_text);
      font-size: 18px; line-height: 1; cursor: pointer; opacity: 0.6;
      padding: 2px 6px; border-radius: 4px;
    }
    .compare-close:hover { opacity: 1; background: var(--_hover, rgba(128,128,128,0.12)); }

    .compare-body {
      display: grid; grid-template-columns: 1fr 1fr; gap: 1px;
      background: var(--_border);
      overflow: auto;
    }
    .compare-col {
      background: var(--_bg);
      padding: 12px 14px;
      min-width: 0;
      display: flex; flex-direction: column; gap: 6px;
    }
    .compare-col-head { display: flex; align-items: baseline; gap: 8px; }
    .compare-side-tag {
      font-size: 11px; font-weight: 600; padding: 1px 6px; border-radius: 4px;
      background: var(--_hover, rgba(128,128,128,0.14)); color: var(--_text); opacity: 0.85;
      flex-shrink: 0;
    }
    .compare-host {
      font-size: 11px; color: var(--_text); opacity: 0.6;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .compare-file-name {
      font-size: 13px; font-weight: 600; color: var(--_text);
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .compare-row { display: flex; gap: 8px; font-size: 12px; line-height: 1.5; }
    .compare-k { color: var(--_text); opacity: 0.6; flex-shrink: 0; min-width: 64px; }
    .compare-v { color: var(--_text); word-break: break-all; }
    /* 摘要必须等宽，否则两侧字符宽度不同会让「逐位扫一眼」失效 */
    .compare-digest {
      font-family: var(--_font-mono, Consolas, 'Courier New', monospace);
      font-size: 11px;
      flex-shrink: 0;
    }
    .compare-path {
      font-size: 11px; color: var(--_text); opacity: 0.5;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      margin-top: 2px;
    }

    .compare-verdict {
      display: flex; align-items: flex-start; gap: 8px;
      padding: 10px 14px; font-size: 13px; font-weight: 600;
      border-top: 1px solid var(--_border);
      color: var(--_text);
    }
    .compare-verdict-icon { flex-shrink: 0; }
    .compare-verdict-text { line-height: 1.5; }
    .compare-verdict.v-same { color: #16a34a; }
    .compare-verdict.v-different { color: #dc2626; }
    .compare-verdict.v-unknown { color: #d97706; }
    .compare-verdict.v-pending { color: var(--_text); opacity: 0.75; font-weight: 400; }
    .compare-hint {
      padding: 0 14px 10px; font-size: 11px; line-height: 1.5;
      color: var(--_text); opacity: 0.6;
    }
    .compare-footer {
      display: flex; justify-content: flex-end; gap: 8px;
      padding: 10px 14px; border-top: 1px solid var(--_border);
    }
    .compare-footer button {
      padding: 4px 12px; border-radius: 6px;
      border: 1px solid var(--_border);
      background: var(--_content);
      color: var(--_text); cursor: pointer;
    }
    .compare-footer button:hover { background: var(--_hover, rgba(128,128,128,0.1)); }
  `],
})
export class SftpCompareFilesDialogComponent implements OnChanges, OnDestroy {
  @Input() visible = false
  @Input() data: CompareFilesInfo | null = null
  @Input() i18n!: SftpI18nService

  @Output() close = new EventEmitter<void>()

  @ViewChild('overlayEl', { static: false }) overlayEl?: ElementRef<HTMLDivElement>

  /** 打开前的焦点元素：关闭后还回去（模态结束后焦点停在 BODY 会让面板快捷键失灵） */
  private _prevFocus: HTMLElement | null = null
  private _focusTimer: ReturnType<typeof setTimeout> | null = null

  /** 模板用：两侧顺序固定为「本栏 → 对端」 */
  get sides(): CompareSideInfo[] {
    return this.data ? [this.data.left, this.data.right] : []
  }

  get algoLabel(): string {
    return this.data ? `${this.data.algo.toUpperCase()}` : ''
  }

  get verdictIcon(): string {
    switch (this.data?.verdict) {
      case 'same': return '✅'
      case 'different': return '❌'
      case 'unknown': return '⚠️'
      default: return '⏳'
    }
  }

  /**
   * ⚠ 这两个 getter 刻意**不引入局部变量**（不写 `const d = this.data`）。
   *   2026-11-24 实测：生产构建里 `const d = this.data; if (!d) return ''` 会被
   *   terser 压成 `if (!rr)`（rr 是另一个模块的上传函数）—— 局部名的折叠在模块
   *   拼接 + 顶层 mangle 下会指向错误的标识符，卫语句静默失效。直写 this.data
   *   既不改语义，也让这类折叠没有可下手的中间变量。
   */
  get verdictText(): string {
    if (!this.data) return ''
    switch (this.data.verdict) {
      case 'pending': return this.i18n.t('compare.computing')
      case 'same': return this.i18n.t('compare.same')
      case 'different':
        return this.data.reason === 'size' ? this.i18n.t('compare.differentBySize') : this.i18n.t('compare.different')
      default:
        return this.data.reason === 'too-large'
          ? this.i18n.t('compare.tooLarge', { size: String(this.data.maxSizeMB) })
          : this.i18n.t('compare.unavailable')
    }
  }

  /** 结论下方的补充说明（只在需要解释时出现） */
  get hintText(): string {
    if (!this.data) return ''
    if (this.data.verdict === 'different' && this.data.reason === 'size') {
      return this.i18n.t('compare.sizeHint', { a: formatSize(this.data.left.size), b: formatSize(this.data.right.size) })
    }
    if (this.data.verdict === 'unknown' && this.data.reason === 'too-large') {
      return this.i18n.t('compare.tooLargeHint', { size: String(this.data.maxSizeMB) })
    }
    if (this.data.verdict === 'unknown') {
      return this.i18n.t('compare.unavailableHint')
    }
    if (this.data.verdict === 'same') {
      // 只有摘要真正参与判定时才说「按内容判定」（大小不同早退的分支到不了这里）
      return this.data.reason === 'digest'
        ? this.i18n.t('compare.sameHint', { algo: this.data.algo.toUpperCase() })
        : ''
    }
    return ''
  }

  formatSize = formatSize
  formatDate = formatDate

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['visible']) return
    if (this._focusTimer) { clearTimeout(this._focusTimer); this._focusTimer = null }
    if (this.visible) {
      const active = document.activeElement as HTMLElement | null
      this._prevFocus = active && active !== document.body ? active : null
      // 焦点落到遮罩：Esc 关闭立即可用，且不抢「复制摘要」这类未来扩展的默认焦点
      this._focusTimer = setTimeout(() => {
        this._focusTimer = null
        this.overlayEl?.nativeElement?.focus()
      })
    } else {
      this._restoreFocus()
    }
  }

  ngOnDestroy(): void {
    if (this._focusTimer) { clearTimeout(this._focusTimer); this._focusTimer = null }
    this._restoreFocus()
  }

  private _restoreFocus(): void {
    try {
      if (this._prevFocus?.isConnected) this._prevFocus.focus({ preventScroll: true })
    } catch { /* ignore */ }
    this._prevFocus = null
  }

  /** Esc 关闭；Enter 也关闭（纯信息框，没有第二个可选动作）；Tab 焦点陷阱由 helper 收口 */
  onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') { event.preventDefault(); this.close.emit(); return }
    handleOverlayKeydown(event, this.overlayEl?.nativeElement, {
      onEnter: () => this.close.emit(),
    })
  }
}
