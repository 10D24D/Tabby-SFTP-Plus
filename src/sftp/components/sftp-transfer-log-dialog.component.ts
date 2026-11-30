/**
 * SFTP+ 传输日志对话框（从主面板抽离）
 * 创建人：DD1024z + Hy3 preview
 * 创建时间：2026-06-21
 * 修改人：DD1024z + Hy4 flash
 * 修改时间：2026-11-26 — 同日第四追加（用户「没记录时也保持高度，关闭按钮别跳」）：
 *              对话框 height:auto → min(520px,100%) 固定默认高度；同时 .log-list
 *              flex:1 1 auto / min-height:80px → 1 1 0 / 0（否则 flex 项撑开父级、
 *              height 失效，无头实测 50 条时涨到 1732px）。日志多寡不再改变对话框高度，
 *              内容超出由 .log-list 滚动。用户自定义尺寸（inline style）仍优先。
 *              同日第三追加（用户「无法拖拽、最大化有动效」）：
 *              ① .log-dialog 加 position:relative —— 手柄原来 absolute 相对 overlay
 *              （铺满面板），跑到面板右下角而非对话框右下角 ⇒ 点不到（无头实测手柄
 *              right=1000 而 dialog right=751）；手柄 z-index 5→101 防被主面板
 *              .resize-layer(50) 的 rh-se 抢 mousedown。
 *              ② 去掉 .dialog 的 width/height 0.2s transition —— 对齐主面板，最大化/还原瞬间完成。
 *              同日再追加（用户「0 条记录也卡、还能缩成一条缝」）：
 *              原生 resize:both 换成自定义拖拽手柄 + rAF 节流（每帧最多写一次 style），
 *              彻底绕开 Electron 下原生 resize 的逐帧重排；硬最小尺寸 360×200（原
 *              min-width:min(280px,100%) 在窄容器下等于没有下限）。松手存 localStorage、
 *              打开时恢复。上一版 content-visibility 保留（日志多时仍有益）。
 *              上一版：resize 卡顿优化 —— 数百条日志时外层 resize:both 每帧重排整列，
 *              给 .log-entry 加 content-visibility:auto + contain-intrinsic-size:auto 30px
 *              （视口外行跳过渲染；无头实测 300 行 6.04ms/帧 → 1.66ms/帧）；
 *              并移除 .log-list 的 resize:vertical（与外层嵌套、拖动目标含混）。
 *              2026-11-25 — 同日第三追加：右键删除菜单避开全局 .danger（红底 !important +
 *              深红字 = 红底红字 1.18:1），改用 log-ctx-item--delete 亮红字 + 透明底（6.01:1）。
 *              上一条：移除操作类型筛选下拉里的「编辑保存 / 编辑加载」两项；
 *              历史 edit-* 记录按方向归并显示为「上传 / 下载」（isUploadLike / isDownloadLike），
 *              filter() 同步归并，内部 operation 值与 i18n 文案保留给历史兼容。
 *              上一条：状态图标改为「retryResult=success 也显 ✓」，
 *              消除「✓ 已重试成功」绿标与红色 ✗ 并存的困惑；新增 autoRetryConflict 橙色提示标签。
 *              首条：传输记录条目新增「自动重试 2/3 次」标签（log-auto-retry-tag，主题色描边）：
 *              次数由自动重试调度处写回日志字段，与手动重试的「已重试成功」绿色标签区分。
 *              2026-10-13 — P1 修复：补 Tab 焦点陷阱（overlay 加 #overlayRef/tabindex/
 *              (keydown) 收口到 dialog-focus helper）——此前无任何键盘处理，Shift+Tab
 *              可逃逸到背景控件，在模态背后触发暂停/取消传输的幽灵交互。Esc 由宿主
 *              Esc 栈处理（showTransferLog 分支）。
 *              2026-11-24 — 状态下拉新增「传输中」选项（value=pending）：面板已记录 pending 条目，
 *              筛选需能单独只看进行中的任务（含尚未开传的队列中条目）。
 *              2026-11-24 — 「队列中」状态区分 + 失败重试按钮：pending 条目经 _isQueuedEntry
 *              细分——队列中显示灰色静态「⏳ 队列中」标签（.log-queued-tag）、状态图标
 *              挂 queued 类静态灰（无橙色呼吸动画）、tooltip 为「队列中」、不渲染实时
 *              进度区，修复排队条目误显示沙漏「传输中」的问题；失败的上传/下载（含
 *              编辑器 edit-upload/edit-download 回传）条目新增 ↻ 重试按钮（.btn-log-retry，
 *              _retryState 白名单——remote-copy/local-copy 依赖双端会话不提供），点击
 *              emit retryTransfer 交面板处理。
 *              ★ 同日追加：重试按钮改「三态」——_retryState 返回 idle/in-flight/retried-ok：
 *              in-flight（同目标仍在传输，含本次重试已发起）显示静态 ⏳，点击由面板提示
 *              「正在重试中，请稍候」；retried-ok（源条目 retryResult=success）隐藏 ↻ 改显
 *              「✓ 已重试成功」——重试成功后不再允许对同一条旧记录重复发起。
 *              ★ 同日追加（用户：「队列中，不用特意『⏳ 队列中』显示吧，把现有的 ⌛️ 图标
 *              换成 ⏰️ 就好了？」）：删掉 .log-queued-tag 文字标签，队列中改由右侧状态图标
 *              ⏰（静态、灰、tooltip「队列中」）单独表达——一行里不再重复出现「队列中」。
 *              2026-11-24（用户诉求）— 条目右键菜单：右键单条记录可删除该条。pending 条目
 *              菜单项置灰（与「清除」按钮只算已结束记录同口径）；删除走 @Output deleteEntry
 *              → 面板 transferLog.remove(id)（自带 tombstone，不会被 save() 合并复活）。
 *              2026-09-26 — 传输方式标签（tag-tar/tag-sftp）作为**基准配色**保 留，并补
 *              font-weight:600 与「传输中」面板（sftp-transfer-queue）对齐为逐字一致的样式
 *              （原先同名字段两处两套色：此处 📦青 #26c6da，那边 📦绿 #22c55e）
 *              ★ 同日： 「清除」按钮在无「可清除记录」时禁用：新增 clearableCount 输入
 *              （由父组件按「该连接下已结束的记录数」计算），一条记录都没有、或剩下的
 *              全是正在传输中的 pending 条目时都不可点——点了也清不掉任何东西
 *              2026-09-21 — 多拆分窄窗：对话框宽高约束在面板内（对齐 file-dialog 的 max 100%），避免 620px/85vh 被裁切
 *              2026-09-20 — A8 审计修复：删除死输入 isZh（父模板从未传入、模板亦未使用）
 *              2026-09-20 — 路径箭头仅加粗加大，去掉彩色标签底
 *              2026-09-20 — 传输方式标签增加 SFTP；与进度条统一展示
 *              2026-09-07 — issue #15+：渲染 skippedAsDuplicate 徽章，区分「真的下载/上传了」与「内容相同自动跳过」
 */
import { Component, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges, ViewChild } from '@angular/core'

import { SftpI18nService } from '../../services/sftp-i18n.service'
import { handleOverlayKeydown } from './dialog-focus'
import type { TransferLogEntry } from '../../services/sftp-transfer-log.service'
import type { PanelTransferItem } from '../core/panel-types'
import {
  formatDuration,
  formatFailReason as formatFailReasonFn,
  formatLogTime,
  formatSize,
  formatSpeedFromSize,
  getLogFileName,
  isUploadLikeOperation,
} from '../core/file-utils'
import { onFileDialogOverlayWheel, onFileDialogScrollableWheel } from './file-dialog-wheel'

