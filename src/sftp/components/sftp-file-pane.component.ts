/**
 * SFTP+ 文件列表面板（本地/远程共用）
 * 功能描述：本地/远程文件列表面板，负责路径栏、工具栏、文件列表渲染与交互
 * @创建人：DD1024z + Hy3
 * @创建时间：2026-07-29
 * @修改人：DD1024z + Hy4 flash
 * @修改时间：2026-11-26 — 新增 compactToolbarHidden 输入：面板过窄时由父组件临时隐藏
 *              **连接标识**（label = 🌐 远程 ▾）。⚠ 上一版误隐藏 filter/bookmark/hidden，
 *              用户纠正后改为 label（那三项恢复）。不改 paneHiddenItems 用户配置，
 *              窗口拉宽自动恢复。resolvedPaneCustomOrder 叠加该临时过滤。
 *              2026-11-22 — 路径编辑态改为**进入即全选整条路径**（对齐浏览器地址栏习惯，
 *              用户明确要求：点开编辑框就直接全选，敲字即可整体替换）。原先 2026-11-18 为
 *              「光标停在路径末尾」把 select() 换成了 setSelectionRange(len,len)，现在换回 select()。
 *              2026-11-18 — 修「编辑路径时输入框不聚焦、光标不在末尾」：原 onEditRequest 聚焦后
 *              调 el.select()（全选整条路径，光标不在末尾），且 setTimeout(0) 等 ngIf 创建 input
 *              时序不可靠；改为 setSelectionRange(len,len) + _pendingPathFocus 在 ngAfterViewChecked
 *              里兑现（setTimeout 兜底）。blur / Esc / 销毁时清标志，避免延后抢焦点。
 *              2026-11-05 — 路径面包屑的连接符 › 原先 title 写死成一个「▾」字符（悬停只弹一个符号，
 *             看着像乱码），改为说明点击行为的文案 pane.sepMenuTitle（24 语言）。
 *             2026-10-24 — .pane-list 加 tabindex="-1"：把列表滚动区移出 Tab 序列
 *             （Chromium 132+ 自动给可滚动容器隐式 tabindex，按 Tab 会画出橙色 UA 焦点环）。
 *             2026-10-20 — 新增 connLost 输入：连接断开且列表为空时显示「连接已断开」，
 *             不再落到 hasError 分支误报「无法访问（权限不足或路径不存在）」（用户截图为证）。
 *             2026-10-19 — 修书签按钮 tooltip 显示成 {pane} 书签（bookmark.title 的占位未传参）；
 *             可点的端点标识右侧加 ▾ 角标（labelActive 驱动翻转），提升「可点」可发现性；
 *             端点标识（label）支持点击：新增 labelClickable/labelTitle/labelClick/labelActive 与 onPaneLabelClick，
 *             供面板把它当作「连接切换器」入口（点哪栏开哪栏候选）。
 *             2026-10-12 — 修复名称列拖拽重排后「表头顺序与数据行内容错位」：原数据行把 name 写死在首列、
 *             其余列走 contentCols（去掉 name）跟随，拖拽 name 到非首位后两边顺序对不上。
 *             改为数据行也按完整 visibleCols 顺序渲染，name 用 *ngIf 分支走原 displayName / inaccessiblePrefix
 *             逻辑、其余列走 colValue；表头（含 name 可拖拽）与数据行的列数 / 列序 / 列宽由此完全一致
 *             （列宽由 panel-column-controller._buildColWidths 统一循环含 name）。删除已无引用的 contentCols getter。
 *             2026-09-30 — 分组表头行改用与条目行**同一份列模板**（[style.gridTemplateColumns]="colWidths"
 *              + 样式侧 display:grid），内容收进新的 .group-inner 里做 flex 紧凑排列。修复用户实测的
 *              「整组选中后分组头右上角露出一个缺口」：条目行 width:max-content 会被列宽合计撑得比
 *              面板内容宽（有意为之——整行底色/边框要盖住横向滚动区），而分组头此前是 display:flex、
 *              没有列模板，max-content 只剩箭头+名称那几个字宽，宽度退化到 min-width:100%，
 *              于是两者相差「列宽合计 − 面板内容宽」那一截。见 styles.ts 同名注释 + 产物探针。
 *              2026-09-29 — 新增 listWheel 输出（列表滚轮事件）：面板侧据此实现「滚轮上滚/下滚」
 *              类面板快捷键（录制格式 WheelUp / WheelDown）。只转发事件，不做任何拦截 ——
 *              是否吞掉滚动由面板侧按「该滚轮是否已绑到某动作」决定，未绑定时列表滚动完全不受影响。
 *              2026-09-29 — 分组表头「选中」高亮改为**通用规则**：组内有任意条目被选中即高亮，
 *              并按选中比例分两档强度 —— 整组选中 = .selected 实底（与条目选中同色，视觉连成整块）；
 *              部分选中 = .partial 半透明底（表达「该组有选中内容」，又不至于被误读成整组已选）。
 *              用户连续两次实测反馈：① Ctrl+A 全选后，组内只有 1 个文件的分组头不亮，而 ≥2 项的
 *              组头全亮；② 非全选、只选中部分内容时同一问题依旧（其中被选中的单条目分组头不亮）。
 *              根因是原 groupAllSelected 的「items.length > 1」≥2 门槛（当初为避免「只选中唯一条目时
 *              表头跟着亮、像选了两项」）——它把「表头亮」错误地绑在条目数上，导致同屏两套表现。
 *              新规则下单条目分组只有「选中 / 未选中」两态（选中即实底亮），多条目分组的部分选中
 *              由 .partial 弱化表达，两者的信息量都不丢。同步删除上一轮为此新增的 allEntriesSelected
 *              输入、父组件 _allEntriesSelected 判定与 local/remoteAllEntriesSelected 两个 getter
 *              （新规则不再需要「列表全选」这一附加条件）。
 *              2026-09-29 — 新增 navFocusKey 输入 + .nav-focus 键盘游标（方向键停留位置可见化）：
 *              分组头行的「选中」高亮当时仍受 ≥2 项门槛约束（groupAllSelected，该门槛已于同日取消，
 *              见下方 groupSelState），而单条目分组里
 *              游标停在表头与停在唯一那条文件上选中集相同 → 屏幕毫无变化、像按键卡住（用户实测）。
 *              故新增与「选中」并列的游标语义：游标所在行 = navFocusKey 命中的行（条目=fullPath、
 *              分组头=NAV_HEADER_KEY_PREFIX+bucketKey），由 CSS .nav-focus 单独表达
 *              2026-09-29 — 分组表头行新增 data-group-key 属性（供键盘导航按表头定位/滚动）；
 *              groupAllSelected 增加 items.length > 1 条件：组内只有 1 个条目时不再高亮表头
 *              （用户实测：只选中该唯一条目时表头跟着亮，视觉上像选了两项）
 *              2026-09-29 — 列表容器新增 has-groups 类绑定（分组模式行距样式开关）
 *              2026-09-28 — 修复：分组表头 [class.selected] 绑定里的箭头函数
 *              （Angular 9 模板表达式不支持 → 运行时 JIT Parser Error 连环报错），
 *              改为组件方法 groupAllSelected(row)
 *              2026-09-28 — 新增文件列表分组（类似 Windows「分组依据」）：groupRows 输入 +
 *              分组表头行渲染（箭头收展 / 点击其余区域全选该组）、groupToggle/groupSelect 输出、
 *              trackGroupRowFn；分组关闭时维持原扁平渲染路径不变
 *              2026-09-21 — P2 修复：图标 URL 按扩展名 memo（_iconSrcMemo / _folderIconMemo）——
 *              数据列早已预计算，图标列仍在模板里按行调用，大目录下每轮变更检测都要为每一行
 *              重跑规则匹配链；图标相关 Input 变化或图标目录变化时失效
 *              2026-09-20 — A8 审计修复：删除死输入 isZh（父模板从未传入、模板亦未使用）
 *              2026-08-24
 */

import { Component, ElementRef, EventEmitter, Input, OnChanges, OnInit, Output, SimpleChanges, ViewChild } from '@angular/core'
import * as path from 'path'
import * as fs from 'fs'

import { SftpI18nService } from '../../services/sftp-i18n.service'
import { DEFAULT_ICON_MAP } from '../core/icon-defaults'
import { NAV_HEADER_KEY_PREFIX } from '../core/grouping'
import { log } from '../../services/sftp-logger'

export type PaneNavAction =
  | 'back' | 'forward' | 'up' | 'home' | 'refresh'
  | 'toggleFilter' | 'toggleHidden'

export type PaneSortAction = { col: string }

@Component({
  selector: 'sftp-file-pane',
  template: `
    <div class="pane" (mousedown)="onPaneAreaMouseDown($event)">
      <div class="pane-title" *ngIf="resolvedPaneCustomOrder.length">
        <ng-container *ngFor="let item of resolvedPaneCustomOrder">
          <!-- ★ 2026-10-19（Deepseek-V4.1-Flash）：端点标识可作为「连接切换器」入口（按配置开启）
               ★ 2026-10-19（Hy3）：可点时在标识右侧加一个小角标（▾），让「这儿能点」可发现；
                 角标随该栏切换器展开/收起翻转，作为开关状态反馈。 -->
          <span *ngIf="item === 'label'" class="pane-label"
            [class.pane-label--clickable]="labelClickable"
            [title]="labelClickable ? labelTitle : null"
            (click)="onPaneLabelClick($event)">{{ labelIcon }} {{ paneLabel }}<span
              *ngIf="labelClickable" class="pane-label-caret" [class.is-open]="labelActive"
              aria-hidden="true">▾</span></span>
          <div *ngIf="item === 'path'" class="pane-path" #panePathEl>
            <!-- ★ 2026-11-05（Deepseek-V4.1-Flash）：地址栏改成「面包屑 + 按需编辑」两态。
                 - 节点可点 → 跳到该层；节点之间的 › 可点 → 展开该节点下的文件夹；
                 - 点击节点/连接符以外的空白 → 切成输入框（pathEditing）；
                 - 尾部固定一个 ✎ 按钮：路径段多到把整条塞满时仍然有地方点，不依赖「空白」；
                 - 段数过多时由父组件折叠成「首段 … 末三段」，保证节点永远能被点到。
                 正在建立连接时仍然留空（见下方 pathPending 说明）。 -->
            <div *ngIf="!pathEditing" class="path-crumbs" #crumbsEl
              [class.path-crumbs--disabled]="pathDisabled || pathPending"
              [title]="pathDisabled || pathPending ? null : pathInput"
              (mousedown)="$event.stopPropagation()"
              (click)="onCrumbsAreaClick($event)">
              <!-- 节点条：正常按内容排布；宽度不够时**由组件把前段收进「…」**（见 _fitCrumbs），
                   所以这里不再依赖 CSS 裁切 —— 裁切只会把左边的节点切成半个字，还点不到。 -->
              <span class="path-crumb-strip">
                <ng-container *ngFor="let c of visibleCrumbs; let i = index; trackBy: trackByCrumb">
                  <span class="path-crumb" [class.path-crumb--ellipsis]="c.ellipsis"
                    (click)="onCrumbClick(c, $event)">{{ c.label }}</span>
                  <!-- 「…」后面那个 › 与普通连接符同款，但点开的是**被收起的祖先层级**列表。
                       ★ 2026-11-05：原先把这个连接符的 title 写死成一个「▾」字符，
                       鼠标悬停只弹出一个字符，看着像乱码；改为说明点击行为的文案（本层的子文件夹）。 -->
                  <span *ngIf="i < visibleCrumbs.length - 1" class="path-sep"
                    (mouseenter)="onSepHover(c, $event)"
                    (click)="onSepClick(c, $event)" [title]="labels.sepTitle">›</span>
                </ng-container>
              </span>
              <span class="path-tail"></span>
              <button type="button" class="path-edit-btn" [title]="labels.editPath"
                [disabled]="pathDisabled || pathPending"
                (click)="onEditRequest($event)">
                <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11.5 2.5l2 2L5 13l-2.5.5L3 11l8.5-8.5z"/></svg>
              </button>
            </div>
            <!-- ★ 2026-11-20（Deepseek-V4.1-Flash）：编辑态 = 输入框 + **框内右侧**的「×」清空按钮
                 （用户要求：清空图标要在路径输入框内部右侧，像浏览器地址栏那样，不是框外独立按钮）。
                 实现：外层 .path-input-wrap 相对定位撑满剩余宽度，输入框留出 padding-right 给按钮让位，
                 × 绝对定位贴在框内右端；mousedown 里 preventDefault 保住输入框焦点，
                 否则按钮一点就先触发 input 的 blur → 退出编辑态、按钮被 ngIf 摘掉，点不到。
                 ★ 二次修正（用户反馈「× 和面包屑态的 ✎ 位置对不上、图标大小不一致」）：
                   两者都改成 18×18 按钮盒 + 11px/path-16 的 1.5 描边字形，
                   且 × 贴住行右端 1px（✎ 是 18px 贴在行右端）⇒ 两个态图标中心只差 1px，视觉上同一条竖线。 -->
            <div *ngIf="pathEditing" class="path-input-wrap">
              <input #pathInputEl class="path-input" [class.path-input--focused]="pathFocused"
                [ngModel]="pathPending ? '' : pathModel"
                (ngModelChange)="onPathModelChange($event)"
                (keyup.enter)="pathEnter.emit()"
                (keyup.escape)="onPathEscape()"
                (focus)="onPathFocus()"
                (blur)="onPathBlur()"
                (mousedown)="onPathPointerDown($event)"
                (keydown)="onPathPointerDown()"
                [disabled]="pathDisabled || pathPending" />
              <button *ngIf="!pathPending" type="button" class="path-clear-btn"
                [title]="labels.filterClear" [disabled]="pathDisabled"
                (mousedown)="$event.preventDefault(); $event.stopPropagation()"
                (click)="onPathClear($event)">
                <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6"/></svg>
              </button>
            </div>
          </div>
          <button *ngIf="isToolbarItem(item)"
            (click)="onToolbarAction(item, $event)"
            [disabled]="isToolbarActionDisabled(item)"
            [title]="toolbarActionTitle(item)"
            class="icon-btn pane-toolbar-btn"
            [class.toggle-btn]="item === 'filter' || item === 'bookmark' || item === 'hidden'"
            [class.filter-toggle-btn]="item === 'filter'"
            [class.bm-btn]="item === 'bookmark'"
            [class.active]="isToolbarActionActive(item)"
            (mousedown)="blurPathInput(pathInputEl)">
            <svg *ngIf="item === 'back'" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M10 3L5 8l5 5"/></svg>
            <svg *ngIf="item === 'forward'" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M6 3l5 5-5 5"/></svg>
            <svg *ngIf="item === 'up'" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M8 13V3M4 6.5L8 3l4 3.5"/></svg>
            <svg *ngIf="item === 'refresh'" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 8a5.5 5.5 0 0 1 9.5-3.5"/><path d="M12 2.5v3H9"/><path d="M13.5 8a5.5 5.5 0 0 1-9.5 3.5"/><path d="M4 13.5v-3h3"/></svg>
            <svg *ngIf="item === 'home'" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7.5L8 3l5 4.5V13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7.5z"/><path d="M6.5 14V10h3v4"/></svg>
            <svg *ngIf="item === 'filter'" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 3h12l-4.5 5.5v4l-3 1.5v-5.5L2 3z"/></svg>
            <svg *ngIf="item === 'bookmark'" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M8 2.2L9.71 6.05 13.9 6.48 10.77 9.3 11.64 13.42 8 11.31 4.36 13.42 5.23 9.3 2.1 6.48 6.29 6.05 8 2.2z"/></svg>
            <svg *ngIf="item === 'hidden'" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 8s2.2-4.2 6.5-4.2S14.5 8 14.5 8 12.3 12.2 8 12.2 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2.2"/></svg>
          </button>
        </ng-container>
      </div>
      <div class="pane-filters" *ngIf="filterVisible">
        <input class="filter-input" [ngModel]="filterPending"
          (ngModelChange)="filterPendingChange.emit($event)"
          placeholder="{{ labels.filter }}"
          (keyup.enter)="applyFilter.emit()"
          (keyup.escape)="clearFilter.emit()" />
        <!-- ★ 2026-11-20（Deepseek-V4.1-Flash）：✓ / × 原本就是 SVG，但两条 path 的**包围盒不同**
             （✓ 10×8、× 8×8，同画在 16 格 / 12px 画布上），视觉上一个偏扁宽、一个偏方大；
             这里把两者统一成同一字面（9.2×7.6 与 7.6×7.6、同 stroke 2、同 13px 画布），
             再配合 .pane-filters 的 align-items:center，图标才和输入框同一水平线。 -->
        <button class="filter-btn filter-confirm" (click)="applyFilter.emit()" title="{{ labels.filterApply }}">
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3.4 8.4l3.4 3.4L12.6 4.2"/></svg>
        </button>
        <button class="filter-btn filter-clear" (click)="clearFilter.emit()" title="{{ labels.filterClear }}">
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6"/></svg>
        </button>
      </div>
      <div class="pane-list-wrap" [class.pane-drag-over]="dragOver">
        <!-- ★ 2026-10-24（Deepseek-V4.1-Flash）：tabindex="-1" 把列表滚动区从 Tab 序列里摘掉。
             Chromium 132+ 会把「可滚动容器」自动变成可聚焦区（隐式 tabindex=0），按 Tab 时它抢到焦点
             并画出 UA 的 :focus-visible 环（本机主题下是橙色，用户实测「左栏列表外圈一圈橙线」）。
             列表的键盘操作走 .nav-focus 游标 + 面板热键，不需要靠 Tab 进容器 ⇒ 显式 -1 最干净。 -->
        <div class="pane-list" tabindex="-1" [class]="listClass" [class.pane-flash]="flash" [class.has-groups]="!!groupRows"
          (dragover)="listDragOver.emit($event)"
          (dragenter)="listDragEnter.emit($event)"
          (dragleave)="listDragLeave.emit($event)"
          (drop)="listDrop.emit($event)"
          (mousedown)="listMouseDown.emit($event)"
          (mouseenter)="listMouseEnter.emit()"
          (wheel)="listWheel.emit($event)"
          (scroll)="listScroll.emit()"
          (click)="listClick.emit($event)"
          (contextmenu)="listContextMenu.emit($event)">
          <div class="entry dim" *ngIf="showNoSession">{{ labels.noSession }}</div>
          <div class="entry header" *ngIf="showHeader" [style.gridTemplateColumns]="headerColWidths || colWidths"
            (contextmenu)="headerContextMenu.emit($event)"
            (dragover)="onHeaderDragOver($event)"
            (drop)="onHeaderDragOver($event)">
            <span class="icon"></span>
            <!-- ★ 2026-10-12：name 现已纳入列顺序体系（见 panel-column-controller），与其他列走同一套
                 渲染/排序/缩放/拖拽重排逻辑，不再写死独立 span。colHeaderLabels[name] 即 i18n 的
                 「名称」文案；(mousedown)=onColHeaderMouseDown 使其可拖拽重排；(click)=onSortCol 单击排序。 -->
            <span *ngFor="let col of headerColsResolved; trackBy: trackByCol"
              class="{{col}} sortable"
              [class.header-col-resizing]="resizingCol === col"
              [class.header-col-dragging]="draggingCol === col"
              [class.header-col-drop-before]="dropIndicatorCol === col && !dropIndicatorAfter"
              [class.header-col-drop-after]="dropIndicatorCol === col && dropIndicatorAfter"
              (mousedown)="onColHeaderMouseDown(col, $event)"
              (click)="onSortCol(col)">
              {{ colHeaderLabels[col] }}<span class="sort-arrow" *ngIf="sortArrow(col)">{{ sortArrow(col) }}</span>
              <div class="col-resize-handle"
                [class.resizing]="resizingCol === col"
                (mousedown)="onColResizeMouseDown(col, $event)"
                (dblclick)="onColResizeDblClick(col, $event)"></div>
            </span>
          </div>
          <!-- 分组模式关闭：维持原有扁平渲染（性能路径不变） -->
          <!-- ★ 2026-10-20（Deepseek-V4.1-Flash）：pending 期间绝不渲染 entries ——
               左栏切远程的等待窗口里 entries 还是**本机**目录的内容，用户看到的就是
               「顶栏写连接中、下面列着本地文件」（截图实证）。 -->
          <ng-container *ngIf="!groupRows && !pending">
            <div class="entry" *ngFor="let e of entries; let i = index; trackBy: trackByFn"
            [attr.data-path]="e.fullPath"
            [attr.data-isdir]="e.isDirectory ? '1' : '0'"
            (click)="entryClick.emit({ entry: e, event: $event, index: i })"
            (dblclick)="entryDblClick.emit({ entry: e, event: $event })"
            (contextmenu)="entryContextMenu.emit({ entry: e, event: $event })"
            [class.selected]="isSelected(e)"
            [class.nav-focus]="isNavFocusedEntry(e)"
            [class.hidden-entry]="isHiddenEntry(e)"
            [class.locate-flash]="!!locatedPath && locatedPath === e.fullPath"
            [draggable]="draggable && isSelected(e)"
            (dragstart)="entryDragStart.emit({ entry: e, event: $event })"
            (dragend)="entryDragEnd.emit()"
            [style.gridTemplateColumns]="colWidths">
            <span class="icon">
              <!-- ★ 2026-09-21 P2：iconSrc/folderIcon 的结果已按扩展名 memo（见 _iconSrcMemo），
                   这里的多次求值只是 Map 查表，不再重跑规则匹配链 -->
              <ng-container *ngIf="e.isDirectory">
                <img *ngIf="folderIcon as src" class="custom-file-icon" [src]="src" alt="folder" draggable="false" />
                <ng-container *ngIf="!folderIcon">📁</ng-container>
              </ng-container>
              <ng-container *ngIf="!e.isDirectory">
                <img *ngIf="iconSrc(e) as src" class="custom-file-icon" [src]="src" [alt]="e.name" draggable="false" />
                <ng-container *ngIf="!iconSrc(e)">📄</ng-container>
              </ng-container>
              <!-- ★ 2026-09-08 issue #16：符号链接 / 快捷方式在图标**左下角**叠加 ↗ 角标
                   （2026-09-29 修正注释：实际是左下角，见 styles.ts 的 .link-badge） -->
              <span class="link-badge" *ngIf="isLinkEntry(e)" [title]="linkBadgeTitle(e)">
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 10.5 L10.5 5.5 M7 5.5 H10.5 V9"/></svg>
              </span>
            </span>
            <ng-container *ngFor="let col of visibleCols; trackBy: trackByCol">
              <span *ngIf="col === 'name'" class="name" [attr.title]="e.name">{{ inaccessiblePrefix(e) }}{{ displayName(e) }}</span>
              <span *ngIf="col !== 'name'" class="{{col}}" [attr.title]="colValue(col, e)">{{ colValue(col, e) }}</span>
            </ng-container>
            </div>
          </ng-container>
          <!-- 分组模式开启：分组表头行（点击箭头收展 / 点击其余区域全选该组）+ 条目行。
               表头行带 .header 类 → 框选/右键/空白判定等既有的 :not(.header) 选择器自动跳过 -->
          <ng-container *ngIf="groupRows && !pending">
            <ng-container *ngFor="let row of groupRows; trackBy: trackGroupRowFn">
              <div class="entry header group-row" *ngIf="row.kind === 'header'"
                [style.gridTemplateColumns]="colWidths"
                [attr.data-group-key]="row.bucketKey"
                [class.selected]="groupSelState(row) === 'all'"
                [class.partial]="groupSelState(row) === 'partial'"
                [class.nav-focus]="isNavFocusedHeader(row)"
                (click)="groupSelect.emit({ key: row.bucketKey, event: $event })">
                <!-- ★ 2026-09-30：内容包一层 .group-inner（跨全部列后内部 flex 排列）。
                     这一层是「宽度对齐」与「紧凑视觉」能同时成立的关键：行本身用父级绑定的
                     同一份列模板撑宽（与条目行逐像素一致），紧凑排列交给内层 flex。
                     详见 styles.ts 的 .entry.group-row / .group-inner 注释。 -->
                <span class="group-inner">
                  <span class="group-chevron" [title]="row.collapsed ? labels.groupExpand : labels.groupCollapse"
                    (click)="groupToggle.emit(row.bucketKey); $event.stopPropagation()">{{ row.collapsed ? '▸' : '▾' }}</span>
                  <span class="group-label" [attr.title]="row.label">{{ row.label }}</span>
                  <span class="group-count">({{ row.count }})</span>
                </span>
              </div>
              <div class="entry" *ngIf="row.kind === 'entry'"
                [class.zebra]="row.zebra"
                [attr.data-path]="row.entry.fullPath"
                [attr.data-isdir]="row.entry.isDirectory ? '1' : '0'"
                (click)="entryClick.emit({ entry: row.entry, event: $event, index: row.index })"
                (dblclick)="entryDblClick.emit({ entry: row.entry, event: $event })"
                (contextmenu)="entryContextMenu.emit({ entry: row.entry, event: $event })"
                [class.selected]="isSelected(row.entry)"
                [class.nav-focus]="isNavFocusedEntry(row.entry)"
                [class.hidden-entry]="isHiddenEntry(row.entry)"
                [class.locate-flash]="!!locatedPath && locatedPath === row.entry.fullPath"
                [draggable]="draggable && isSelected(row.entry)"
                (dragstart)="entryDragStart.emit({ entry: row.entry, event: $event })"
                (dragend)="entryDragEnd.emit()"
                [style.gridTemplateColumns]="colWidths">
                <span class="icon">
                  <ng-container *ngIf="row.entry.isDirectory">
                    <img *ngIf="folderIcon as src" class="custom-file-icon" [src]="src" alt="folder" draggable="false" />
                    <ng-container *ngIf="!folderIcon">📁</ng-container>
                  </ng-container>
                  <ng-container *ngIf="!row.entry.isDirectory">
                    <img *ngIf="iconSrc(row.entry) as src" class="custom-file-icon" [src]="src" [alt]="row.entry.name" draggable="false" />
                    <ng-container *ngIf="!iconSrc(row.entry)">📄</ng-container>
                  </ng-container>
                  <span class="link-badge" *ngIf="isLinkEntry(row.entry)" [title]="linkBadgeTitle(row.entry)">
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 10.5 L10.5 5.5 M7 5.5 H10.5 V9"/></svg>
                  </span>
                </span>
                <ng-container *ngFor="let col of visibleCols; trackBy: trackByCol">
                  <span *ngIf="col === 'name'" class="name" [attr.title]="row.entry.name">{{ inaccessiblePrefix(row.entry) }}{{ displayName(row.entry) }}</span>
                  <span *ngIf="col !== 'name'" class="{{col}}" [attr.title]="colValue(col, row.entry)">{{ colValue(col, row.entry) }}</span>
                </ng-container>
              </div>
            </ng-container>
          </ng-container>
          <!-- ★ 2026-10-20：连接断开时优先给「连接已断开」空态——
               原先左栏（本地 pane 承载远程端点）断开后会落到 hasError 分支，
               显示「无法访问（权限不足或路径不存在）」，把断线误报成权限问题（用户截图实证）。 -->
          <div class="pane-empty" *ngIf="pending || showEmpty || (connLost && entries.length === 0)">
            <ng-container *ngIf="pending; else notPending">{{ pendingLabel || labels.pending }}</ng-container>
            <ng-template #notPending>
              <ng-container *ngIf="connLost; else notConnLost">{{ labels.connLost }}</ng-container>
              <ng-template #notConnLost>
                <ng-container *ngIf="hasError">{{ labels.errorAccess }}</ng-container>
                <ng-container *ngIf="!hasError">{{ filterActive ? labels.noMatch : labels.empty }}</ng-container>
              </ng-template>
            </ng-template>
          </div>
        </div>
      </div>
      <div class="pane-actions-bar">
        <span class="selection-info">{{ selectionInfo }}</span>
      </div>
      <div class="pane-loading" *ngIf="loading">
        <div class="spinner"></div>
      </div>
    </div>
  `,
})
export class SftpFilePaneComponent {
  constructor(private hostRef: ElementRef<HTMLElement>) {}