@Component({
  selector: 'sftp-transfer-log-dialog',
  template: `
    <div class="overlay" #overlayEl *ngIf="visible" tabindex="-1" (keydown)="onOverlayKeydown($event)" (wheel)="onOverlayWheel($event)"
         (mousedown)="onOverlayMousedown($event)" (contextmenu)="closeEntryMenu()">
      <!-- ★ 2026-11-26（Hy4 flash）：原生 resize:both 在 Electron 下逐帧同步重排整面板
           （0 条日志也卡），改用自定义手柄 + rAF 节流；同时给硬最小尺寸。 -->
      <div class="dialog log-dialog" #dialogEl [class.is-maximized]="maximized" (wheel)="onScrollableWheel($event)">
        <div class="dialog-title" (dblclick)="toggleMaximize()">
          <span>{{ i18n.t('transfer.log') }}</span>
          <div class="dialog-title-actions">
            <!-- ★ 2026-11-24（用户：「突然出现合计速度会让界面抖动」）：合计速度移入标题栏右侧——
                 工具栏是 flex-wrap 容器，把它塞在那里会让「出现/消失」直接改变工具栏行数（对话框改高）。
                 标题栏高度固定，且右侧空间充裕，数字宽度变化不会带动其他控件位移。 -->
            <span *ngIf="totalSpeedText as ts" class="log-total-speed">{{ i18n.t('transfer.totalSpeed') }} {{ ts }}</span>
            <!-- ★ 2026-11-23：最大化/还原按钮 -->
            <button class="btn-link dialog-action-btn" (click)="toggleMaximize()"
                    [title]="maximized ? i18n.t('app.restore') : i18n.t('app.maximize')">
              <!-- ★ 2026-11-23：最大化 = 单一方框（与 SFTP+ 主面板一致） -->
              <svg *ngIf="!maximized" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round">
                <rect x="3.2" y="3.2" width="9.6" height="9.6" rx="1"/>
              </svg>
              <!-- ★ 2026-11-23：还原 = 两个重叠矩形（前框 + 后框的上边+右边，与 SFTP+ 主面板一致） -->
              <svg *ngIf="maximized" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round">
                <rect x="3.2" y="5.6" width="7.2" height="7.2" rx="0.9"/>
                <path d="M5.6 3.2H12.8V10.4"/>
              </svg>
            </button>
            <!-- ★ 2026-11-23：关闭按钮改用 SVG，与最大化图标大小对齐 -->
            <button class="btn-link dialog-close" (click)="close.emit()" [title]="i18n.t('app.close')">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round">
                <path d="M4.2 4.2l7.6 7.6"/>
                <path d="M11.8 4.2l-7.6 7.6"/>
              </svg>
            </button>
          </div>
        </div>
        <div class="log-toolbar">
          <select [(ngModel)]="filterProfile" (ngModelChange)="filterProfileChange.emit($event)">
            <option value="">{{ i18n.t('filter.allProfiles') }}</option>
            <option *ngFor="let p of profileNames" [value]="p">{{ p }}</option>
          </select>
          <select [(ngModel)]="filterOp" (ngModelChange)="filterOpChange.emit($event)">
            <option value="">{{ i18n.t('filter.allOps') }}</option>
            <option value="upload">{{ i18n.t('transfer.upload') }}</option>
            <option value="download">{{ i18n.t('transfer.download') }}</option>
            <!-- ★ 2026-11-25（Hy4 flash）：编辑器保存已按「上传」记账、打开不再记传输，
                 故不再提供「编辑保存/编辑加载」筛选项。历史 edit-* 记录由 filter() 按方向
                 归并到「上传/下载」，仍可查到；徽标也显示「上传/下载」。 -->
            <option value="remote-copy">{{ i18n.t('transfer.remote-copy') }}</option>
            <option value="local-copy">{{ i18n.t('transfer.local-copy') }}</option>
          </select>
          <select [(ngModel)]="filterStatus" (ngModelChange)="filterStatusChange.emit($event)">
            <option value="">{{ i18n.t('filter.allStatus') }}</option>
            <!-- ★ 2026-11-24：新增「传输中」——记录面板已能实时显示进行中的条目，筛选必须能单独看它们 -->
            <option value="pending">{{ i18n.t('transfer.inProgress') }}</option>
            <option value="success">{{ i18n.t('log.success') }}</option>
            <option value="failed">{{ i18n.t('log.failed') }}</option>
          </select>
          <select [(ngModel)]="filterTimeRange" (ngModelChange)="filterTimeRangeChange.emit($event)">
            <option value="">{{ i18n.t('filter.allTime') }}</option>
            <option value="today">{{ i18n.t('filter.today') }}</option>
            <option value="7d">{{ i18n.t('filter.last7Days') }}</option>
            <option value="30d">{{ i18n.t('filter.last30Days') }}</option>
            <option value="custom">{{ i18n.t('filter.customRange') }}</option>
          </select>
          <ng-container *ngIf="filterTimeRange === 'custom'">
            <label class="log-date-field">
              <span>{{ i18n.t('filter.dateFrom') }}</span>
              <input type="date" [ngModel]="filterDateFrom" (ngModelChange)="filterDateFromChange.emit($event)" />
            </label>
            <label class="log-date-field">
              <span>{{ i18n.t('filter.dateTo') }}</span>
              <input type="date" [ngModel]="filterDateTo" (ngModelChange)="filterDateToChange.emit($event)" />
            </label>
          </ng-container>
          <select [(ngModel)]="_exportSelectValue" (ngModelChange)="onExportSelect($event)" title="导出">
            <option value="" disabled>{{ i18n.t('app.export') }}</option>
            <option value="json">JSON</option>
            <option value="csv">CSV</option>
          </select>
          <!-- ★ 2026-09-26：没有「可清除记录」时禁用（无记录 / 只剩下正在传输中的） -->
          <button (click)="clear.emit()" class="danger" [disabled]="!clearableCount">{{ i18n.t('app.clear') }}</button>
          <button *ngIf="activeTransferCount" (click)="showTransfers.emit()" class="btn-transfers-toggle">
            {{ (transfersHidden || transfersMinimized) ? '▸' : '▾' }} {{ i18n.t('transfer.inProgress') }} ({{ activeTransferCount }})
          </button>
        </div>
        <div class="log-list" (wheel)="onScrollableWheel($event)" (scroll)="closeEntryMenu()">
          <div class="log-empty" *ngIf="!entries.length">
            <span>{{ emptyLabel }}</span>
          </div>
          <!-- ★ 2026-11-24（用户诉求）：条目右键菜单——右键单条记录可删除该条。
               *ngFor 条目本身不绑 click，右键不会影响别的交互；
               pending（传输中/队列中）条目的菜单项置灰，与「清除」按钮只算已结束记录同口径。 -->
          <div class="log-entry" *ngFor="let entry of entries; trackBy: trackById"
               (contextmenu)="onEntryContextMenu(entry, $event)">
            <div class="log-row-main">
              <!-- ★ 2026-11-25（Hy4 flash）：操作标签统一按方向显示 —— 历史 edit-* 记录也归入
                   「上传/下载」，不再出现「编辑保存/编辑加载」字样（内部 operation 值保留，
                   供重试方向映射与历史数据兼容）。 -->
              <span class="log-op-badge"
                    [class.op-upload]="isUploadLike(entry)"
                    [class.op-download]="isDownloadLike(entry)"
                    [class.op-copy]="entry.operation === 'remote-copy' || entry.operation === 'local-copy'"
                    [class.op-other]="entry.operation !== 'upload' && entry.operation !== 'download' && entry.operation !== 'edit-upload' && entry.operation !== 'edit-download' && entry.operation !== 'remote-copy' && entry.operation !== 'local-copy'">
                {{ isUploadLike(entry) ? i18n.t('transfer.upload') : (isDownloadLike(entry) ? i18n.t('transfer.download') : (i18n.t('transfer.' + entry.operation) || entry.operation)) }}
              </span>
              <span class="log-filename" [title]="isUploadLike(entry) ? entry.localPath + ' → ' + entry.remotePath : entry.remotePath + ' → ' + entry.localPath">
                {{ getLogFileName(entry) }}
              </span>
              <span class="log-meta">
                <!-- ★ 2026-09-03 / 2026-09-20：目录/文件传输方式标签（SFTP / 快速 / tar） -->
                <span *ngIf="entry.transferMode === 'sftp'" class="log-mode-tag tag-sftp" [title]="i18n.t('log.modeSftp')">⇄ {{ i18n.t('log.modeSftp') }}</span>
                <span *ngIf="entry.transferMode === 'tar'" class="log-mode-tag tag-tar" [title]="i18n.t('log.modeTar')">📦 {{ i18n.t('log.modeTar') }}</span>
                <span *ngIf="!entry.transferMode && entry.fileCount > 0" class="log-mode-tag tag-count">{{ i18n.t('log.fileCount', { n: entry.fileCount }) }}</span>
                <span *ngIf="entry.size != null" class="log-size">{{ formatSize(entry.size) }}</span>
                <!-- ★ 修复：传输进行中不显示速度/耗时（duration=0 算出 Infinity/NaN） -->
                <span *ngIf="!entry.pending && entry.size && entry.duration" class="log-speed">{{ formatSpeedFromSize(entry.size, entry.duration) }}</span>
                <span *ngIf="!entry.pending && entry.duration != null" class="log-duration">{{ formatDuration(entry.duration) }}</span>
                <!-- ★ 2026-11-23：进行中的任务显示实时进度 -->
                <ng-container *ngIf="entry.pending">
                  <!-- ★ 只在没有实时数据时显示"传输中"标签（有实时数据时沙漏图标已足够） -->
                  <span *ngIf="!_findActiveTransfer(entry)" class="log-pending-tag">{{ i18n.t('transfer.inProgress') }}</span>
                  <ng-container *ngIf="_findActiveTransfer(entry) as t">
                    <!-- ★ 2026-11-24：队列中（尚未开传）不显示速度/百分比/剩余——那些数字属于「传输中」，
                         排队时全为空还会残留「剩余时间」字样。
                         ★ 同日（用户要求）：不再写「⏳ 队列中」文字标签（同一行里啰嗦且重复），
                         只由右侧状态图标 ⏰ + tooltip 表达 -->
                    <span *ngIf="!t.queued" class="log-live-progress">
                      <span class="log-live-speed">{{ _formatSpeed(t) }}</span>
                      <span class="log-live-pct">{{ _formatProgress(t) }}</span>
                      <span class="log-live-remaining">{{ i18n.t('transfer.remaining') }} {{ _formatRemaining(t) }}</span>
                      <!-- ★ 2026-11-23：进行中的任务支持暂停/恢复/取消 -->
                      <button *ngIf="!t.paused" class="btn-log-pause" (click)="pauseTransfer.emit(t)" [title]="i18n.t('transfer.pause')">⏸</button>
                      <button *ngIf="t.paused" class="btn-log-resume" (click)="resumeTransfer.emit(t)" [title]="i18n.t('transfer.resume')">▶</button>
                      <button *ngIf="t.isFolder" class="btn-log-cancel-current" (click)="cancelTransfer.emit(t)" [title]="i18n.t('transfer.cancelCurrent')">⏹</button>
                      <button *ngIf="!t.isFolder" class="btn-log-cancel" (click)="cancelTransfer.emit(t)" [title]="i18n.t('transfer.cancel')">⏹</button>
                      <button *ngIf="t.isFolder" class="btn-log-cancel" (click)="cancelTransfer.emit(t)" [title]="i18n.t('transfer.cancelAll')">✕</button>
                    </span>
                    <!-- ★ 队列中无流可暂停，只保留取消按钮（与底部传输面板的 queued 行一致） -->
                    <ng-container *ngIf="t.queued">
                      <button *ngIf="!t.isFolder" class="btn-log-cancel" (click)="cancelTransfer.emit(t)" [title]="i18n.t('transfer.cancel')">⏹</button>
                      <button *ngIf="t.isFolder" class="btn-log-cancel" (click)="cancelTransfer.emit(t)" [title]="i18n.t('transfer.cancelAll')">✕</button>
                    </ng-container>
                  </ng-container>
                </ng-container>
                <!-- ★ 2026-09-07 issue #15+：内容已确认相同 → 自动跳过；与 success ✓ 区分，避免「重复拖同文件看不到任何反馈」 -->
                <span *ngIf="entry.skippedAsDuplicate" class="log-skipped-tag" [title]="i18n.t('transfer.skippedAsDuplicate')">⏭ {{ i18n.t('transfer.skippedAsDuplicate') }}</span>
                <!-- ★ 2026-11-25（Hy4 flash）：自动重试次数（stall 超时与适配器真失败都写这个字段）。
                     只在发生过自动重试时显示，成功/失败记录都保留，方便确认自动重试有没有真的跑。 -->
                <span *ngIf="entry.autoRetryAttempts" class="log-auto-retry-tag"
                      [title]="i18n.t('transfer.autoRetryBadge', { count: entry.autoRetryAttempts, limit: entry.autoRetryLimit || 0 })">
                  ↻ {{ i18n.t('transfer.autoRetryBadge', { count: entry.autoRetryAttempts, limit: entry.autoRetryLimit || 0 }) }}
                </span>
                <!-- ★ 2026-11-25（Hy4 flash）：自动重试发现目标同名时打这个标记（后台不弹框打断用户） -->
                <span *ngIf="entry.autoRetryConflict" class="log-conflict-tag"
                      [title]="i18n.t('transfer.autoRetryConflictTag')">
                  ⚠ {{ i18n.t('transfer.autoRetryConflictTag') }}
                </span>
                <!-- ★ 2026-11-24：失败任务重试——三态：可重试 ↻ / 正在重试 ⏳ / 已重试成功 ✓。
                     in-flight 时仍 emit（由面板给「正在重试中」提示），不会重复发起。 -->
                <ng-container [ngSwitch]="_retryState(entry)">
                  <button *ngSwitchCase="'idle'" class="btn-log-retry" (click)="retryTransfer.emit(entry)"
                          [title]="i18n.t('transfer.retry')">↻</button>
                  <button *ngSwitchCase="'in-flight'" class="btn-log-retry busy" (click)="retryTransfer.emit(entry)"
                          [title]="i18n.t('transfer.retryInFlight')">⏳</button>
                  <span *ngSwitchCase="'retried-ok'" class="log-retried-tag"
                        [title]="i18n.t('transfer.retriedOk')">✓ {{ i18n.t('transfer.retriedOk') }}</span>
                </ng-container>
              </span>
              <!-- ★ 2026-11-25（Hy4 flash）：重试成功后状态图标也变 ✓ —— 原实现只看 entry.success
                   （源失败记录始终 false），于是「✓ 已重试成功」绿标和右边红色 ✗ 同时出现，用户以为没成功。 -->
              <span class="log-status-icon"
                    [class.success]="!entry.pending && !entry.skippedAsDuplicate && (entry.success || entry.retryResult === 'success')"
                    [class.failed]="!entry.pending && !entry.success && entry.retryResult !== 'success'"
                    [class.pending]="entry.pending && !_isQueuedEntry(entry)"
                    [class.queued]="_isQueuedEntry(entry)"
                    [class.skipped]="!!entry.skippedAsDuplicate"
                    [title]="_statusTitle(entry)">
                {{ entry.pending ? (_isQueuedEntry(entry) ? '⏰' : '⏳') : (entry.skippedAsDuplicate ? '⏭' : ((entry.success || entry.retryResult === 'success') ? '✓' : '✗')) }}
              </span>
            </div>
            <div class="log-row-paths">
              <!-- ★ issue #27：远程互传/本地复制——两端同类型，显式展示源/目标完整路径与两端主机标签 -->
              <ng-container *ngIf="entry.operation === 'remote-copy' || entry.operation === 'local-copy'">
                <span class="log-path-host" *ngIf="entry.srcHostLabel" [title]="entry.srcHostLabel">{{ entry.srcHostLabel }}</span>
                <span class="log-path-line" [title]="entry.srcPath">{{ endpointIcon(entry) }} {{ entry.srcPath }}</span>
                <span class="log-path-arrow" aria-hidden="true">→</span>
                <span class="log-path-host" *ngIf="entry.dstHostLabel" [title]="entry.dstHostLabel">{{ entry.dstHostLabel }}</span>
                <span class="log-path-line" [title]="entry.dstPath">{{ endpointIcon(entry) }} {{ entry.dstPath }}</span>
              </ng-container>
              <ng-container *ngIf="entry.operation !== 'remote-copy' && entry.operation !== 'local-copy' && isUploadLike(entry)">
                <span class="log-path-line" [title]="entry.localPath">🖥 {{ entry.localPath }}</span>
                <!-- ★ 2026-09-20：仅加粗加大 →，不加彩色标签底（用户反馈标签形态更难看） -->
                <span class="log-path-arrow" aria-hidden="true">→</span>
                <span class="log-path-line" [title]="entry.remotePath">🌐 {{ entry.remotePath }}</span>
              </ng-container>
              <ng-container *ngIf="entry.operation !== 'remote-copy' && entry.operation !== 'local-copy' && !isUploadLike(entry)">
                <span class="log-path-line" [title]="entry.remotePath">🌐 {{ entry.remotePath }}</span>
                <span class="log-path-arrow" aria-hidden="true">→</span>
                <span class="log-path-line" [title]="entry.localPath">🖥 {{ entry.localPath }}</span>
              </ng-container>
              <span class="log-time" *ngIf="entry.startTime">{{ formatLogTime(entry.timestamp) }}</span>
            </div>
            <!-- ★ 2026-11-23：进行中的任务显示进度条（队列中尚无进度，不渲染） -->
            <div *ngIf="entry.pending && !_isQueuedEntry(entry) && _findActiveTransfer(entry) as t" class="log-progress-bar-container">
              <div class="log-progress-bar" [style.width.%]="(t.bytesTotal ? (t.bytesDone / t.bytesTotal * 100) : 0)"></div>
            </div>
          </div>
        </div>
        <div class="dialog-buttons">
          <span class="log-count">{{ countLabel }}</span>
          <button (click)="close.emit()">{{ i18n.t('app.close') }}</button>
        </div>
        <!-- ★ 2026-11-26（Hy4 flash）：自定义缩放手柄（替代原生 resize:both） -->
        <div class="dialog-resize-handle" *ngIf="!maximized"
             (mousedown)="onResizeStart($event)" title="Resize"></div>
      </div>
      <!-- ★ 2026-11-24：条目右键菜单（自绘轻量菜单）。
           ⛔ 不用原生菜单/原生 confirm：Electron 关闭原生弹层后焦点链不归还渲染进程
              （见 clearLog 头部注释，electron#31917）。
           定位用 position: fixed（视口坐标，与 event.clientX/Y 同基准）。
           关闭时机：点击菜单外（overlay mousedown）、右键别处（overlay contextmenu）、
           列表滚动（.log-list scroll）、Esc（onOverlayKeydown 优先处理）。 -->
      <div *ngIf="_ctxMenu as m" class="log-ctx-menu" [style.left.px]="m.x" [style.top.px]="m.y"
           (mousedown)="$event.stopPropagation()"
           (contextmenu)="$event.preventDefault(); $event.stopPropagation()">
        <!-- ★ 2026-11-25（Hy4 flash）：⛔ 别用全局 .danger —— styles.ts 有
             .sftp-root .danger { background:#d32f2f !important }，会把菜单项染成红底，
             与本菜单的深红字叠加成「红底红字看不清」（用户实测截图）。改用专用类。 -->
        <button class="log-ctx-item log-ctx-item--delete" [disabled]="!!m.entry.pending"
                [title]="m.entry.pending ? i18n.t('transfer.deleteEntryDisabled') : ''"
                (click)="requestDelete()">
          {{ i18n.t('transfer.deleteEntry') }}
        </button>
      </div>
    </div>
  `,
  styles: [`
    .overlay {
      position: absolute; inset: 0;
      background: rgba(0,0,0,0.6);
      display: flex; align-items: center; justify-content: center; z-index: 100;
      transition: none !important; animation: none !important;
    }
    .dialog {
      background: var(--_bg);
      border: 1px solid var(--_border);
      border-radius: 10px; padding: 16px; min-width: 280px; max-width: 92vw;
      box-shadow: 0 8px 32px rgba(0,0,0,0.15);
      /* ★ 2026-11-26（Hy4 flash）：去掉 width/height 的 0.2s 动效 —— 对齐 SFTP+ 主面板，
         最大化/还原瞬间完成（用户明确不要「慢慢变大变小」）。 */
    }
    .dialog.is-maximized {
      width: 100% !important;
      max-width: 100% !important;
      height: 100% !important;
      border-radius: 0;
      /* ★ 2026-11-23：最大化时减少 padding，给内容更多空间 */
      padding: 12px;
    }
    .dialog-title {
      display: flex; align-items: center; justify-content: space-between;
      font-weight: 700; margin-bottom: 10px; font-size: 14px;
      flex-shrink: 0;
    }
    /* ★ 2026-11-24：合计速度（标题栏右侧）——nowrap + 固定字号，出现/消失不参与工具栏 wrap，
       不会把对话框高度改一行 */
    .log-total-speed {
      font-weight: 600; font-size: 12px; white-space: nowrap;
      opacity: 0.85; padding: 0 4px; flex-shrink: 0;
    }
    .dialog-title-actions {
      display: flex; align-items: center; gap: 2px;
      margin-left: auto; /* ★ 确保靠右对齐 */
    }
    .dialog-action-btn {
      width: 28px; height: 28px; padding: 0;
      display: inline-flex; align-items: center; justify-content: center;
      border-radius: 4px; cursor: pointer;
      color: var(--_text); opacity: 0.6;
      border: none; background: transparent;
    }
    .dialog-action-btn:hover { opacity: 1; background: var(--_hover, rgba(128,128,128,0.1)); }
    .dialog-action-btn svg { width: 12px; height: 12px; }
    .dialog-close {
      font-size: 18px; line-height: 1; padding: 0;
      width: 28px; height: 28px;
      display: inline-flex; align-items: center; justify-content: center;
      border-radius: 4px; cursor: pointer;
      color: var(--_text); opacity: 0.6;
      border: none; background: transparent;
    }
    .dialog-close:hover { opacity: 1; background: rgba(244,67,54,0.12); color: #f44336; }
    /* ★ 2026-11-23：关闭按钮 SVG 图标 */
    .dialog-close svg { width: 14px; height: 14px; }
    .dialog-buttons {
      display: flex; justify-content: space-between; align-items: center;
      gap: 8px; padding-top: 10px;
      flex-shrink: 0;
    }
    .dialog-buttons button {
      padding: 4px 12px; border-radius: 6px;
      border: 1px solid var(--_border);
      background: var(--_content);
      color: var(--_text); cursor: pointer;
    }
    .dialog-buttons button.danger { color: var(--_text); }
    .dialog-buttons button:hover { background: var(--_hover, rgba(128,128,128,0.1)); }
    .log-dialog {
      /* ★ 2026-11-26（Hy4 flash）：position:relative 是自定义缩放手柄的定位基准 ——
         原来手柄 absolute 相对的是 overlay（铺满整个面板），跑到面板右下角而非对话框右下角，
         点不到（用户「无法拖拽调整」）。 */
      position: relative;
      /* ★ 2026-09-21：宽高相对面板 overlay（absolute inset:0），禁止再用 620px/85vh 视口基准——
         Tabby 多拆分时面板远小于视口，否则标题与关闭钮会被 panelHost overflow 裁掉。 */
      /* ★ 2026-11-24（用户要求）：默认宽度 720px → 920px。工具栏 7 个控件 + 合计速度在 720 下
         已经贴边，容器一大就能少一次 wrap；面板窄时仍由 100% / max-width 自动收敛。 */
      width: min(920px, 100%);
      /* ★ 2026-11-26（Hy4 flash）：硬最小尺寸 —— 原 min-width:min(280px,100%) 在窄容器下
         会跟着缩到容器宽（等于没有下限，截图里能缩成一条缝）。改固定 px 并 clamp 到容器。 */
      min-width: min(360px, 100%);
      min-height: 200px;
      max-width: 100%;
      max-height: 100%;
      /* ★ 2026-11-26（Hy4 flash）：固定默认高度 —— 原来 height:auto 让对话框随日志条数
         伸缩（0 条时矮、几条时高），底部关闭按钮上下跳、用户每次要重新定位。
         改为 min(520px, 容器高)：大容器恒定 520px；小容器按容器收敛而不溢出。
         内容超出由 .log-list 的 overflow-y:auto 滚动，对话框高度不变。
         ⚠ 用户拖过尺寸后 inline style 会覆盖本值（_restoreCustomSize 恢复用户尺寸），符合预期。 */
      height: min(520px, 100%);
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      /* resize: both 已移除 —— 改用 .dialog-resize-handle + rAF 节流 */
      overscroll-behavior: contain;
      scrollbar-width: thin;
      scrollbar-color: var(--_scroll-thumb, rgba(128,128,128,0.35)) var(--_scroll-track, rgba(128,128,128,0.08));
    }
    /* ★ 2026-11-26（Hy4 flash）：自定义缩放手柄 —— 右下角，与主面板 .rh-se 同观感 */
    .dialog-resize-handle {
      position: absolute; right: 0; bottom: 0; width: 16px; height: 16px;
      /* ★ z-index 高于主面板 .resize-layer(50) 的 rh-se，避免右下角被抢走 mousedown */
      cursor: nwse-resize; z-index: 101;
    }
    .dialog-resize-handle::after {
      content: ''; position: absolute; right: 3px; bottom: 3px; width: 9px; height: 9px;
      border-right: 2px solid var(--_border); border-bottom: 2px solid var(--_border); opacity: 0.6;
    }
    .dialog-resize-handle:hover::after { opacity: 1; border-color: var(--_primary); }
    .log-toolbar { display: flex; gap: 8px; align-items: center; margin-bottom: 10px; font-size: 13px; flex-wrap: wrap; flex-shrink: 0; }
    .log-toolbar select {
      padding: 4px 8px; border-radius: 4px;
      border: 1px solid var(--_border);
      background: var(--_content);
      color: var(--_text); font-size: 12px; outline: none;
      cursor: pointer;
    }
    .log-toolbar select:focus,
    .log-toolbar select:focus-visible {
      border-color: var(--_primary) !important;
      box-shadow: 0 0 0 1px var(--_primary) !important;
      outline: none !important;
    }
    .log-toolbar button {
      padding: 4px 10px; border-radius: 4px;
      border: 1px solid var(--_border);
      background: var(--_content);
      color: var(--_text); cursor: pointer; font-size: 12px;
    }
    .log-toolbar button.danger { color: var(--_text); }
    /* ★ 2026-09-26：禁用的「清除」（一条记录都没有 / 只剩下正在传输中的）不可点，
       hover 也不应给出可点暗示 */
    .log-toolbar button:disabled { opacity: 0.4; cursor: not-allowed; }
    .log-toolbar button:hover:not(:disabled) { background: var(--_hover, rgba(128,128,128,0.1)); }
    .log-count {
      font-size: 12px;
      color: var(--_text);
      opacity: 0.55;
      white-space: nowrap;
    }
    .log-date-field {
      display: inline-flex; align-items: center; gap: 4px;
      font-size: 12px; color: var(--_text); opacity: 0.8;
    }
    .log-date-field input[type="date"] {
      padding: 3px 6px; border-radius: 4px;
      border: 1px solid var(--_border);
      background: var(--_content);
      color: var(--_text); font-size: 12px; outline: none;
      font-family: inherit;
    }
    .log-date-field input[type="date"]:focus {
      border-color: var(--_primary);
      box-shadow: 0 0 0 1px var(--_primary);
    }
    .btn-transfers-toggle { white-space: nowrap; }
        /* ★ 2026-11-24：合计速度（所有进行中任务 speedBps 之和） */
        .log-total-speed {
          font-size: 12px;
          opacity: 0.7;
          white-space: nowrap;
          font-variant-numeric: tabular-nums;
        }
    .log-list {
      /* ★ 2026-11-26（Hy4 flash）：flex:1 1 0 + min-height:0 —— 让列表可被父级固定高度约束，
         内容超出走滚动。原来 1 1 auto + min-height:80px 会把父级撑开、height:min(520px,100%)
         失效（无头实测 50 条时对话框涨到 1732px、关闭按钮跟着跑）。 */
      flex: 1 1 0;
      min-height: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
      scrollbar-width: thin;
      scrollbar-color: var(--_scroll-thumb, rgba(128,128,128,0.35)) var(--_scroll-track, rgba(128,128,128,0.08));
      display: flex; flex-direction: column; gap: 2px;
      /* ★ 2026-11-26（Hy4 flash）：移除 resize:vertical —— 外层 .log-dialog 已 resize:both，
         两层原生 resize 嵌套让拖动目标含混（常拖到内层列表 handle、对话框不变）；
         列表高度本就由对话框 flex 管理，独立 resize 语义不清。 */
    }
    .log-dialog::-webkit-scrollbar,
    .log-list::-webkit-scrollbar { width: 8px; height: 8px; }
    .log-dialog::-webkit-scrollbar-track,
    .log-list::-webkit-scrollbar-track {
      background: var(--_scroll-track, rgba(128,128,128,0.08));
      border-radius: 4px;
    }
    .log-dialog::-webkit-scrollbar-thumb,
    .log-list::-webkit-scrollbar-thumb {
      background: var(--_scroll-thumb, rgba(128,128,128,0.35));
      border-radius: 4px;
      min-height: 24px;
      min-width: 24px;
    }
    .log-dialog::-webkit-scrollbar-thumb:hover,
    .log-list::-webkit-scrollbar-thumb:hover {
      background: var(--_scroll-thumb-hover, rgba(128,128,128,0.55));
    }
    .log-dialog::-webkit-scrollbar-thumb:active,
    .log-list::-webkit-scrollbar-thumb:active {
      background: var(--_primary, #4dabff);
    }
    .log-dialog::-webkit-scrollbar-corner,
    .log-list::-webkit-scrollbar-corner {
      background: var(--_scroll-track, rgba(128,128,128,0.08));
    }
    .log-empty {
      display: flex; align-items: center; justify-content: center;
      padding: 32px 16px; text-align: center;
      font-size: 13px; color: var(--_text); opacity: 0.5;
    }
    /* ★ 2026-11-26（Hy4 flash）：数百条日志时原生 resize:both 很卡 —— 每帧重排整列。
       content-visibility:auto 让视口外的行跳过渲染；contain-intrinsic-size:auto 记住实际行高、
       未渲染过的行先用 30px 占位（滚动条长度不会跳）。无头实测 300 行 × 40 次宽度切换：
       6.04ms/帧 → 1.66ms/帧（改善 72%）。 ⚠ 必须带 contain-intrinsic-size，否则滚动条抖动。 */
    .log-entry {
      padding: 6px 10px; border-radius: 6px; font-size: 12px;
      content-visibility: auto;
      contain-intrinsic-size: auto 30px;
    }
    .log-entry:hover { background: var(--_hover, rgba(128,128,128,0.06)); }
    .log-entry:not(:last-child) { border-bottom: 1px solid var(--_border); }
    /* ★ 2026-11-24：条目右键菜单。position: fixed —— 坐标直接取 event.clientX/Y（视口基准），
       菜单挂在 overlay 内但不受 overlay 的 absolute 盒约束。z-index 高于 dialog（101）。 */
    .log-ctx-menu {
      position: fixed; z-index: 120;
      min-width: 148px; padding: 4px;
      background: var(--_bg); border: 1px solid var(--_border); border-radius: 6px;
      box-shadow: 0 6px 20px rgba(0,0,0,0.22);
      font-size: 12px;
    }
    .log-ctx-item {
      display: block; width: 100%; text-align: left;
      padding: 5px 10px; border: none; border-radius: 4px;
      background: transparent; color: var(--_text);
      font-size: 12px; line-height: 1.5; cursor: pointer;
    }
    .log-ctx-item:hover:not(:disabled) { background: var(--_hover, rgba(128,128,128,0.12)); }
    .log-ctx-item:disabled { opacity: 0.45; cursor: default; }
    /* ★ 2026-11-25（Hy4 flash）：删除菜单项专用——避开全局 .danger 的红底 !important。
       亮红字在深/浅主题下都可读；透明底保持与普通菜单项一致，hover 才给淡红底。 */
    .log-ctx-item--delete { color: #ff6b6b; }
    .log-ctx-item--delete:hover:not(:disabled) { background: rgba(229,57,53,0.18); }
    .log-row-main { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .log-op-badge {
      display: inline-block; flex-shrink: 0;
      font-size: 10px; font-weight: 600; letter-spacing: 0.3px;
      padding: 1px 7px; border-radius: 3px; line-height: 1.5; text-transform: uppercase;
    }
    .log-op-badge.op-upload { background: rgba(76,175,80,0.15); color: #4caf50; }
    .log-op-badge.op-download { background: rgba(33,150,243,0.15); color: #2196f3; }
    .log-op-badge.op-edit { background: rgba(156,39,176,0.15); color: #ab47bc; }
    .log-op-badge.op-other { background: rgba(158,158,158,0.15); color: #9e9e9e; }
    .log-op-badge.op-copy { background: rgba(0,150,136,0.15); color: #009688; }
    .log-filename {
      flex: 1; min-width: 60px; font-size: 13px; font-weight: 500; color: var(--_text);
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .log-meta { display: inline-flex; gap: 10px; align-items: center; flex-shrink: 0; white-space: nowrap; }
    /* ★ 2026-09-03：目录传输模式 / 文件数标签 */
    /* ★ 2026-09-26：这套配色是**基准**，传输中面板（sftp-transfer-queue 的 .mode-tag /
       tag-*）已对齐至此 —— 改这里务必同步改那边，两处必须逐字一致。 */
    .log-mode-tag {
      display: inline-block; flex-shrink: 0;
      font-size: 10px; font-weight: 600; padding: 0 6px; border-radius: 3px; line-height: 1.6;
    }
    .log-mode-tag.tag-tar {
      color: #26c6da; background: rgba(38,198,218,0.12);
      border: 1px solid rgba(38,198,218,0.4);
    }
    .log-mode-tag.tag-sftp {
      color: var(--_primary, #3b82f6); background: color-mix(in srgb, var(--_primary, #3b82f6) 12%, transparent);
      border: 1px solid color-mix(in srgb, var(--_primary, #3b82f6) 40%, transparent);
    }
    .log-mode-tag.tag-count { color: var(--_text); opacity: 0.55; border: 1px solid var(--_border); }
    .log-size { font-size: 11px; color: var(--_text); opacity: 0.55; }
    .log-speed { font-size: 10px; color: var(--_primary); opacity: 0.75; }
    .log-duration { font-size: 10px; color: var(--_text); opacity: 0.45; }
    .log-status-icon { font-size: 14px; line-height: 1; flex-shrink: 0; margin-left: 4px; }
    .log-status-icon.success { color: #4caf50; }
    .log-status-icon.failed { color: #f44336; }
    /* ★ 修复：传输进行中显示橙色沙漏，区别于 ✓/✗ */
    .log-status-icon.pending { color: #ff9800; animation: log-pending-spin 1.2s linear infinite; }
    @keyframes log-pending-spin { 0% { opacity: 0.5; } 50% { opacity: 1; } 100% { opacity: 0.5; } }
    .log-pending-tag {
      font-size: 10px; color: #ff9800;
      padding: 0 6px; border: 1px solid #ff9800; border-radius: 3px;
      line-height: 1.4; opacity: 0.85;
    }
    /* ★ 2026-11-24（用户要求）：队列中不再有文字标签（.log-queued-tag 已删），状态图标 ⏰ 是唯一标识。
       静态、不带「传输中」的橙色呼吸动画；透明度从 0.35 提到 0.55——没了文字标签，它得自己看得清 */
    .log-status-icon.queued { color: var(--_text); opacity: 0.55; }
    /* ★ 2026-11-24：失败重试按钮（与暂停/取消按钮同族样式） */
    .btn-log-retry {
      background: none;
      border: none;
      cursor: pointer;
      padding: 0 2px;
      font-size: 13px;
      line-height: 1;
      opacity: 0.7;
      margin-left: 4px;
      color: var(--_primary, #3b82f6);
    }
    .btn-log-retry:hover { opacity: 1; }
    /* ★ 2026-11-24：重试中——静态沙漏，不响应悬停高亮（点击由面板提示，不重复发起） */
    .btn-log-retry.busy { cursor: default; opacity: 0.55; color: var(--_text); }
    .btn-log-retry.busy:hover { opacity: 0.55; }
    /* ★ 2026-11-24：已重试成功——绿色标签替代 ↻，避免「已传成功还能再点」的误操作 */
    .log-retried-tag {
      font-size: 10px; color: #4caf50;
      padding: 0 6px; margin-left: 4px;
      border: 1px solid color-mix(in srgb, #4caf50 45%, transparent); border-radius: 3px;
      line-height: 1.6;
    }
    /* ★ 2026-11-25（Hy4 flash）：自动重试时发现目标同名的提示——橙色描边，比次数标签更醒目 */
    .log-conflict-tag {
      font-size: 10px; color: #e59700;
      padding: 0 6px; margin-left: 4px;
      border: 1px solid color-mix(in srgb, #e59700 50%, transparent);
      border-radius: 3px; line-height: 1.6;
    }
    /* ★ 2026-11-25（Hy4 flash）：自动重试次数小标签——主题色描边，与「已重试成功」绿色标签区分 */
    .log-auto-retry-tag {
      font-size: 10px; color: var(--_primary, #4dabff);
      padding: 0 6px; margin-left: 4px;
      border: 1px solid color-mix(in srgb, var(--_primary, #4dabff) 45%, transparent);
      border-radius: 3px; line-height: 1.6;
    }
    /* ★ 2026-11-23：进行中的任务实时进度 */
    .log-live-progress {
      display: inline-flex; gap: 8px; align-items: center;
      font-size: 10px; color: var(--_primary, #3b82f6);
      padding-left: 4px;
    }
    .log-live-speed { font-weight: 600; }
    .log-live-pct { opacity: 0.7; }
    .log-live-remaining { opacity: 0.6; }
    /* ★ 2026-11-23：传输记录面板的暂停/恢复/取消按钮 */
    .btn-log-pause,
    .btn-log-resume,
    .btn-log-cancel-current,
    .btn-log-cancel {
      background: none;
      border: none;
      cursor: pointer;
      padding: 0 2px;
      font-size: 13px;
      line-height: 1;
      opacity: 0.7;
      margin-left: 4px;
    }
    .btn-log-pause:hover,
    .btn-log-resume:hover,
    .btn-log-cancel-current:hover,
    .btn-log-cancel:hover {
      opacity: 1;
    }
    .btn-log-pause { color: var(--_primary, #3b82f6); }
    .btn-log-resume { color: #22c55e; }
    .btn-log-cancel-current { color: #f59e0b; }
    .btn-log-cancel { color: #ef4444; }
    /* ★ 2026-11-23：进行中的任务进度条 */
    .log-progress-bar-container {
      margin-top: 4px;
      height: 3px;
      background: var(--_border, rgba(128,128,128,0.2));
      border-radius: 2px;
      overflow: hidden;
    }
    .log-progress-bar {
      height: 100%;
      /* ★ 2026-11-23：与底部"传输中"面板进度条颜色一致（浅绿色渐变） */
      background: linear-gradient(90deg, var(--_primary, #3b82f6), #78ffce);
      border-radius: 2px;
      transition: width 0.3s ease;
    }
    /* ★ 2026-09-07 issue #15+：内容相同自动跳过；与 success ✓ 区分，蓝色提示而非绿色对勾 */
    .log-skipped-tag {
      font-size: 10px; color: #3b82f6;
      padding: 0 6px; border: 1px solid #3b82f6; border-radius: 3px;
      line-height: 1.4; opacity: 0.85;
    }
    .log-status-icon.skipped { color: #3b82f6; opacity: 0.85; }
    .log-row-paths { 
      display: flex; align-items: center; gap: 6px; padding-left: 4px; margin-top: 2px; min-width: 0;
      /* ★ 2026-11-23：路径行占满整行 */
      width: 100%;
    }
    .log-path-line {
      font-size: 10px; color: var(--_text); opacity: 0.35;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      /* ★ 2026-11-23：最大化时不要让路径平分空间，保持紧凑布局 */
      flex: 0 1 auto;  /* 不拉伸，但允许收缩触发省略号 */
      min-width: 0;
      max-width: 100%;
    }
    .log-path-arrow {
      flex-shrink: 0;
      font-size: 14px;
      font-weight: 800;
      line-height: 1;
      color: var(--_text);
      opacity: 0.85;
      padding: 0 2px;
    }
    /* ★ issue #27：远程互传/本地复制——源/目标端主机标签（如 user@host），区分「是哪个连接传的」 */
    .log-path-host {
      font-size: 10px; color: var(--_text); opacity: 0.6;
      font-weight: 600; max-width: 160px;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      padding: 0 4px; border: 1px solid var(--_border); border-radius: 3px;
      flex-shrink: 0;
    }
    .log-time {
      margin-left: auto; flex-shrink: 0;
      font-size: 10px; color: var(--_text); opacity: 0.3;
      font-family: 'SFMono-Regular', Consolas, monospace;
    }
  `],
})
export class SftpTransferLogDialogComponent implements OnChanges, OnDestroy {
  /** ★ 2026-10-13 P1 修复：焦点陷阱用——overlay 根元素 */
  @ViewChild('overlayEl', { static: false }) overlayEl?: ElementRef<HTMLDivElement>
  /** ★ 2026-11-26（Hy4 flash）：自定义缩放用的对话框根元素 */
  @ViewChild('dialogEl', { static: false }) dialogEl?: ElementRef<HTMLDivElement>