  @Input() labelIcon = '🖥'
  @Input() paneLabel = ''
  /** ★ 2026-10-19（Deepseek-V4.1-Flash）：端点标识是否可点（唤起该栏的连接切换器）及其 tooltip */
  @Input() labelClickable = false
  @Input() labelTitle = ''
  /** ★ 2026-10-19（Hy3）：该栏切换器当前是否展开（驱动标识右侧角标翻转） */
  @Input() labelActive = false
  @Output() labelClick = new EventEmitter<MouseEvent>()
  @Input() listClass = 'local-pane'
  @Input() pathInput = ''
  /**
   * ★ 2026-11-05（Deepseek-V4.1-Flash）：路径面包屑。
   *   由**父组件**按端点风格（Windows 盘符 / POSIX 根）解析并折叠后传入 ——
   *   展示组件不去猜端点（`isLocal` 是槽位语义，左栏切远程时它仍是 true，铁律「槽位 ≠ 端点」）。
   *   空数组 = 无路径（未连接 / 正在连接），此时只渲染尾部编辑按钮。
   */
  @Input() pathCrumbs: Array<{ label: string; path: string; ellipsis?: boolean }> = []
  @Input() pathDisabled = false
  @Input() refreshDisabled = false
  @Input() canBack = false
  @Input() canForward = false
  @Input() canUp = false
  @Input() filterVisible = false
  @Input() filterPending = ''
  @Input() filterActive = ''
  @Input() bookmarksActive = false
  @Input() loading = false
  @Input() flash = false
  /** 地址栏定位高亮：需要闪烁定位的条目 fullPath（null = 不高亮）；与 [class.selected] 叠加提供一次性视觉强调 */
  @Input() locatedPath: string | null = null
  @Input() dragOver = false
  @Input() hasError = false
  /** ★ 2026-10-20：该栏的远程连接已断开（空态文案改报「连接已断开」，不再误报权限不足） */
  @Input() connLost = false
  /**
   * ★ 2026-10-20（Deepseek-V4.1-Flash，用户诉求「连接中的时候文件列表不是默认显示本地，
   *   不应该有内容才对」）：该栏正在建立连接。
   *   置位时：① 不渲染 entries（此刻内容还是**上一个端点**的，会误导）；
   *          ② 空态显示「连接中」而不是「此文件夹为空」。
   */
  @Input() pending = false
  /** 地址栏同步留空（pending 期间 pathModel 仍是上一个端点的占位路径，显示出来会自相矛盾） */
  @Input() pathPending = false
  /**
   * ★ 2026-10-20 续三十三（用户纠正文案）：pending 占位文案由父组件给 ——
   *   「等待连接」（等 Tabby 标签页/认证就绪）与「连接中」（自己开 SFTP 通道）语义不同，
   *   留空则回落 labels.pending（= status.connecting）。
   */
  @Input() pendingLabel = ''
  @Input() showNoSession = false
  @Input() showHeader = true
  @Input() showEmpty = false
  @Input() entries: any[] = []
  /** ★ 2026-09-28：分组显示行（null=未启用分组，走扁平渲染路径）；由父组件按 GroupByMode 构建并缓存 */
  @Input() groupRows: import('../core/grouping').GroupDisplayRow[] | null = null
  /** 自定义图标：用户指定的 SVG 资源目录（本地绝对路径，可空） */
  @Input() iconBaseDir = ''
  /** 自定义图标规则：扩展名（含点，如 .pdf）→ 资源目录内的 svg 文件名 */
  @Input() fileTypeIcons: { ext: string; svg: string; name?: string }[] = []
  /** 被禁用的内置图标 svg 文件名（这些图标不用于自动扩展名匹配） */
  @Input() disabledIconSvgs: string[] = []
  /** 文件夹图标 svg 文件名（空串 = 走 emoji 📁） */
  @Input() folderIconSvg = ''
  /** 内置图标目录（dist/assets/icons），用于默认扩展名映射，与用户目录相互独立 */
  @Input() bundledIconDir = ''
  @Input() visibleCols: string[] = []
  /** 表头预览列顺序（拖拽中可与数据列不同；空则跟随 visibleCols） */
  @Input() headerCols: string[] | null = null
  @Input() colWidths = ''
  /** 表头 grid 列宽（可与数据列不同，用于拖拽预览） */
  @Input() headerColWidths = ''
  @Input() sortBy = 'name'
  @Input() sortAsc = true
  @Input() draggable = true
  @Input() selectionInfo = ''
  // ★ 2026-09-20 A8 审计修复：删除死输入 isZh（从未被父模板传入，模板也未使用）
  @Input() isLocal = true
  @Input() paneCustomOrder: Array<'label' | 'path' | 'back' | 'forward' | 'up' | 'refresh' | 'home' | 'filter' | 'bookmark' | 'hidden'> = ['label', 'back', 'forward', 'up', 'refresh', 'home', 'path', 'hidden', 'filter', 'bookmark']
  /** 被隐藏的工具栏项（设置页定制工具栏中取消勾选的项） */
  @Input() paneHiddenItems: string[] = []
  /** ★ 2026-11-26（Hy4 flash）：面板过窄时临时隐藏的「标识类」工具栏按钮（filter/bookmark/hidden）。
   *  由父组件传视图态，不写 paneHiddenItems（那是用户配置），窗口拉宽后自动恢复。 */
  @Input() compactToolbarHidden: string[] = []
  /** 当前面板是否显示隐藏文件（眼睛图标按钮的激活态） */
  @Input() showHidden = false
  @Input() colHeaderLabelFn: (col: string) => string = (c) => c
  @Input() colValueFn: (col: string, e: any) => string = () => ''
  @Input() isSelectedFn: (e: any) => boolean = () => false
  /**
   * ★ 2026-09-29：方向键**焦点键**（父组件 navFocusKey(pane) 传入）。
   * 条目行 = fullPath；分组头行 = NAV_HEADER_KEY_PREFIX + bucketKey；null / '' = 无键盘焦点。
   * 命中哪一行，哪一行就带 .nav-focus（键盘游标）——与「选中」(.selected) 是两套语义：
   * 选中 = 该条目已入选（可能有多行同时亮）；游标 = ↑/↓ 当前停在哪一行（全列表至多一行）。
   * 单条目分组必须有游标，否则「停在表头」与「停在唯一那条文件上」屏幕完全一样。
   */
  @Input() navFocusKey: string | null = null
  @Input() sortArrowFn: (col: string) => string = () => ''
  @Input() trackByFn: (index: number, e: any) => any = (i) => i
  /** 父组件正在拖拽调整的列名（用于高亮表头与分隔线） */
  @Input() resizingCol: string | null = null
  /** 正在拖拽排序的列名 */
  @Input() draggingCol: string | null = null
  /** 落点指示：目标列名 */
  @Input() dropIndicatorCol: string | null = null
  /** 落点指示：是否在目标列右侧 */
  @Input() dropIndicatorAfter = false

  get headerColsResolved(): string[] {
    return this.headerCols && this.headerCols.length ? this.headerCols : this.visibleCols
  }

  /**
   * 返回图标 URL（file://...），匹配优先级：
   *   1) 用户自定义规则（fileTypeIcons → 有效图标目录：用户目录优先，否则插件内置目录）
   *   2) 内置默认扩展名映射（DEFAULT_ICON_MAP → bundledIconDir）
   *   3) 均未匹配 → default.svg 兜底（统一图标，不再回退 emoji 📄）
   * 仅对文件生效；文件夹始终返回 null（沿用默认 📁）。
   */
  /** 有效图标目录：用户指定优先；留空则回退插件内置目录 */
  private get effectiveIconBaseDir(): string {
    const u = (this.iconBaseDir || '').trim().replace(/\\/g, '/').replace(/\/+$/, '')
    return u ? u : (this.bundledIconDir || '')
  }

  /** 有效图标目录对应的 svg 文件名集合（缓存，O(1) 校验，避免对不存在的文件发出 404 请求） */
  private _validIconFiles: Set<string> | null = null
  private _validIconDirCache: string = ''
  /** 刷新 svg 文件名缓存（仅当目录变化时执行一次 readdir） */
  private _refreshValidIconFiles(): Set<string> {
    const dir = this.effectiveIconBaseDir
    if (this._validIconFiles && this._validIconDirCache === dir) return this._validIconFiles
    // ★ 2026-09-21 P2：目录变了，按旧目录算出的图标 URL 全部失效（兜住数组 Input
    //   被原地修改、ngOnChanges 不触发的情况）。清在赋值之前，调用方随后写回的是新值。
    this._clearIconMemo()
    const set = new Set<string>()
    if (dir) {
      try {
        const files = fs.readdirSync(dir)
        for (const f of files) {
          if (typeof f !== 'string' || !f.toLowerCase().endsWith('.svg')) continue
          // ★ 2026-11-15 审计修复（C3，修改人：DD1024z，修改时间：2026-11-15）：
          //   下行会拼成 `file://` + path.join(dir, name)。readdir 正常不会返回含分隔符的名，
          //   但图标目录/规则名都可能被外部配置写坏（导入备份、手改 config.yaml），
          //   这里只接受纯 basename，杜绝 `../` 拼到目录外再被 <img> 读走。
          if (/[\\/]/.test(f) || f === '.' || f === '..' || /\.\./.test(f)) continue
          set.add(f)
        }
      } catch { /* 目录不可读则保持空集，所有自定义规则失效，回退内置/emoji */ }
    }
    this._validIconFiles = set
    this._validIconDirCache = dir
    return set
  }
  /** 公共校验：某个 svg 文件名是否真实存在于有效图标目录 */
  svgFileExists(svg: string): boolean {
    if (!svg) return false
    return this._refreshValidIconFiles().has(svg)
  }

  /**
   * ★ 2026-09-21 P2 修复：图标 URL 按扩展名 memo。
   * 数据列早已用 _cells 预计算，图标列却还在模板里按行调用 —— 每轮变更检测（传输进度
   * tick、ResizeObserver 布局刷新都会触发）都要为每一行重跑规则匹配链。
   * 结果只取决于扩展名与图标相关 Input，因此按 ext 缓存；Input 变化时在 ngOnChanges 清空。
   */
  private _iconSrcMemo = new Map<string, string | null>()
  private _folderIconMemo: { v: string | null } | null = null

  private _clearIconMemo(): void {
    this._iconSrcMemo.clear()
    this._folderIconMemo = null
  }

  iconSrc(e: any): string | null {
    // ★ 2026-09-20 P0-1 审计修复：无图标配置时提前短路，避免无谓走完整匹配链（含 readdirSync 缓存查询）
    if (!this.bundledIconDir && !this.iconBaseDir) return null
    if (!e || e.isDirectory) return null
    const name: string = e.name || ''
    // ★ 2026-09-08 issue #16：Windows .lnk 快捷方式文件名后缀是 .lnk，需改用 linkTarget 的扩展名去匹配目标类型图标
    //   （真 symlink 无 linkTarget，链接名本身通常已带目标扩展名，直接用 name 即可）
    const iconName = (e.linkTarget && !e.isSymlink) ? (e.linkTarget || name) : name
    const dot = iconName.lastIndexOf('.')
    // ★ 2026-08-25 修复：不再对无扩展名文件提前返回 null——应让其走到步骤3 default.svg 兜底，统一显示彩色 SVG 而非回退 emoji
    const ext = (dot > 0) ? iconName.slice(dot).toLowerCase() : ''

    const memoHit = this._iconSrcMemo.get(ext)
    if (memoHit !== undefined) return memoHit
    const resolved = this._resolveIconSrcForExt(ext)
    this._iconSrcMemo.set(ext, resolved)
    return resolved
  }