  /** ★ 2026-10-13 P1 修复：打开时把焦点移入 overlay——焦点陷阱（Tab 循环）只在焦点位于
   *  对话框内时生效；此前打开后焦点留在背后的文件列表，Tab 会操作背景控件（幽灵交互）。 */
  private _focusTimer: ReturnType<typeof setTimeout> | null = null

  /** ★ 2026-11-26（Hy4 flash）：自定义缩放状态（rAF 节流，替代原生 resize:both） */
  private _dlgResizeStart: { x: number; y: number; w: number; h: number } | null = null
  private _dlgResizePending: { w: number; h: number } | null = null
  private _dlgResizeRaf = 0
  private _dlgResizeMoveBound = (e: MouseEvent): void => this._onResizeMove(e)
  private _dlgResizeUpBound = (): void => this._onResizeUp()
  private static readonly DLG_SIZE_KEY = 'sftp-plus-transfer-log-size'
  private static readonly DLG_MIN_W = 360
  private static readonly DLG_MIN_H = 200

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['visible']) {
      if (this._focusTimer) { clearTimeout(this._focusTimer); this._focusTimer = null }
      if (this.visible) {
        // ★ 2026-11-26（Hy4 flash）：恢复上次自定义尺寸（自定义 resize 手柄写入）
        this._restoreCustomSize()
        this._focusTimer = setTimeout(() => {
          this._focusTimer = null
          this.overlayEl?.nativeElement?.focus()
        })
      }
    }
  }

  ngOnDestroy(): void {
    if (this._focusTimer) { clearTimeout(this._focusTimer); this._focusTimer = null }
    this._cleanupResize()
  }

  /** ★ 2026-10-13 P1 修复：Tab/Shift+Tab 在对话框内循环，不逃逸到背景（幽灵交互）。
   *   Esc 由宿主 Esc 栈处理（showTransferLog 分支）。
   *   ★ 2026-11-24：条目右键菜单打开时，Esc **优先关菜单**——必须 preventDefault，
   *   否则冒泡到面板的 Esc 栈会连带关掉整个传输记录对话框（面板侧只在 defaultPrevented=false 时接管）。 */
  onOverlayKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this._ctxMenu) {
      event.preventDefault()
      event.stopPropagation()
      this._ctxMenu = null
      return
    }
    handleOverlayKeydown(event, this.overlayEl?.nativeElement)
  }

  /**
   * ★ 2026-11-24（用户诉求）：条目右键菜单状态（null = 关闭）。
   *   只承载「右键的是哪一条」与菜单锚点（视口坐标，配合 .log-ctx-menu 的 position: fixed）。
   */
  _ctxMenu: { entry: TransferLogEntry; x: number; y: number } | null = null

  /** 右键某条记录 → 在鼠标位置打开单条菜单；pending 条目的菜单项由模板置灰（title 给提示） */
  onEntryContextMenu(entry: TransferLogEntry, ev: MouseEvent): void {
    ev.preventDefault()
    ev.stopPropagation()
    // 夹到视口内：菜单 min-width 148 + padding，单行高约 32——贴右/贴底时向左/向上偏移
    const MENU_W = 168
    const MENU_H = 42
    const x = Math.max(8, Math.min(ev.clientX, window.innerWidth - MENU_W - 8))
    const y = Math.max(8, Math.min(ev.clientY, window.innerHeight - MENU_H - 8))
    this._ctxMenu = { entry, x, y }
  }

  /** 关闭条目右键菜单（点击外部 / 右键别处 / 列表滚动 / Esc 共用） */
  closeEntryMenu(): void {
    if (this._ctxMenu) this._ctxMenu = null
  }

  /** overlay 按下：点在菜单外才关（菜单自身 mousedown 已 stopPropagation，这里再兜一层） */
  onOverlayMousedown(ev: MouseEvent): void {
    if (!this._ctxMenu) return
    const t = ev.target as HTMLElement | null
    if (t && typeof t.closest === 'function' && t.closest('.log-ctx-menu')) return
    this._ctxMenu = null
  }

  /** 菜单项「删除此条记录」→ emit 给面板；pending 兜底不 emit（按钮已 disabled） */
  requestDelete(): void {
    const m = this._ctxMenu
    if (!m) return
    this._ctxMenu = null
    if (m.entry.pending) return
    this.deleteEntry.emit(m.entry)
  }
  @Input() visible = false
  @Input() entries: TransferLogEntry[] = []
  @Input() totalCount = 0
  /**
   * ★ 2026-09-26：可清除的记录数（= 该连接下**已结束**的记录数，不含 pending）。
   *   「清除」按钮据此判可用：为 0 时禁用——包括「一条记录都没有」与
   *   「剩下的全是在传的」两种情况，此时点了也清不掉任何东西。
   */
  @Input() clearableCount = 0
  @Input() filterProfile = ''
  @Input() profileNames: string[] = []
  @Input() filterOp = ''
  @Input() filterStatus = ''
  @Input() filterTimeRange: '' | 'today' | '7d' | '30d' | 'custom' = ''
  @Input() filterDateFrom = ''
  @Input() filterDateTo = ''
  @Input() activeTransferCount = 0
  @Input() transfersHidden = false
  @Input() transfersMinimized = false
  /** ★ 2026-11-23：进行中的传输任务数组（用于显示实时进度） */
  @Input() activeTransfers: PanelTransferItem[] = []
  // ★ 2026-10-25：导出格式（json / csv）
  @Input() exportFormat: 'json' | 'csv' = 'json'
  // ★ 2026-09-20 A8 审计修复：删除死输入 isZh（从未被父模板传入，模板也未使用）

  @Output() close = new EventEmitter<void>()
  @Output() filterProfileChange = new EventEmitter<string>()
  @Output() filterOpChange = new EventEmitter<string>()
  @Output() filterStatusChange = new EventEmitter<string>()
  @Output() filterTimeRangeChange = new EventEmitter<'' | 'today' | '7d' | '30d' | 'custom'>()
  @Output() filterDateFromChange = new EventEmitter<string>()
  @Output() filterDateToChange = new EventEmitter<string>()
  @Output() showTransfers = new EventEmitter<void>()
  @Output() export = new EventEmitter<void>()
  @Output() exportFormatChange = new EventEmitter<'json' | 'csv'>()
  @Output() clear = new EventEmitter<void>()
  /** ★ 2026-11-23：传输记录面板支持暂停/恢复/取消进行中的任务 */
  @Output() pauseTransfer = new EventEmitter<PanelTransferItem>()
  @Output() resumeTransfer = new EventEmitter<PanelTransferItem>()
  @Output() cancelTransfer = new EventEmitter<PanelTransferItem>()
  /** ★ 2026-11-24：失败任务重试（重新发起同路径传输） */
  @Output() retryTransfer = new EventEmitter<TransferLogEntry>()
  /** ★ 2026-11-24：右键菜单「删除此条记录」——父面板调 transferLog.remove(entry.id) */
  @Output() deleteEntry = new EventEmitter<TransferLogEntry>()

  /** 导出下拉框当前值（空字符串 = 显示占位文案） */
  _exportSelectValue = ''

  /** ★ 2026-10-25：选择导出格式后立即触发导出 */
  onExportSelect(format: string): void {
    if (format !== 'json' && format !== 'csv') return
    this.exportFormatChange.emit(format as 'json' | 'csv')
    this.export.emit()
    // 重置为占位状态，方便下次选择
    setTimeout(() => { this._exportSelectValue = '' }, 0)
  }

  /** ★ 2026-11-23：最大化/还原传输记录对话框 */
  maximized = SftpTransferLogDialogComponent.loadMaximized()

  private static readonly MAXIMIZED_KEY = 'sftp-plus-transfer-log-maximized'

  private static loadMaximized(): boolean {
    try {
      return localStorage.getItem(SftpTransferLogDialogComponent.MAXIMIZED_KEY) === '1'
    } catch { return false }
  }

  private static saveMaximized(v: boolean): void {
    try { localStorage.setItem(SftpTransferLogDialogComponent.MAXIMIZED_KEY, v ? '1' : '0') } catch {}
  }

  toggleMaximize(): void {
    this.maximized = !this.maximized
    SftpTransferLogDialogComponent.saveMaximized(this.maximized)
  }

  // ★ 2026-11-26（Hy4 flash）：自定义缩放 —— 原生 resize:both 在 Electron 下逐帧同步重排
  //   整面板（0 条日志也卡），这里改用 mousedown + document mousemove + **rAF 节流**：
  //   每帧最多写一次 style，浏览器把多次 mousemove 合并到一次布局。尺寸带硬下限，
  //   且不超过 overlay 容器；松手后存 localStorage 供下次打开恢复。
  /** ★ 2026-11-26（Hy4 flash）：打开时恢复上次自定义尺寸（受当前容器与硬下限约束） */
  private _restoreCustomSize(): void {
    if (this.maximized) return
    let saved: { w: number; h: number } | null = null
    try {
      const raw = localStorage.getItem(SftpTransferLogDialogComponent.DLG_SIZE_KEY)
      if (raw) {
        const o = JSON.parse(raw)
        if (Number.isFinite(o?.w) && Number.isFinite(o?.h)) saved = { w: o.w, h: o.h }
      }
    } catch { /* ignore */ }
    if (!saved) return
    // ViewChild 此时可能还没就绪 ⇒ 用 setTimeout 等一拍（与 focus 同款）
    setTimeout(() => {
      const el = this.dialogEl?.nativeElement
      const overlay = this.overlayEl?.nativeElement
      if (!el || !overlay || !saved) return
      const capW = Math.max(SftpTransferLogDialogComponent.DLG_MIN_W, overlay.clientWidth - 16)
      const capH = Math.max(SftpTransferLogDialogComponent.DLG_MIN_H, overlay.clientHeight - 16)
      el.style.width = Math.min(capW, Math.max(SftpTransferLogDialogComponent.DLG_MIN_W, saved.w)) + 'px'
      el.style.height = Math.min(capH, Math.max(SftpTransferLogDialogComponent.DLG_MIN_H, saved.h)) + 'px'
    })
  }

  onResizeStart(e: MouseEvent): void {
    if (this.maximized || e.button !== 0 || !this.dialogEl) return
    const el = this.dialogEl.nativeElement
    const cs = getComputedStyle(el)
    this._dlgResizeStart = {
      x: e.clientX, y: e.clientY,
      w: parseFloat(cs.width) || el.offsetWidth,
      h: parseFloat(cs.height) || el.offsetHeight,
    }
    e.preventDefault()
    e.stopPropagation()
    document.addEventListener('mousemove', this._dlgResizeMoveBound)
    document.addEventListener('mouseup', this._dlgResizeUpBound)
  }

  private _onResizeMove(e: MouseEvent): void {
    if (!this._dlgResizeStart) return
    const deltaW = e.clientX - this._dlgResizeStart.x
    const deltaH = e.clientY - this._dlgResizeStart.y
    const el = this.dialogEl?.nativeElement
    const overlay = this.overlayEl?.nativeElement
    if (!el || !overlay) return
    // 上限取容器实际可用尺寸（减 padding），下限为硬最小尺寸
    const capW = Math.max(SftpTransferLogDialogComponent.DLG_MIN_W, overlay.clientWidth - 16)
    const capH = Math.max(SftpTransferLogDialogComponent.DLG_MIN_H, overlay.clientHeight - 16)
    const w = Math.min(capW, Math.max(SftpTransferLogDialogComponent.DLG_MIN_W, this._dlgResizeStart.w + deltaW))
    const h = Math.min(capH, Math.max(SftpTransferLogDialogComponent.DLG_MIN_H, this._dlgResizeStart.h + deltaH))
    this._dlgResizePending = { w, h }
    if (this._dlgResizeRaf) return
    this._dlgResizeRaf = requestAnimationFrame(() => {
      this._dlgResizeRaf = 0
      if (!this._dlgResizePending || !this.dialogEl) return
      const node = this.dialogEl.nativeElement
      node.style.width = this._dlgResizePending.w + 'px'
      node.style.height = this._dlgResizePending.h + 'px'
    })
  }

  private _onResizeUp(): void {
    if (!this._dlgResizeStart) return
    this._cleanupResize()
    if (this._dlgResizePending) {
      try {
        localStorage.setItem(
          SftpTransferLogDialogComponent.DLG_SIZE_KEY,
          JSON.stringify(this._dlgResizePending),
        )
      } catch { /* ignore */ }
    }
  }

  private _cleanupResize(): void {
    document.removeEventListener('mousemove', this._dlgResizeMoveBound)
    document.removeEventListener('mouseup', this._dlgResizeUpBound)
    if (this._dlgResizeRaf) { cancelAnimationFrame(this._dlgResizeRaf); this._dlgResizeRaf = 0 }
    this._dlgResizeStart = null
    this._dlgResizePending = null
  }

  formatSize = formatSize
  formatLogTime = formatLogTime
  formatDuration = formatDuration
  formatSpeedFromSize = formatSpeedFromSize
  getLogFileName = getLogFileName
  onOverlayWheel = onFileDialogOverlayWheel
  onScrollableWheel = onFileDialogScrollableWheel

  /** ★ 2026-08-30 修复：上传条目方向显示反转
   *  原写法 `isUploadLike = isUploadLikeOperation` 直接暴露了工具函数，而该函数的入参是
   *  operation 字符串，模板却按 isUploadLike(entry) 传入整个条目对象 ——
   *  `entry === 'upload'` 恒为 false，导致上传条目误走下载分支（🌐远端→🖥本地），
   *  方向看起来是反的（下载分支碰巧正确，故只有上传受害）。
   *  改为接收条目对象、内部取 operation，使签名与调用方语义一致；同时防御空条目。 */
  /** ★ 2026-11-24：该 pending 日志条目是否仍处于「队列中」（排队占位，尚未开传）。
   *  队列中的条目不是「传输中」：不显示橙色呼吸沙漏与实时进度，改用灰色「队列中」标签。 */
  _isQueuedEntry(entry: TransferLogEntry): boolean {
    if (!entry.pending) return false
    const t = this._findActiveTransfer(entry)
    return !!t?.queued
  }

  /** ★ 2026-11-24：失败条目重试按钮的三态。
   *  none        —— 不显示重试（pending/成功/已跳过；remote-copy/local-copy 依赖双端会话，
   *                 日志里只有主机标签、无法可靠恢复会话，不提供重试）
   *  idle        —— 显示 ↻，点击后由面板发起重试
   *  in-flight   —— 同目标仍在传输（本次重试已发起、或用户又从文件列表重传同一文件），
   *                 显示静态 ⏳；点击仍 emit，由面板统一提示「正在重试中，请稍候」
   *  retried-ok  —— 源条目的最近一次重试已成功，隐藏 ↻ 改显「✓ 已重试成功」
   * 判定「同目标在传」用 activeTransfers 的 direction + 两端完整路径严格相等（重试
   * 发起时用的就是日志里的原路径，能对齐），不用文件名兜底——避免误把同名不同目录算进来。 */
  _retryState(entry: TransferLogEntry): 'none' | 'idle' | 'in-flight' | 'retried-ok' {
    if (!entry || entry.pending || entry.success || entry.skippedAsDuplicate) return 'none'
    const direction = SftpTransferLogDialogComponent._retryDirection(entry.operation)
    if (!direction) return 'none'
    if (this._isSameTargetActive(entry, direction)) return 'in-flight'
    return entry.retryResult === 'success' ? 'retried-ok' : 'idle'
  }

  /** 可重试方向映射（与面板 _handleRetryTransfer 同口径）：编辑器回传归入上传/下载族 */
  private static _retryDirection(op: TransferLogEntry['operation']): 'upload' | 'download' | null {
    if (op === 'upload' || op === 'edit-upload') return 'upload'
    if (op === 'download' || op === 'edit-download') return 'download'
    return null
  }

  /** 同一目标（同方向 + 同本地路径 + 同远端路径）是否仍在传输中 */
  private _isSameTargetActive(entry: TransferLogEntry, direction: 'upload' | 'download'): boolean {
    for (const t of this.activeTransfers || []) {
      if (t.direction !== direction) continue
      if (t.localPath === entry.localPath && t.remotePath === entry.remotePath) return true
    }
    return false
  }

  /** ★ 2026-11-24：状态图标的 title（区分「传输中」与「队列中」，此前一律显示传输中）
   *  ★ 同日：重试已成功的旧失败记录，title 追加「· 已重试成功」——图标本身仍保留 ✗
   *  （那一次尝试确实失败了），但悬停时能看出最终结果。 */
  _statusTitle(entry: TransferLogEntry): string {
    if (entry.pending) {
      return this._isQueuedEntry(entry) ? this.i18n.t('transfer.queued') : this.i18n.t('transfer.inProgress')
    }
    if (entry.skippedAsDuplicate) return this.i18n.t('transfer.skippedAsDuplicate')
    if (entry.success) return this.i18n.t('transfer.success')
    const reason = this.formatFailReason(entry)
    return entry.retryResult === 'success' ? `${reason} · ${this.i18n.t('transfer.retriedOk')}` : reason
  }

  /** ★ 2026-11-23：从 activeTransfers 中查找对应日志条目的实时数据 */
  _findActiveTransfer(entry: TransferLogEntry): PanelTransferItem | null {
    if (!entry.pending || !this.activeTransfers?.length) return null
    // 通过 id/logEntryId 匹配（如果有的话）
    const entryId = (entry as any).logEntryId || entry.id
    if (entryId) {
      return this.activeTransfers.find(t => t.logEntryId === entryId) ?? null
    }
    // 兜底：通过文件名 + 路径匹配
    const fileName = getLogFileName(entry)
    return this.activeTransfers.find(t => {
      const tName = t.localPath?.split(/[\\/]/).pop() || t.remotePath?.split('/').pop()
      return tName === fileName
    }) ?? null
  }

  /** ★ 2026-11-23：格式化进度百分比 */
  _formatProgress(t: PanelTransferItem): string {
    if (!t || !t.bytesTotal) return ''
    const pct = Math.round((t.bytesDone / t.bytesTotal) * 100)
    return `${pct}%`
  }

  /** ★ 2026-11-23：格式化速度（使用实时计算的 speedBps） */
  _formatSpeed(t: PanelTransferItem): string {
    if (!t || !t.speedBps) return ''
    return formatSpeedFromSize(t.speedBps, 1000) // speedBps 是 bytes/s，duration 用 1000ms
  }

  /**
   * ★ 2026-11-24：所有进行中任务的合计速度。
   *
   * 并发传输共用同一条 SSH/SFTP 连接（同一个 TCP 流），TCP 拥塞控制会让 N 条流
   * 趋近均分总带宽 —— 单条数字相近不等于「每条都在满速」，相加才是链路真实吞吐。
   * 排队（未开传）/ 暂停 / 已跳过不产生字节，一律不计入。
   */
  get totalSpeedText(): string {
    let sum = 0
    for (const t of this.activeTransfers || []) {
      if (t.queued || t.paused || t.skippedAsDuplicate) continue
      if (t.speedBps > 0) sum += t.speedBps
    }
    return sum > 0 ? formatSpeedFromSize(sum, 1000) : ''
  }

  /** ★ 2026-11-23：格式化剩余时间（支持小数秒和毫秒，与底部"传输中"面板对齐）
   *  - < 1秒：显示毫秒，如 `529ms`
   *  - 1~60秒：保留一位小数，如 `12.4s`、`7.2s`、`4.5s`
   *  - ≥ 60秒：分钟+整数秒，如 `2m05s`、`1h07m` */
  _formatRemaining(t: PanelTransferItem): string {
    if (!t || !t.bytesTotal || !t.speedBps) return ''
    const remain = t.bytesTotal - t.bytesDone
    if (remain <= 0) return ''
    const bps = t.speedBps
    if (typeof bps !== 'number' || !isFinite(bps) || bps <= 0) return ''
    const ms = (remain / bps) * 1000
    if (ms < 1000) return `${Math.round(ms)}ms`
    const sec = ms / 1000
    if (sec < 60) return `${sec.toFixed(1)}s`
    const min = Math.floor(sec / 60)
    const s = Math.round(sec % 60)
    if (min < 60) return `${min}m${String(s).padStart(2, '0')}s`
    const hr = Math.floor(min / 60)
    return `${hr}h${String(min % 60).padStart(2, '0')}m`
  }

  isUploadLike(entry: TransferLogEntry): boolean {
    return isUploadLikeOperation(entry?.operation)
  }

  /** ★ 2026-11-25（Hy4 flash）：历史 edit-download 记录并入「下载」口径显示。
   *  edit-upload 已由 isUploadLikeOperation 归入上传；这里补齐反方向，
   *  使模板里不再出现「编辑加载/编辑保存」文案，但内部 operation 值保持原样
   *  （重试方向映射 _retryDirection 与历史日志兼容都依赖它）。
   */
  isDownloadLike(entry: TransferLogEntry): boolean {
    return entry?.operation === 'download' || entry?.operation === 'edit-download'
  }

  /** ★ issue #27：远程互传/本地复制——两端同类型，按操作返回端点图标（🌐/🖥） */
  endpointIcon(entry: TransferLogEntry): string {
    if (entry.operation === 'local-copy') return '🖥'
    if (entry.operation === 'remote-copy') return '🌐'
    return ''
  }

  @Input() i18n!: SftpI18nService

  get countLabel(): string {
    const filtered = this.entries.length
    const total = this.totalCount
    if (filtered === total) {
      return this.i18n.t('transfer.logCount', { total })
    }
    return this.i18n.t('transfer.logCountFiltered', { filtered, total })
  }

  get emptyLabel(): string {
    if (this.totalCount > 0) return this.i18n.t('transfer.logNoMatch')
    return this.i18n.t('transfer.logEmpty')
  }

  formatFailReason(entry: TransferLogEntry): string {
    return formatFailReasonFn(entry, this.i18n.t.bind(this.i18n))
  }

  trackById(_index: number, entry: TransferLogEntry): string | number {
    // ★ 2026-10-09 审计根治：注释说「回退 index 防空 id」，但 `entry.id ?? _index` 的
    //   `??` **只挡 null / undefined**，空字符串 '' 会直接穿过 —— 而 id 的类型声明是
    //   string（非可选），编译器不会提醒 `??` 在这里是半吊子。
    //   一旦日志里出现多条 id 为 '' 的条目，*ngFor 会把它们当成同一节点 → 多行折叠成 1 行
    //   （用户看到「传了 20 个文件，传输记录只有 1 条」）。
    //   根治：显式判空串与非字符串，与 index 一起兜底。
    const id = entry?.id
    if (typeof id === 'string' && id !== '') return id
    if (typeof id === 'number' && Number.isFinite(id)) return id
    return _index
  }
}