  /** 按扩展名解析图标 URL（iconSrc 的实际匹配链，结果由 _iconSrcMemo 缓存） */
  private _resolveIconSrcForExt(ext: string): string | null {
    // 1) 用户自定义规则（最高优先级）；svg 必须真实存在于图标目录（缓存校验），否则跳过以避免 404
    if (ext && this.fileTypeIcons && this.fileTypeIcons.length) {
      const validSet = this._refreshValidIconFiles()
      const rule = this.fileTypeIcons.find(r => (r.ext || '').toLowerCase() === ext)
      if (rule && rule.svg && !this.disabledIconSvgs.includes(rule.svg) && validSet.has(rule.svg)) {
        const dir = this.effectiveIconBaseDir
        if (dir) {
          try { return 'file://' + path.join(dir, rule.svg) } catch { /* ignore */ }
        }
      }
    }

    // 2) 内置默认映射（无需用户配置，跳过被禁用的图标；内置 svg 必然存在，不需再校验）
    if (this.bundledIconDir) {
      const svg = DEFAULT_ICON_MAP[ext]
      if (svg && !this.disabledIconSvgs.includes(svg)) {
        try { return 'file://' + path.join(this.bundledIconDir, svg) } catch { /* ignore */ }
      }
    }

    // 3) ★ 2026-08-25：未匹配任何规则的文件一律用 default.svg 兜底（统一图标，取代 📄 emoji）
    const def = 'default.svg'
    if (this.bundledIconDir && !this.disabledIconSvgs.includes(def)) {
      try { return 'file://' + path.join(this.bundledIconDir, def) } catch { /* ignore */ }
    }

    return null
  }

  /**
   * 文件夹图标 URL：folderIconSvg 优先（指向有效目录且文件真实存在且未禁用），否则返回 null（模板回退 📁）
   */
  folderIconSrc(): string | null {
    if (this._folderIconMemo) return this._folderIconMemo.v
    const v = this._computeFolderIconSrc()
    this._folderIconMemo = { v }
    return v
  }

  /** 模板用：与行无关，缓存后每轮 CD 只读字段（原先每个目录行都要调 2 次方法） */
  get folderIcon(): string | null {
    return this.folderIconSrc()
  }

  private _computeFolderIconSrc(): string | null {
    const svg = (this.folderIconSvg || '').trim()
    if (!svg || this.disabledIconSvgs.includes(svg)) return null
    if (!this.svgFileExists(svg)) return null
    const dir = this.effectiveIconBaseDir
    if (!dir) return null
    try { return 'file://' + path.join(dir, svg) } catch { return null }
  }

  /** 端点标识点击（面板据此打开该栏的连接切换器） */
  onPaneLabelClick(ev: MouseEvent): void {
    if (!this.labelClickable) return
    ev.stopPropagation()
    this.labelClick.emit(ev)
  }

  @Output() pathInputChange = new EventEmitter<string>()
  @Output() pathEnter = new EventEmitter<void>()
  @Output() pathBlur = new EventEmitter<void>()
  /** 点击面包屑节点（跳转到该层）；ellipsis 节点不发此事件，改为弹出被收起的祖先列表 */
  @Output() pathCrumbClick = new EventEmitter<{ path: string; event: MouseEvent }>()
  /** 点击节点之间的 ›（由父组件列出该节点下的文件夹并弹下拉） */
  @Output() pathSepClick = new EventEmitter<{ path: string; event: MouseEvent }>()
  /**
   * ★ 2026-11-05（用户反馈「点 › 列文件夹比直接进目录慢」）：
   *   鼠标停在 › 上就通知父组件**预读**该层子目录（父组件 120ms 防抖后再读）。
   *   人手点到连接符通常已停留超过防抖窗口 ⇒ 点击时命中缓存，菜单一次渲染到位。
   */
  @Output() pathSepHover = new EventEmitter<{ path: string; event: MouseEvent }>()
  /**
   * ★ 2026-11-05（用户诉求「路径宽度不够时把前面的节点收起来，点连接符能跳到被收起的层级」）：
   *   点了「…」（或被收起层级右侧那个 ›）时发出**被收起的祖先节点**，由父组件弹下拉供跳转。
   */
  @Output() pathCollapsedClick = new EventEmitter<{ items: Array<{ name: string; path: string }>; event: MouseEvent }>()
  @Output() nav = new EventEmitter<PaneNavAction>()
  @Output() filterPendingChange = new EventEmitter<string>()
  @Output() applyFilter = new EventEmitter<void>()
  @Output() clearFilter = new EventEmitter<void>()
  @Output() listDragOver = new EventEmitter<DragEvent>()
  @Output() listDragEnter = new EventEmitter<DragEvent>()
  @Output() listDragLeave = new EventEmitter<DragEvent>()
  @Output() listDrop = new EventEmitter<DragEvent>()
  @Output() listMouseDown = new EventEmitter<MouseEvent>()
  @Output() listMouseEnter = new EventEmitter<void>()
  @Output() listScroll = new EventEmitter<void>()
  /** ★ 2026-09-29：列表滚轮事件（面板侧据此实现「滚轮上滚/下滚」类面板快捷键） */
  @Output() listWheel = new EventEmitter<WheelEvent>()
  @Output() listClick = new EventEmitter<MouseEvent>()
  @Output() listContextMenu = new EventEmitter<MouseEvent>()
  @Output() headerContextMenu = new EventEmitter<MouseEvent>()
  @Output() sort = new EventEmitter<PaneSortAction>()
  @Output() colResizeStart = new EventEmitter<{ col: string; event: MouseEvent }>()
  @Output() colResizeAutoFit = new EventEmitter<{ col: string }>()
  @Output() colHeaderReorderStart = new EventEmitter<{ col: string; event: MouseEvent }>()
  @Output() entryClick = new EventEmitter<{ entry: any; event: MouseEvent; index: number }>()
  @Output() entryDblClick = new EventEmitter<{ entry: any; event: MouseEvent }>()
  @Output() entryContextMenu = new EventEmitter<{ entry: any; event: MouseEvent }>()
  @Output() entryDragStart = new EventEmitter<{ entry: any; event: DragEvent }>()
  @Output() entryDragEnd = new EventEmitter<void>()
  @Output() toggleBookmarks = new EventEmitter<MouseEvent>()
  /** ★ 2026-09-28：分组表头行箭头点击（收/展该分组，参数=分组 key） */
  @Output() groupToggle = new EventEmitter<string>()
  /**
   * ★ 2026-10-12：分组表头行其余区域点击。
   *
   * 载荷由 `string`（分组 key）改为 `{ key, event }` —— 必须带原始 MouseEvent，
   * 因为父组件要按 **修饰键**区分三种语义（无修饰=清空本侧选中 / Ctrl=切换整组 /
   * Shift 同义），只有事件对象才拿得到 ctrlKey / metaKey / shiftKey。
   * （此前只传 key，父组件无法区分修饰键 ⇒ 框选后点分组头会变成「整组全选」，
   *   与「点击条目行 = 单选覆盖」的通用心智不符。）
   *
   * ⚠ 破坏性变更：本输出全项目仅面板模板两处消费（已同步修改），无其他调用方。
   */
  @Output() groupSelect = new EventEmitter<{ key: string; event: MouseEvent }>()

  @Input() i18n!: SftpI18nService

  get resolvedPaneCustomOrder(): Array<'label' | 'path' | 'back' | 'forward' | 'up' | 'refresh' | 'home' | 'filter' | 'bookmark' | 'hidden'> {
    const allowed: Array<'label' | 'path' | 'back' | 'forward' | 'up' | 'refresh' | 'home' | 'filter' | 'bookmark' | 'hidden'> = ['label', 'path', 'back', 'forward', 'up', 'refresh', 'home', 'hidden', 'filter', 'bookmark']
    // 先只按合法项过滤顺序：仅当配置损坏（无任何合法项）时才兜底回默认全量
    const order = this.paneCustomOrder.filter((x): x is any => allowed.includes(x as any))
    const base = order.length ? order : allowed
    // 再按用户勾选过滤：全部取消勾选时允许返回空数组（工具栏整体不显示）
    // ★ 2026-11-26（Hy4 flash）：叠加紧凑态临时隐藏（只影响显示，不改用户的 paneHiddenItems）
    return base.filter(x => !this.paneHiddenItems.includes(x) && !this.compactToolbarHidden.includes(x))
  }

  isToolbarItem(item: string): item is 'back' | 'forward' | 'up' | 'refresh' | 'home' | 'filter' | 'bookmark' | 'hidden' {
    return ['back', 'forward', 'up', 'refresh', 'home', 'filter', 'bookmark', 'hidden'].includes(item)
  }

  onToolbarAction(action: 'back' | 'forward' | 'up' | 'refresh' | 'home' | 'filter' | 'bookmark' | 'hidden', event: MouseEvent): void {
    if (action === 'bookmark') {
      event.stopPropagation()
      this.toggleBookmarks.emit(event)
      return
    }
    if (action === 'hidden') {
      event.stopPropagation()
      this.nav.emit('toggleHidden')
      return
    }
    this.nav.emit(action === 'filter' ? 'toggleFilter' : action)
  }

  isToolbarActionDisabled(action: 'back' | 'forward' | 'up' | 'refresh' | 'home' | 'filter' | 'bookmark' | 'hidden'): boolean {
    if (action === 'back') return !this.canBack
    if (action === 'forward') return !this.canForward
    if (action === 'up') return !this.canUp
    if (action === 'refresh' || action === 'home') return this.refreshDisabled
    if (action === 'hidden') return false
    return false
  }

  isToolbarActionActive(action: 'back' | 'forward' | 'up' | 'refresh' | 'home' | 'filter' | 'bookmark' | 'hidden'): boolean {
    if (action === 'filter') return this.filterVisible || !!this.filterActive
    if (action === 'bookmark') return this.bookmarksActive
    if (action === 'hidden') return this.showHidden
    return false
  }

  toolbarActionTitle(action: 'back' | 'forward' | 'up' | 'refresh' | 'home' | 'filter' | 'bookmark' | 'hidden'): string {
    // 读预算缓存（_rebuildLabels 在语言切换时更新），避免每次变更检测重复 i18n.t()
    return this._toolbarTitles[action] || ''
  }

  pathFocused = false
  /**
   * ★ 2026-11-05：地址栏两态 —— false = 面包屑（默认），true = 输入框。
   *   进入途径三条（都在模板里收口到 onEditRequest）：点击非节点/非连接符的空白、
   *   点击尾部固定的 ✎、点击被折叠的「…」。
   */
  pathEditing = false
  /** ★ 2026-11-18（Hy4 Flash）：待兑现的「进编辑态聚焦到末尾」请求（ngIf 创建 input 后消费） */
  private _pendingPathFocus = false
  @ViewChild('pathInputEl', { static: false }) pathInputRef?: ElementRef<HTMLInputElement>
  @ViewChild('crumbsEl', { static: false }) crumbsRef?: ElementRef<HTMLElement>
  @ViewChild('panePathEl', { static: false }) panePathRef?: ElementRef<HTMLElement>

  /**
   * ★ 2026-11-05（用户实测：`D: › Dow…` —— 明明整条地址栏空着，节点却被截断）：
   *   面包屑不再靠 CSS 裁切，而是**按可用宽度把前段收进「…」**。
   *   本字段 = 被收起的**前段个数**（0 = 全部显示）。渲染见 `visibleCrumbs`，计算见 `_fitCrumbs`。
   */
  crumbCollapse = 0
  private _crumbFitTimer: any = null
  private _crumbRO: any = null
  /** visibleCrumbs 的极简缓存：同源数组 + 同折叠数 ⇒ 返回同一引用（铁律 25：避免行重复重建） */
  private _visSrc: Array<{ label: string; path: string; ellipsis?: boolean }> | null = null
  private _visN = -1
  private _visOut: Array<{ label: string; path: string; ellipsis?: boolean; hidden?: Array<{ label: string; path: string }> }> = []

  /** 本地编辑缓冲：聚焦时与父组件的 pathInput 解耦，避免 CD 期间父级把路径
   *  重置为已提交值（如后台刷新/心跳）导致正在输入的内容被清掉、表现为"无法输入"。
   *  失焦或外部导航时由 ngOnChanges 同步回已提交路径。 */
  pathModel = ''
  private _pathFocused = false
  /** ★ 2026-11-23（修复全选）：进入编辑态时的路径快照 —— 重试全选期间若 input 值偏离快照，
   *   说明用户已开始输入，立即停手不再抢选区。 */
  private _pathEditSnapshot = ''
  /** 用户对编辑框的手动交互标记（mousedown/keydown）：置位后重试链立即停止，尊重用户光标定位 */
  private _pathUserInteracted = false
  /** 窗口焦点补偿的监听器引用：窗口未获得焦点时 focus() 被吞，等窗口 focus 事件再补一次 */
  private _pathWinFocusListener: (() => void) | null = null

  /**
   * 功能描述：外壳静态文案缓存（筛选/空状态/表头/工具栏标题/列头）。避免模板在每次变更检测里
   *          重复调用 i18n.t()；仅在语言切换（父组件替换 i18n 实例 → @Input i18n 引用变化）时重算。
   * 创建人：DD1024z + Hy3
   * 创建时间：2026-07-23
   */
  labels = { filter: '', filterApply: '', filterClear: '', noSession: '', name: '', errorAccess: '', connLost: '', pending: '', noMatch: '', empty: '', groupExpand: '', groupCollapse: '', editPath: '', sepTitle: '' }
  private _toolbarTitles: Record<string, string> = {}
  colHeaderLabels: Record<string, string> = {}

  private _rebuildLabels(): void {
    const t = (k: string, params?: Record<string, string | number>) => (this.i18n ? this.i18n.t(k, params) : '')
    this.labels = {
      filter: t('pane.filter'),
      filterApply: t('filter.apply'),
      filterClear: t('filter.clear'),
      noSession: t('notify.noSSHSession'),
      name: t('file.name'),
      errorAccess: t('pane.errorAccess'),
      connLost: t('pane.connLost'),
      // ★ 2026-10-20（Deepseek-V4.1-Flash）：连接建立中的占位文案（复用既有 key，24 语言已齐）
      pending: t('status.connecting'),
      noMatch: t('pane.noMatch'),
      empty: t('pane.empty'),
      groupExpand: t('group.expand'),
      groupCollapse: t('group.collapse'),
      editPath: t('pane.editPath'),
      // ★ 2026-11-05：连接符 › 的 tooltip（原先写死成一个「▾」字符）
      sepTitle: t('pane.sepMenuTitle'),
    }
    this._toolbarTitles = {
      back: t('pane.back'), forward: t('pane.forward'), up: t('pane.up'),
      refresh: t('pane.refresh'), home: t('pane.home'), filter: t('pane.filterBtn'),
      // ★ 2026-10-19（Deepseek-V4.1-Flash）：bookmark.title 带 {pane} 占位（"{pane}书签"），
      //   原先只传 key 不传参 ⇒ 按钮 tooltip 直接显示成「{pane} 书签」。这里补上 { pane }。
      bookmark: t('bookmark.title', { pane: this.paneLabel }),
      hidden: t('pane.showHidden'),
    }
    // 预算所有可能列的表头文案（按 col 查表，列增减/重排无需重算）
    const cols = ['name', 'size', 'date', 'created', 'perms', 'mode', 'access', 'owner', 'group', 'path', 'ext']
    const map: Record<string, string> = {}
    for (const c of cols) map[c] = this.colHeaderLabelFn(c)
    this.colHeaderLabels = map
  }

  ngOnInit(): void {
    this.pathModel = this.pathInput
    this._rebuildLabels()
  }

  ngOnChanges(changes: SimpleChanges): void {
    // 仅在非聚焦态同步父级 pathInput，聚焦编辑时绝不覆盖用户正在输入的内容
    // ★ 2026-11-05：编辑态（哪怕 input 还没拿到焦点）同样不覆盖 —— 否则用户点开编辑、
    //   后台刷新恰好推来一个新 pathInput，光标下的内容会被换掉（表现为「点开就变了个路径」）。
    if (changes.pathInput && !this._pathFocused && !this.pathEditing) {
      this.pathModel = this.pathInput
    }
    // 语言切换时父组件会重建 i18n 实例（引用变化）；列头映射函数也可能随之更新 → 重算文案缓存
    // ★ 2026-10-19（Deepseek-V4.1-Flash）：paneLabel 参与书签按钮 tooltip 插值，变化时同样要重算
    if (changes.i18n || changes.colHeaderLabelFn || changes.paneLabel) {
      this._rebuildLabels()
    }
    // 图标目录变化时让缓存失效，下次 iconSrc/folderIconSrc 重新 readdir
    if (changes.iconBaseDir || changes.bundledIconDir) {
      this._validIconFiles = null
      this._validIconDirCache = ''
    }
    // ★ 2026-09-21 P2：图标 memo 依赖这几个 Input，任一变化都要清空
    if (changes.iconBaseDir || changes.bundledIconDir || changes.fileTypeIcons
      || changes.disabledIconSvgs || changes.folderIconSvg) {
      this._clearIconMemo()
    }
    // ★ 2026-11-05：路径变了 / 退出编辑态要重新按宽度决定「…」折叠几位
    if (changes.pathCrumbs || changes.pathInput || changes.pathEditing || changes.pathPending) {
      this._scheduleCrumbFit()
    }
  }

  ngAfterViewInit(): void {
    // 地址栏宽度会随「面板拖宽 / 两栏分栏比例 / 工具栏按钮增减」变化，只靠 ngOnChanges 不够
    this._scheduleCrumbFit()
    try {
      const host: HTMLElement | undefined = this.panePathRef?.nativeElement
      const RO = (window as any).ResizeObserver
      if (host && RO) {
        this._crumbRO = new RO(() => this._scheduleCrumbFit())
        this._crumbRO.observe(host)
      }
    } catch { /* ignore */ }
  }

  /** input 由 ngIf 创建，ViewChild 要到 CD 之后才可用 —— 这里是最早的可靠兑现点 */
  ngAfterViewChecked(): void {
    this._flushPathFocus()
  }

  ngOnDestroy(): void {
    if (this._crumbFitTimer !== null) { clearTimeout(this._crumbFitTimer); this._crumbFitTimer = null }
    try { this._crumbRO?.disconnect?.() } catch { /* ignore */ }
    this._crumbRO = null
    // 销毁后不再抢焦点（兜底 setTimeout 可能还未兑现）
    this._pendingPathFocus = false
    // 移除窗口焦点补偿监听（若还挂着）
    if (this._pathWinFocusListener) {
      window.removeEventListener('focus', this._pathWinFocusListener)
      this._pathWinFocusListener = null
    }
  }

  /**
   * 用户在编辑框上按下鼠标/键盘：置交互标记，重试全选链立即停手，尊重用户手动定位光标。
   * mousedown 同时 stopPropagation（避免冒泡到面板外层触发其它行为）。
   */
  onPathPointerDown(ev?: MouseEvent): void {
    this._pathUserInteracted = true
    if (ev) ev.stopPropagation()
  }

  onPathFocus(): void {
    this._pathFocused = true
    this.pathFocused = true
    // ★ 2026-11-23：仅在非编辑态聚焦时同步 pathModel（避免覆盖 _flushPathFocus 的 select()）。
    //   编辑态进入时已在 onEditRequest 里赋过值；此处再赋值会触发 CD → DOM 更新 → 选区被重置。
    if (!this.pathEditing) {
      this.pathModel = this.pathInput
    }
    // [path-edit 诊断] 焦点进入 input 时的选区状态
    try {
      const el = this.pathInputRef?.nativeElement
      if (el) log.info(`[path-edit] onPathFocus: editing=${this.pathEditing} sel=${el.selectionStart}/${el.selectionEnd} len=${el.value.length} active=${document.activeElement === el}`)
    } catch { /* ignore */ }
  }

  onPathModelChange(v: string): void {
    this.pathModel = v
    this.pathInputChange.emit(v)
  }

  /**
   * ★ 2026-11-20（Deepseek-V4.1-Flash）：清空地址栏输入（编辑态右侧 ×）。
   *   只清输入内容、不退出编辑态：清完把光标放回输入框，用户可以直接重输新路径。
   *   创建人：DD1024z（Deepseek-V4.1-Flash） 创建时间：2026-11-20
   */
  onPathClear(ev?: MouseEvent): void {
    if (ev) ev.stopPropagation()
    if (this.pathDisabled || this.pathPending) return
    this.pathModel = ''
    this.pathInputChange.emit('')
    const el = this.pathInputRef?.nativeElement
    if (el) {
      try { el.focus(); el.setSelectionRange(0, 0) } catch { /* ignore */ }
    }
  }

  onPathBlur(): void {
    this._pendingPathFocus = false
    this._pathFocused = false
    this.pathFocused = false
    // ★ 2026-11-05：失焦即回到面包屑，避免编辑态 input 一直占着地址栏
    this.pathEditing = false
    this.pathBlur.emit()
    // [path-edit 诊断]
    try {
      const el = this.pathInputRef?.nativeElement
      if (el) log.info(`[path-edit] onPathBlur: sel=${el.selectionStart}/${el.selectionEnd} active=${document.activeElement === el}`)
    } catch { /* ignore */ }
  }

  /** Esc：放弃本次输入（不提交），恢复成已提交路径并退出编辑态 */
  onPathEscape(): void {
    this._pendingPathFocus = false
    this.pathModel = this.pathInput
    this.pathEditing = false
    this._pathFocused = false
    this.pathFocused = false
    this.pathBlur.emit()
  }

  /**
   * 点击面包屑空白处 → 进入编辑态。
   * 节点 / 连接符 / ✎ 各自的 click 已 stopPropagation，能走到这里的只有真正的空白。
   */
  onCrumbsAreaClick(ev: MouseEvent): void {
    if ((ev.target as HTMLElement).closest('.path-crumb, .path-sep, .path-edit-btn')) return
    this.onEditRequest()
  }

  /** 点击节点：跳到该层；「…」→ 弹出被收起的前段（不是进编辑态，用户明确要求可跳转） */
  onCrumbClick(c: { label: string; path: string; ellipsis?: boolean; hidden?: Array<{ label: string; path: string }> }, ev: MouseEvent): void {
    ev.stopPropagation()
    if (c.ellipsis) { this._emitCollapsed(c, ev); return }
    if (!c.path) { this.onEditRequest(); return }
    this.pathCrumbClick.emit({ path: c.path, event: ev })
  }

  /** 鼠标停在 › 上：通知父组件预读（被收起的「…」不预读 —— 它弹的是现成祖先数组） */
  onSepHover(c: { label: string; path: string; ellipsis?: boolean }, ev: MouseEvent): void {
    if (c.ellipsis || !c.path) return
    this.pathSepHover.emit({ path: c.path, event: ev })
  }

  /** 点击节点之间的 ›：交给父组件列出该节点下的文件夹；「…」后面的那个 › 列被收起的祖先 */
  onSepClick(c: { label: string; path: string; ellipsis?: boolean; hidden?: Array<{ label: string; path: string }> }, ev: MouseEvent): void {
    ev.stopPropagation()
    if (c.ellipsis) { this._emitCollapsed(c, ev); return }
    if (!c.path) return
    this.pathSepClick.emit({ path: c.path, event: ev })
  }

  /** 「…」/其后 › 的共用出口：把被收起的祖先节点交给父组件弹下拉 */
  private _emitCollapsed(
    c: { hidden?: Array<{ label: string; path: string }> },
    ev: MouseEvent,
  ): void {
    const items = (c.hidden || [])
      .filter(h => !!h.path)
      .map(h => ({ name: h.label, path: h.path }))
    // 没有可跳的祖先（异常数据）⇒ 退回编辑态，至少还能看完整路径
    if (!items.length) { this.onEditRequest(ev); return }
    this.pathCollapsedClick.emit({ items, event: ev })
  }

  /**
   * 切换到输入框并聚焦（✎ / 空白 / 「…」三个入口共用）。
   *
   * ★ 2026-11-22（Deepseek-V4.1-Flash）：进入编辑态**默认全选整条路径**（用户要求，与浏览器地址栏
   *   习惯一致 —— 点开即全选，直接敲字整体替换，不用先手动删）。
   *   ⚠ 时序：input 由 ngIf 在下一轮 CD 才创建，原来 setTimeout(0) 只是「等一拍」，拿不到
   *   ViewChild 就静默放弃（表现为输入框出来了却没焦点，随后 blur 退回面包屑）。现在挂
   *   _pendingPathFocus，在 ngAfterViewChecked 里 input 一挂上就兑现，并用 setTimeout 兜底
   *   （flag 保证只兑现一次、不会反复抢光标）。
   */
  onEditRequest(_ev?: MouseEvent): void {
    if (_ev) _ev.stopPropagation()
    if (this.pathDisabled || this.pathPending || this.pathEditing) return
    this.pathModel = this.pathInput
    this.pathEditing = true
    this._pendingPathFocus = true
    // ★ 2026-11-23：快照进入编辑态的路径 + 清交互标记（重试全选链的停止条件依据）
    this._pathEditSnapshot = this.pathInput
    this._pathUserInteracted = false
    // [path-edit 诊断]
    log.info(`[path-edit] onEditRequest: input="${this.pathInput}"`)
    // 兜底：某些宿主时序下 AfterViewChecked 不会兑现（如面板正在整体重建），下一拍再试
    setTimeout(() => this._flushPathFocus(), 0)
  }

  /** 兑现进入编辑态的聚焦请求：input 挂载后聚焦并**全选整条路径**；一次性，不重复抢焦点 */
  private _flushPathFocus(): void {
    if (!this._pendingPathFocus) return
    const el = this.pathInputRef?.nativeElement
    if (!el) return
    // ★ 2026-11-23：*ngIf 重建后 ViewChild 可能仍指向已从 DOM 摘除的旧 input，只认还挂在文档里的
    if (!el.isConnected) return
    this._pendingPathFocus = false
    try {
      el.focus()
      // [path-edit 诊断]
      log.info(`[path-edit] flush: after focus sel=${el.selectionStart}/${el.selectionEnd} len=${el.value.length} active=${document.activeElement === el}`)
      if (document.activeElement !== el) {
        // 窗口/面板尚未获得焦点时 focus() 会被静默吞掉：等窗口下一次获得焦点再补一次（Wayview 同款补偿）
        const listener = () => {
          if (this._pathWinFocusListener === listener) {
            window.removeEventListener('focus', listener)
            this._pathWinFocusListener = null
          }
          if (!this.pathEditing || !el.isConnected) return
          try { el.focus(); this._selectAllWhenReady(el, 0) } catch { /* ignore */ }
        }
        this._pathWinFocusListener = listener
        window.addEventListener('focus', listener)
        setTimeout(() => {
          if (this._pathWinFocusListener === listener) {
            window.removeEventListener('focus', listener)
            this._pathWinFocusListener = null
          }
        }, 3000)
        return
      }
      this._selectAllWhenReady(el, 0)
    } catch { /* ignore */ }
  }

  /**
   * 全选整条路径，但必须等到 [ngModel] 的 value 真正写入 DOM。
   * 实测（宿主时序）：select() 执行时 input.value 仍是空串（len=0），80ms 后 value 才写入且
   * 选区被重置到末尾 —— 单次 select 必然落空。因此每拍 select 一次并检查选区，直到选区完整
   * 覆盖整条路径；期间用户一旦开始输入（value 偏离快照）或手动交互（mousedown/keydown）
   * 立即停手，绝不与用户抢输入。参考 Wayview 的「多拍 + 焦点补偿」做法。
   */
  private _selectAllWhenReady(el: HTMLInputElement, attempt: number): void {
    if (!this.pathEditing || !el.isConnected || attempt > 24) return
    if (document.activeElement !== el || this._pathUserInteracted) return
    try {
      el.select()
      const v = el.value
      // 用户已开始输入（value 非空且偏离进入编辑态时的快照）→ 停手；
      // value 为空 = [ngModel] 尚未写入，继续等下一拍。
      if (v.length > 0 && v !== this._pathEditSnapshot) return
      // 成功：value 已写入且选区完整覆盖整条路径
      if (v.length > 0 && el.selectionStart === 0 && el.selectionEnd === v.length) {
        log.info(`[path-edit] flush: select-all OK at attempt=${attempt} sel=${el.selectionStart}/${el.selectionEnd}`)
        return
      }
      // value 还没写入（空串）或选区又被后续写入重置 → 下一拍再试
      setTimeout(() => this._selectAllWhenReady(el, attempt + 1), 0)
    } catch { /* ignore */ }
  }

  trackByCrumb = (_: number, c: { path: string; label: string }): string => c.path || c.label

  /** 实际渲染的节点：折叠时首元素是「…」，其 `hidden` 携带被收起的前段（供下拉跳转） */
  get visibleCrumbs(): Array<{ label: string; path: string; ellipsis?: boolean; hidden?: Array<{ label: string; path: string }> }> {
    const src = this.pathCrumbs || []
    // 折叠数上限 = 段数 - 1（至少留一段真实路径，否则整条只剩「…」没法表示自己在哪）
    const n = Math.max(0, Math.min(this.crumbCollapse, src.length - 1))
    if (src === this._visSrc && n === this._visN) return this._visOut
    this._visSrc = src
    this._visN = n
    this._visOut = n > 0
      ? [
        { label: '…', path: '', ellipsis: true, hidden: src.slice(0, n).map(c => ({ label: c.label, path: c.path })) },
        ...src.slice(n),
      ]
      : src
    return this._visOut
  }

  /** 合并同一帧内的多次触底计算（Input 变化 + ResizeObserver 常常一起到） */
  private _scheduleCrumbFit(): void {
    if (this._crumbFitTimer !== null) return
    this._crumbFitTimer = setTimeout(() => {
      this._crumbFitTimer = null
      this._fitCrumbs()
    }, 0)
  }

  /**
   * 按地址栏实际可用宽度决定「前段收起几位」。
   *
   * ⛔ 这里刻意**不用** CSS 裁切当主机制：裁切只能把左边的节点切成半个字（`Dow…` 的根源是百分比
   *   max-width 在按内容收缩的容器里循环变小），用户还点不到被裁掉的那几层。
   *   现在改为：量出每段自然宽度 → 从尾部往回装 → 装不下就把最前面的收进「…」。
   *   保留尾部空白（8px）与固定的 ✎（18px + 2px）始终可见。
   */
  private _fitCrumbs(): void {
    if (this.pathEditing || this.pathPending || this.pathDisabled) {
      if (this.crumbCollapse !== 0) this.crumbCollapse = 0
      return
    }
    const crumbs = this.pathCrumbs || []
    const box = this.crumbsRef?.nativeElement
    if (!box || crumbs.length < 2) {
      if (this.crumbCollapse !== 0) this.crumbCollapse = 0
      return
    }
    // clientWidth 含左右内边距（6 / 4）；再预留 ✎（18 + 2 margin）与尾部最小空白 8
    const avail = box.clientWidth - 6 - 4 - 20 - 8
    if (avail <= 0) return
    const m = this._measureCrumbWidths(box, crumbs)
    if (!m) return
    const { widths, sepW, ellW } = m
    const sum = (arr: number[]): number => arr.reduce((a, b) => a + b, 0)
    let k = 0
    if (sum(widths) + sepW * (crumbs.length - 1) > avail) {
      // 至少收 1 段：逐段尝试，直到「…」+ 剩余段 + 其间连接符装得下
      for (k = 1; k < crumbs.length; k++) {
        const rest = sum(widths.slice(k)) + sepW * (crumbs.length - k)
        if (ellW + rest <= avail) break
      }
      if (k >= crumbs.length) k = crumbs.length - 1
    }
    if (k !== this.crumbCollapse) this.crumbCollapse = k
  }

  /**
   * 量出每段节点的**自然宽度**（含内边距），以及连接符 /「…」的宽度。
   * 用一个离屏探针（挂在同一个 `.sftp-root` 下，才能套用到同一套 CSS 与字体），量完立刻移除。
   */
  private _measureCrumbWidths(
    box: HTMLElement,
    crumbs: Array<{ label: string }>,
  ): { widths: number[]; sepW: number; ellW: number } | null {
    let probe: HTMLElement | null = null
    try {
      const doc = box.ownerDocument
      probe = doc.createElement('div')
      probe.style.cssText = 'position:absolute;left:-10000px;top:0;visibility:hidden;pointer-events:none;white-space:nowrap;'
      const strip = doc.createElement('span')
      strip.className = 'path-crumb-strip'
      // 探针里不让条收缩：量的是「这段本来要多宽」
      strip.style.flex = '0 0 auto'
      strip.style.justifyContent = 'flex-start'
      for (const c of crumbs) {
        const el = doc.createElement('span')
        el.className = 'path-crumb'
        el.textContent = c.label
        strip.appendChild(el)
      }
      const sepEl = doc.createElement('span')
      sepEl.className = 'path-sep'
      sepEl.textContent = '›'
      const ellEl = doc.createElement('span')
      ellEl.className = 'path-crumb'
      ellEl.textContent = '…'
      strip.append(sepEl, ellEl)
      probe.appendChild(strip)
      ;(box.parentElement || box).appendChild(probe)
      const widths = crumbs.map((_, i) => (strip.children[i] as HTMLElement).getBoundingClientRect().width)
      const sepW = sepEl.getBoundingClientRect().width
      const ellW = ellEl.getBoundingClientRect().width
      return { widths, sepW, ellW }
    } catch {
      return null
    } finally {
      try { probe?.remove() } catch { /* ignore */ }
    }
  }


  onPaneAreaMouseDown(event: MouseEvent): void {
    if ((event.target as HTMLElement).closest('.path-input')) return
    this.blurAllPathInputs()
  }

  private blurAllPathInputs(): void {
    const root = this.hostRef.nativeElement.closest('.sftp-root') ?? this.hostRef.nativeElement
    root.querySelectorAll('.path-input').forEach(node => {
      const el = node as HTMLInputElement
      if (document.activeElement === el) el.blur()
    })
    this.pathFocused = false
  }

  onColResizeMouseDown(col: string, event: MouseEvent): void {
    event.stopPropagation()
    this.colResizeStart.emit({ col, event })
  }

  onColResizeDblClick(col: string, event: MouseEvent): void {
    event.preventDefault()
    event.stopPropagation()
    this.colResizeAutoFit.emit({ col })
  }

  onHeaderDragOver(event: DragEvent): void {
    event.preventDefault()
    event.stopPropagation()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  }

  onColHeaderMouseDown(col: string, event: MouseEvent): void {
    if (event.button !== 0) return
    if ((event.target as HTMLElement).closest('.col-resize-handle')) return
    event.stopPropagation()
    this.colHeaderReorderStart.emit({ col, event })
  }

  blurPathInput(_el?: HTMLInputElement): void {
    this.blurAllPathInputs()
  }

  trackByCol = (_: number, col: string): string => col

  /** ★ 2026-09-28：分组行 trackBy——表头行按 key+折叠态（折叠变化强制重建行），条目行按完整路径 */
  trackGroupRowFn = (_: number, row: any): string => {
    if (!row) return ''
    return row.kind === 'header'
      ? `h|${row.bucketKey}|${row.collapsed ? 1 : 0}`
      : `e|${row.entry?.fullPath || ''}`
  }

  colHeaderLabel(col: string): string { return this.colHeaderLabelFn(col) }
  colValue(col: string, e: any): string { return this.colValueFn(col, e) }
  isSelected(e: any): boolean { return this.isSelectedFn(e) }

  /**
   * ★ 2026-09-28：分组表头的「选中」态——模板不支持箭头函数，逻辑收进组件方法。
   * ★ 2026-09-29（七，用户定稿）：**去掉条目数门槛**，通用规则 = 「组内有任意条目被选中即高亮」，
   *   并给出两档强度（模板据此分别绑定 .selected / .partial）：
   *     'all'     组内**全部**条目都在选中集 → 与条目选中同色的实底（.selected），整组连成一块；
   *     'partial' 组内**部分**条目被选中 → 同色半透明底（.partial），表达「该组有选中内容」，
   *               同时与组内未选中条目区分开，不会被误读成「整组已选」；
   *     'none'    组内无选中 → 不高亮。
   *   单条目分组只可能 all / none，故「选中唯一那条文件 → 表头实底亮」。
   *   历史：原实现是「items.length > 1 且整组选中」的 ≥2 门槛（2026-09-29 为避免「选中唯一条目时
   *   表头跟着亮、像选了两项」而加），随后在全选场景又放宽为「>1 项 或 列表全选」——两次都把
   *   「表头亮」绑在条目数 / 全选这类旁证上。用户实测：全选、非全选只选部分，两种场景都认为表头该亮
   *   → 判定依据彻底改为「组内选中比例」。（.nav-focus 键盘游标是另一套语义，见 isNavFocusedHeader。）
   *   性能：单趟遍历组内条目计数（不选中的组也要遍历完才知道 selected === 0）；组内条目数 =
   *   同扩展名文件数，量级远小于整个列表。模板侧两次求值各遍历一遍，如需再省可改 ngClass 单次调用。
   */
  groupSelState(row: any): 'all' | 'partial' | 'none' {
    const items = row && row.kind === 'header' ? row.items : null
    if (!items || !items.length) return 'none'
    let selected = 0
    for (const e of items) if (this.isSelectedFn(e)) selected++
    if (selected === 0) return 'none'
    return selected === items.length ? 'all' : 'partial'
  }

  /** ★ 2026-09-29：方向键游标是否停在该条目行（条目行的导航键就是 fullPath） */
  isNavFocusedEntry(e: any): boolean {
    return !!this.navFocusKey && !!e && this.navFocusKey === e.fullPath
  }

  /** ★ 2026-09-29：方向键游标是否停在该分组头行（导航键 = NAV_HEADER_KEY_PREFIX + bucketKey） */
  isNavFocusedHeader(row: any): boolean {
    return !!this.navFocusKey
      && !!row && row.kind === 'header' && row.bucketKey != null
      && this.navFocusKey === NAV_HEADER_KEY_PREFIX + row.bucketKey
  }
  sortArrow(col: string): string { return this.sortArrowFn(col) }

  inaccessiblePrefix(e: any): string {
    return this.isLocal && e.inaccessible ? '* ' : ''
  }

  /** ★ 2026-09-08 issue #16：是否为链接（符号链接 / Windows .lnk 快捷方式），叠加角标 */
  isLinkEntry(e: any): boolean {
    return !!(e?.isSymlink || e?.linkTarget)
  }

  /** 链接角标悬停提示：符号链接与快捷方式分别用不同文案 */
  linkBadgeTitle(e: any): string {
    const t = (k: string) => (this.i18n ? this.i18n.t(k) : '')
    return e?.isSymlink ? t('file.symlink') : t('file.shortcut')
  }

  /** ★ 2026-09-08 issue #16：本地面板 Windows .lnk 快捷方式去掉后缀显示（与资源管理器一致）。
   *  仅对「有 linkTarget 且非真 symlink 且以 .lnk 结尾」的本地条目生效；远程与真符号链接保持原名。 */
  displayName(e: any): string {
    const name: string = e?.name || ''
    if (this.isLocal && !e?.isSymlink && e?.linkTarget && /\.lnk$/i.test(name)) {
      return name.replace(/\.lnk$/i, '')
    }
    return name
  }

  /** 是否为隐藏文件/文件夹（与 filterByHidden 同规则：名称以 '.' 开头），列表中淡化显示 */
  isHiddenEntry(e: any): boolean {
    return typeof e?.name === 'string' && e.name.startsWith('.')
  }

  onSortCol(col: string): void {
    const mapped = col === 'date' ? 'modified' : col === 'created' ? 'birthtime' : col
    this.sort.emit({ col: mapped })
  }
}
