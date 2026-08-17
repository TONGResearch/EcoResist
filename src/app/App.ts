import { createIcons, icons } from 'lucide';
import { DISTRICT_BY_ID } from '../data/districts';
import { KNOWLEDGE_QUESTIONS, scoreAnswers } from '../data/quiz';
import { GameEngine } from '../domain/engine/GameEngine';
import {
  getDecisionTiming,
  simulateDistricts,
} from '../domain/engine/DistrictSimulation';
import type { BaseCrisisEvent } from '../domain/models/BaseCrisisEvent';
import type { GameAction } from '../domain/models/GameAction';
import type {
  DistrictId,
  DistrictTelemetry,
  GameState,
  Language,
  LocalizedText,
  MetricSnapshot,
  RoundResolution,
} from '../domain/models/types';
import { CityGame } from '../game/CityGame';
import type { MapViewState } from '../game/CityMapScene';
import { GameApiClient } from '../services/GameApiClient';
import { RuleBasedAdvisor } from '../services/RuleBasedAdvisor';
import { SyncedAnalytics } from '../services/SyncedAnalytics';
import { SyncedGameRepository } from '../services/SyncedGameRepository';
import { createSessionId } from '../utils/id';
import { clamp } from '../utils/math';

type MetricName = keyof MetricSnapshot;

const METRICS: Array<{
  key: MetricName;
  icon: string;
  label: LocalizedText;
  unit: LocalizedText;
  tone: string;
}> = [
  {
    key: 'stability',
    icon: 'gauge',
    label: { zh: '供能稳定', en: 'Supply' },
    unit: { zh: '分', en: 'pts' },
    tone: '#65dfb2',
  },
  {
    key: 'budget',
    icon: 'coins',
    label: { zh: '公共预算', en: 'Budget' },
    unit: { zh: '生态币', en: 'credits' },
    tone: '#f3c875',
  },
  {
    key: 'emissions',
    icon: 'cloud',
    label: { zh: '累积碳排', en: 'Carbon' },
    unit: { zh: 'tCO₂e', en: 'tCO₂e' },
    tone: '#f18a70',
  },
  {
    key: 'resilience',
    icon: 'shield-check',
    label: { zh: '城市韧性', en: 'Resilience' },
    unit: { zh: '分', en: 'pts' },
    tone: '#72b9ec',
  },
  {
    key: 'satisfaction',
    icon: 'heart-handshake',
    label: { zh: '民生满意', en: 'Wellbeing' },
    unit: { zh: '分', en: 'pts' },
    tone: '#d7df72',
  },
];

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function loc(value: LocalizedText, language: Language): string {
  return value[language];
}

function signed(value: number): string {
  return `${value > 0 ? '+' : ''}${value.toFixed(Math.abs(value) % 1 === 0 ? 0 : 1)}`;
}

export class App {
  private readonly engine = new GameEngine();
  private readonly api = GameApiClient.fromEnvironment();
  private readonly repository = new SyncedGameRepository(this.api);
  private readonly analytics = new SyncedAnalytics(this.api);
  private readonly advisor = new RuleBasedAdvisor();
  private state!: GameState;
  private cityGame?: CityGame;
  private selectedActionId?: string;
  private settlement?: RoundResolution;
  private notice = '';
  private aboutOpen = false;
  private soundOn = true;
  private districtFocus?: DistrictId;
  private telemetry: DistrictTelemetry[] = [];
  private liveTimer?: number;
  private pendingEffect?: {
    districtId: DistrictId;
    kind: 'repair' | 'power' | 'resilience' | 'emissions' | 'warning';
    label: string;
  };
  private mapView: MapViewState = { zoom: 1, x: 0, y: 0 };

  constructor(private readonly root: HTMLElement) {
    window.addEventListener('ecoresist:district-selected', this.handleDistrictSelected as EventListener);
    window.addEventListener('ecoresist:map-view', this.handleMapView as EventListener);
  }

  async mount(): Promise<void> {
    const loaded = await this.repository.load();
    this.state = loaded ?? this.engine.createInitialState(createSessionId(), 'zh', false);
    if (this.state.phase === 'game' && !this.state.currentEventId) {
      if (this.state.round >= this.state.maxRounds) {
        this.state = { ...this.state, phase: 'result' };
      } else {
        this.state = this.engine.prepareNextRound({ ...this.state, round: this.state.round + 1 });
      }
      await this.repository.save(this.state);
    }
    if (this.state.phase === 'game' && this.state.currentEventId && !this.state.currentEventStartedAt) {
      this.state = { ...this.state, currentEventStartedAt: Date.now() };
      await this.repository.save(this.state);
    }
    this.render();
  }

  private render(): void {
    this.stopLiveSimulation();
    this.cityGame?.destroy();
    this.cityGame = undefined;
    const screen = (() => {
      switch (this.state.phase) {
        case 'welcome':
          return this.renderWelcome();
        case 'pretest':
          return this.renderQuiz('pre');
        case 'briefing':
          return this.renderBriefing();
        case 'game':
          return this.renderGame();
        case 'result':
          return this.renderResult();
      }
    })();
    this.root.innerHTML = `${screen}${this.renderAboutOverlay()}`;
    this.bindCommonActions();
    this.bindPhaseActions();
    createIcons({ icons });
    if (this.state.phase === 'game') {
      this.mountCityMap();
      this.startLiveSimulation();
    }
  }

  private renderBrand(): string {
    return `
      <div class="brand" aria-label="EcoResist AI">
        <span class="brand-mark"><i data-lucide="leaf"></i></span>
        <span><strong>EcoResist</strong><small>TAIYUAN · AI</small></span>
      </div>`;
  }

  private renderTopControls(): string {
    const language = this.state.language;
    return `
      <div class="top-controls">
        <div class="language-switch" aria-label="${language === 'zh' ? '语言选择' : 'Language selection'}">
          <button class="${language === 'zh' ? 'active' : ''}" data-language="zh">中</button>
          <button class="${language === 'en' ? 'active' : ''}" data-language="en">EN</button>
        </div>
        <button class="icon-button" data-action="toggle-sound" aria-label="${language === 'zh' ? '切换声音' : 'Toggle sound'}">
          <i data-lucide="${this.soundOn ? 'volume-2' : 'volume-x'}"></i>
        </button>
        <button class="icon-button" data-action="show-about" aria-label="${language === 'zh' ? '游戏说明' : 'About the game'}">
          <i data-lucide="info"></i>
        </button>
      </div>`;
  }

  private renderWelcome(): string {
    const language = this.state.language;
    const zh = language === 'zh';
    return `
      <main class="welcome-screen">
        <div class="welcome-map" aria-hidden="true"></div>
        <div class="welcome-shade" aria-hidden="true"></div>
        <header class="welcome-header">
          ${this.renderBrand()}
          ${this.renderTopControls()}
        </header>
        <section class="hero-copy">
          <div class="eyebrow"><span></span>${zh ? '太原城市能源韧性模拟' : 'TAIYUAN URBAN RESILIENCE SIMULATION'}</div>
          <h1>${zh ? '让每一次选择，<br><em>点亮一座更有韧性的城。</em>' : 'Every decision can<br><em>power a more resilient city.</em>'}</h1>
          <p>${zh
            ? '你将担任城市能源与气候行动负责人。在 8 个治理回合中，应对高温、暴雨、寒潮与电网故障，在可靠、低碳、公平和可负担之间找到平衡。'
            : 'Lead the city through eight rounds of heat, storms, cold waves and grid stress. Balance reliability, carbon, fairness and affordability.'}</p>
          <div class="hero-actions">
            <button class="primary-button hero-button" data-action="begin-onboarding">
              <span>${zh ? '进入城市指挥中心' : 'Enter the command center'}</span>
              <i data-lucide="arrow-up-right"></i>
            </button>
            <div class="session-note"><i data-lucide="shield-check"></i>${zh ? '无需账号 · 本地匿名存档' : 'No account · anonymous local save'}</div>
          </div>
        </section>
        <aside class="problem-ribbon" aria-label="${zh ? '项目要解决的问题' : 'Problem statement'}">
          <span class="ribbon-index">01</span>
          <div><b>${zh ? '从被动学习到真实决策' : 'From passive learning to active decisions'}</b><small>${zh ? '场景化取舍，而不是单向讲授' : 'Scenario trade-offs, not one-way teaching'}</small></div>
          <span class="ribbon-index">02</span>
          <div><b>${zh ? '可解释的个性化引导' : 'Explainable personalized guidance'}</b><small>${zh ? 'AI 建议不替代地方判断' : 'AI advice never replaces local judgment'}</small></div>
          <span class="ribbon-index">03</span>
          <div><b>${zh ? '连接地方真实情境' : 'Grounded local context'}</b><small>${zh ? '公开趋势 + 透明教育模拟参数' : 'Public trends + transparent simulation parameters'}</small></div>
        </aside>
        ${this.notice ? `<div class="toast" role="status">${escapeHtml(this.notice)}</div>` : ''}
      </main>`;
  }

  private renderQuiz(stage: 'pre' | 'post'): string {
    const language = this.state.language;
    const zh = language === 'zh';
    const isPost = stage === 'post';
    return `
      <main class="flow-screen">
        <header class="flow-header">${this.renderBrand()}${this.renderTopControls()}</header>
        <section class="flow-shell quiz-shell">
          <div class="flow-progress"><span style="width:${isPost ? 100 : 18}%"></span></div>
          <div class="flow-heading">
            <span class="step-kicker">${isPost ? (zh ? '学习回顾' : 'LEARNING REVIEW') : (zh ? '入场校准 · 约 1 分钟' : 'ENTRY CHECK · ABOUT 1 MIN')}</span>
            <h1>${isPost ? (zh ? '再看一次，你会怎么判断？' : 'How would you decide now?') : (zh ? '先了解你的能源判断方式' : 'Let’s calibrate your energy instincts')}</h1>
            <p>${zh ? '这不是考试，答案只用于生成本局学习反馈。' : 'This is not a test. Answers only shape your learning feedback.'}</p>
          </div>
          <form id="knowledge-form" class="question-list">
            ${KNOWLEDGE_QUESTIONS.map(
              (question, questionIndex) => `
                <fieldset class="question-card">
                  <legend><span>0${questionIndex + 1}</span>${escapeHtml(loc(question.prompt, language))}</legend>
                  <div class="option-list">
                    ${question.options
                      .map(
                        (option, optionIndex) => `
                          <label class="quiz-option">
                            <input type="radio" name="q${questionIndex}" value="${optionIndex}" />
                            <span class="radio-mark"></span>
                            <span>${escapeHtml(loc(option, language))}</span>
                          </label>`,
                      )
                      .join('')}
                  </div>
                </fieldset>`,
            ).join('')}
            <div class="form-footer">
              <span class="form-message" role="status">${escapeHtml(this.notice)}</span>
              <button type="submit" class="primary-button">
                ${isPost ? (zh ? '生成学习复盘' : 'Generate learning review') : (zh ? '提交并继续' : 'Submit and continue')}
                <i data-lucide="arrow-right"></i>
              </button>
            </div>
          </form>
        </section>
      </main>`;
  }

  private renderBriefing(): string {
    const language = this.state.language;
    const zh = language === 'zh';
    const rules = [
      {
        icon: 'gauge',
        title: zh ? '守住供能' : 'Keep power flowing',
        copy: zh ? '未满足需求会快速压低稳定性与满意度。' : 'Unserved demand quickly erodes stability and wellbeing.',
      },
      {
        icon: 'coins',
        title: zh ? '管理预算' : 'Protect the budget',
        copy: zh ? '建设成本、危机损失与长期节省都进入结算。' : 'Actions, crisis losses and long-term savings all count.',
      },
      {
        icon: 'cloud-sun',
        title: zh ? '控制累积排放' : 'Limit cumulative carbon',
        copy: zh ? '应急化石保供有效，但会推高未来转型成本。' : 'Fossil backup works now but raises future transition cost.',
      },
      {
        icon: 'shield-check',
        title: zh ? '积累韧性' : 'Build resilience',
        copy: zh ? '巡查、地方知识与基建升级会改变后续风险。' : 'Field checks, local knowledge and infrastructure reshape later risk.',
      },
    ];
    return `
      <main class="flow-screen briefing-screen">
        <header class="flow-header">${this.renderBrand()}${this.renderTopControls()}</header>
        <section class="briefing-layout">
          <div class="briefing-visual">
            <img src="./assets/taiyuan-resilience-map.png" alt="${zh ? '原创太原二维韧性城市地图' : 'Original 2D resilience map of Taiyuan'}" />
            <div class="map-caption"><span>${zh ? '治理范围' : 'GOVERNANCE AREA'}</span><b>${zh ? '太原六城区简化情景' : 'Six-district Taiyuan scenario'}</b></div>
          </div>
          <div class="briefing-copy">
            <span class="step-kicker">${zh ? '任务简报' : 'MISSION BRIEFING'}</span>
            <h1>${zh ? '你的目标不是拿满分，<br>而是保留城市的选择。' : 'Your goal is not a perfect score.<br>It is to preserve the city’s options.'}</h1>
            <p>${zh ? '每回合查看事件与城市状态，从三个方案中选择一个。AI 会提供风险线索，但不会替你做决定。' : 'Review the crisis and city state each round, then choose one of three responses. AI offers risk signals but never decides for you.'}</p>
            <div class="rule-grid">
              ${rules.map((rule) => `<article><i data-lucide="${rule.icon}"></i><div><b>${rule.title}</b><span>${rule.copy}</span></div></article>`).join('')}
            </div>
            <div class="simulation-note">
              <i data-lucide="flask-conical"></i>
              <span><b>${zh ? '透明模拟声明' : 'Transparent simulation note'}</b>${zh ? '城市数值为教育情景参数，不是现实工程预测。变量关系依据公开资料与通用方法设计。' : 'City values are educational scenario parameters, not engineering forecasts. Relationships use public sources and common methods.'}</span>
            </div>
            <button class="primary-button launch-button" data-action="launch-game">${zh ? '开始第 1 回合' : 'Start round 1'}<i data-lucide="play"></i></button>
          </div>
        </section>
      </main>`;
  }

  private renderGame(): string {
    const language = this.state.language;
    const zh = language === 'zh';
    const event = this.engine.getEvent(
      this.settlement?.historyItem.eventId ?? this.state.currentEventId,
    );
    if (!event) {
      return `<main class="error-screen"><h1>${zh ? '正在加载城市事件…' : 'Loading city event…'}</h1></main>`;
    }
    const advisorBrief = this.advisor.getRoundBrief({ state: this.state, eventId: event.id });
    this.telemetry = simulateDistricts(this.state, event);
    const timing = getDecisionTiming(this.state.currentEventStartedAt);
    const incidentDistrict = DISTRICT_BY_ID.get(event.district);
    const focusedTelemetry = this.telemetry.find((item) => item.districtId === this.districtFocus);
    const focusedDistrict = this.districtFocus ? DISTRICT_BY_ID.get(this.districtFocus) : undefined;
    return `
      <main class="game-screen">
        <header class="game-header">
          ${this.renderBrand()}
          <div class="round-heading">
            <span>${zh ? '治理周期' : 'GOVERNANCE CYCLE'}</span>
            <b>${zh ? `第 ${this.state.round} / ${this.state.maxRounds} 回合` : `ROUND ${this.state.round} / ${this.state.maxRounds}`}</b>
          </div>
          ${this.renderTopControls()}
        </header>
        <section class="metrics-strip" aria-label="${zh ? '城市核心指标' : 'Core city indicators'}">
          ${METRICS.map((metric) => this.renderMetric(metric)).join('')}
        </section>
        <section class="command-grid realtime-command-grid">
          <div class="map-panel">
            <div class="map-toolbar">
              <div><span class="live-dot"></span>${zh ? '六区同步运行 · 城市时间 1×' : 'SIX DISTRICTS RUNNING · CITY TIME 1×'}</div>
              <div class="map-legend"><span><i></i>${zh ? '正常' : 'Normal'}</span><span><i class="alert"></i>${zh ? '危机' : 'Crisis'}</span></div>
            </div>
            <div id="city-map" role="img" aria-label="${zh ? '可缩放拖拽的太原实时城市地图' : 'Zoomable, pannable live city map of Taiyuan'}"></div>
            <div class="map-zoom-controls" aria-label="${zh ? '地图缩放控制' : 'Map zoom controls'}">
              <button data-action="zoom-in" aria-label="${zh ? '放大地图' : 'Zoom in'}"><i data-lucide="plus"></i></button>
              <span data-role="zoom-label">${Math.round(this.mapView.zoom * 100)}%</span>
              <button data-action="zoom-out" aria-label="${zh ? '缩小地图' : 'Zoom out'}"><i data-lucide="minus"></i></button>
              <button data-action="reset-view" aria-label="${zh ? '重置地图视角' : 'Reset map view'}"><i data-lucide="locate-fixed"></i></button>
            </div>
            <div class="map-hint"><i data-lucide="mouse-pointer-2"></i>${zh ? '滚轮缩放 · 拖拽移动 · 点击城区处置' : 'Wheel to zoom · drag to pan · select a district'}</div>
            <div class="incident-clock ${timing.overdueSeconds > 0 ? 'overdue' : ''}" data-role="incident-clock">
              <span><i data-lucide="${timing.overdueSeconds > 0 ? 'triangle-alert' : 'timer'}"></i>${zh ? '危机影响' : 'CRISIS IMPACT'}</span>
              <b data-role="clock-value">${timing.overdueSeconds > 0 ? `+${Math.ceil(timing.overdueSeconds)}s` : `${Math.ceil(timing.remainingSeconds)}s`}</b>
              <small data-role="clock-caption">${timing.overdueSeconds > 0 ? (zh ? '已逾期，损失持续上升' : 'Overdue — losses keep rising') : (zh ? '建议响应窗口' : 'Recommended response window')}</small>
              <div><i data-role="clock-progress" style="width:${clamp(timing.escalation * 100, 2, 100)}%"></i></div>
            </div>
          </div>
          <aside class="decision-panel">
            ${focusedDistrict && focusedTelemetry
              ? this.renderDistrictCommandPanel(event, focusedDistrict.id, focusedTelemetry, advisorBrief, focusedDistrict.id === event.district)
              : this.renderCityLivePanel(event, incidentDistrict?.name[language] ?? '', timing)}
          </aside>
        </section>
        <footer class="game-footer">
          <span><i data-lucide="lock-keyhole"></i>${zh ? `匿名会话 ${escapeHtml(this.state.sessionId)}` : `Anonymous session ${escapeHtml(this.state.sessionId)}`}</span>
          <span>${zh ? '教育模拟参数 · 非现实工程预测' : 'Educational parameters · not an engineering forecast'}</span>
          <button data-action="reset-game"><i data-lucide="rotate-ccw"></i>${zh ? '重新开始' : 'Restart'}</button>
        </footer>
        ${this.renderSettlement(event)}
      </main>`;
  }

  private renderCityLivePanel(event: BaseCrisisEvent, incidentName: string, timing: ReturnType<typeof getDecisionTiming>): string {
    const zh = this.state.language === 'zh';
    const mostStressed = [...this.telemetry].sort((a, b) => b.risk - a.risk);
    return `
      <div class="live-panel-heading"><span>${zh ? '城市运行总览' : 'CITY OPERATIONS'}</span><h1>${zh ? '地图不是背景，六区正在同时变化' : 'All six districts are changing now'}</h1><p>${zh ? `当前 ${incidentName} 出现“${loc(event.title, this.state.language)}”。点击红色城区进入现场处置；其他城区也在同步运行。` : `${incidentName} is facing “${loc(event.title, this.state.language)}”. Select the red district to respond while the rest of the city keeps running.`}</p></div>
      <button data-focus-district="${event.district}" class="live-incident-card"><div class="event-icon"><i data-lucide="${event.icon}"></i></div><div><span>${zh ? '正在发生' : 'ACTIVE INCIDENT'}</span><b>${escapeHtml(loc(event.title, this.state.language))}</b><small>${zh ? `预计影响已上升 ${timing.impactGrowth}%` : `Estimated impact +${timing.impactGrowth}%`}</small></div><i data-lucide="chevron-right"></i></button>
      <div class="district-live-list" data-role="district-live-list">${mostStressed.map((item) => this.renderDistrictLiveRow(item)).join('')}</div>
      <div class="interaction-prompt"><i data-lucide="map-pin"></i><span><b>${zh ? '请直接点击地图城区' : 'Select a district on the map'}</b>${zh ? '查看实时参数；只有危机所在城区会显示处置方案。' : 'Inspect live telemetry; response actions appear only at the incident district.'}</span></div>`;
  }

  private renderDistrictLiveRow(item: DistrictTelemetry): string {
    const district = DISTRICT_BY_ID.get(item.districtId);
    if (!district) return '';
    const zh = this.state.language === 'zh';
    return `<button data-focus-district="${item.districtId}" class="district-live-row ${item.isIncidentDistrict ? 'critical' : ''}"><i></i><span><b>${escapeHtml(loc(district.name, this.state.language))}</b><small>${item.reserve >= 0 ? (zh ? '供能有余量' : 'Supply reserve') : (zh ? '供能缺口' : 'Supply gap')} ${item.reserve >= 0 ? '+' : ''}${item.reserve} MW</small></span><em>${zh ? '风险' : 'RISK'} ${Math.round(item.risk)}</em></button>`;
  }

  private renderDistrictCommandPanel(event: BaseCrisisEvent, districtId: DistrictId, telemetry: DistrictTelemetry, advisorBrief: LocalizedText, isIncident: boolean): string {
    const district = DISTRICT_BY_ID.get(districtId);
    const language = this.state.language;
    const zh = language === 'zh';
    if (!district) return '';
    return `
      <div class="district-command-heading ${isIncident ? 'critical' : ''}"><button data-action="close-district"><i data-lucide="arrow-left"></i></button><div><span>${escapeHtml(loc(district.identity, language))}</span><h1>${escapeHtml(loc(district.name, language))}</h1></div><em>${isIncident ? (zh ? '危机中' : 'CRITICAL') : (zh ? '运行中' : 'RUNNING')}</em></div>
      <div class="district-telemetry-grid" data-role="focused-telemetry"><article><span>${zh ? '实时供能' : 'LIVE POWER'}</span><b data-field="power">${telemetry.power}</b><small>MW</small></article><article><span>${zh ? '实时负荷' : 'LIVE DEMAND'}</span><b data-field="demand">${telemetry.demand}</b><small>MW</small></article><article><span>${zh ? '风险指数' : 'RISK INDEX'}</span><b data-field="risk">${Math.round(telemetry.risk)}</b><small>/100</small></article><article><span>${zh ? '区域状态' : 'CONDITION'}</span><b data-field="condition">${Math.round(telemetry.condition)}</b><small>/100</small></article></div>
      <div class="micro-trend"><span>${zh ? '风险变化速率' : 'RISK VELOCITY'}</span><b data-field="trend">${telemetry.trend > 0 ? '+' : ''}${telemetry.trend}</b><small>${zh ? '每秒 · 实时刷新' : 'per sec · live'}</small></div>
      ${isIncident ? `
        <div class="event-header compact-event-header"><div class="event-icon"><i data-lucide="${event.icon}"></i></div><div><span>${escapeHtml(loc(event.category, language))}</span><h2>${escapeHtml(loc(event.title, language))}</h2></div><span class="round-chip">R${this.state.round}</span></div>
        <p class="event-description">${escapeHtml(loc(event.description, language))}</p>
        <div class="advisor-note"><span class="advisor-avatar"><i data-lucide="sparkles"></i></span><p>${escapeHtml(loc(advisorBrief, language))}</p></div>
        <div class="action-heading"><div><span>${zh ? '现场处置' : 'FIELD RESPONSE'}</span><b>${zh ? '选择后效果将在此城区播放' : 'The outcome will animate here'}</b></div><small>${zh ? '城市仍在计时' : 'CLOCK RUNNING'}</small></div>
        <div class="action-list compact-actions">${event.actions.map((action, index) => this.renderAction(event, action, index)).join('')}</div>
        <button class="primary-button confirm-button" data-action="confirm-action" ${this.selectedActionId ? '' : 'disabled'}>${zh ? '派出行动队' : 'Deploy response'}<i data-lucide="radio-tower"></i></button>
      ` : `<div class="district-stable-message"><i data-lucide="activity"></i><span><b>${zh ? '该区暂无主危机' : 'No primary incident here'}</b>${zh ? '参数仍随城市供需实时变化。可返回地图选择红色地区处置当前危机。' : 'Telemetry continues to change with city operations. Return to the map and select the red district to respond.'}</span></div><button class="secondary-button return-to-incident" data-focus-district="${event.district}"><i data-lucide="locate-fixed"></i>${zh ? '定位当前危机' : 'Locate active incident'}</button>`}
    `;
  }

  private renderMetric(metric: (typeof METRICS)[number]): string {
    const value = this.state.metrics[metric.key];
    const language = this.state.language;
    const progress = metric.key === 'budget'
      ? clamp((value / 120) * 100, 0, 100)
      : metric.key === 'emissions'
        ? clamp(100 - ((value - 60) / 300) * 100, 4, 100)
        : clamp(value, 0, 100);
    return `
      <article class="metric-card" style="--metric-tone:${metric.tone}">
        <i data-lucide="${metric.icon}"></i>
        <div class="metric-copy"><span>${loc(metric.label, language)}</span><b>${Math.round(value)} <small>${loc(metric.unit, language)}</small></b><div class="metric-bar"><i style="width:${progress}%"></i></div></div>
      </article>`;
  }

  private renderAction(_event: BaseCrisisEvent, action: GameAction, index: number): string {
    const language = this.state.language;
    const zh = language === 'zh';
    const available = action.isAvailable(this.state.metrics.budget, this.state.infrastructure);
    const selected = this.selectedActionId === action.id;
    const requirementText = !available
      ? this.state.metrics.budget < action.effect.cost
        ? zh ? '预算不足' : 'Insufficient budget'
        : action.requirement ? loc(action.requirement.label, language) : ''
      : '';
    const cues = [
      action.effect.supply > 0 ? `${zh ? '供能' : 'Supply'} +${action.effect.supply}` : '',
      action.effect.demandReduction > 0 ? `${zh ? '降需' : 'Demand'} −${action.effect.demandReduction}` : '',
      action.effect.resilience !== 0 ? `${zh ? '韧性' : 'Resilience'} ${signed(action.effect.resilience)}` : '',
      action.effect.emissions !== 0 ? `${zh ? '排放' : 'Carbon'} ${signed(action.effect.emissions)}` : '',
    ].filter(Boolean).slice(0, 2);
    return `
      <button class="action-card ${selected ? 'selected' : ''} ${available ? '' : 'unavailable'}" data-action-id="${action.id}" ${available ? '' : 'disabled'} aria-pressed="${selected}">
        <span class="action-index">0${index + 1}</span>
        <span class="action-main"><b>${escapeHtml(loc(action.title, language))}</b><small>${escapeHtml(loc(action.description, language))}</small><span class="action-cues">${cues.map((cue) => `<em>${cue}</em>`).join('')}</span></span>
        <span class="action-cost"><b>${action.effect.cost}</b><small>EcoCredits</small></span>
        ${requirementText ? `<span class="requirement-warning"><i data-lucide="lock"></i>${escapeHtml(requirementText)}</span>` : ''}
      </button>`;
  }

  private renderSettlement(event: BaseCrisisEvent): string {
    if (!this.settlement) return '';
    const language = this.state.language;
    const zh = language === 'zh';
    const result = this.settlement;
    return `
      <div class="modal-backdrop live-settlement-backdrop" role="presentation">
        <section class="settlement-modal" role="dialog" aria-modal="true" aria-labelledby="settlement-title">
          <div class="modal-accent"></div>
          <header>
            <div><span>${zh ? `第 ${result.historyItem.round} 回合已结算` : `ROUND ${result.historyItem.round} RESOLVED`}</span><h2 id="settlement-title">${escapeHtml(loc(event.title, language))}</h2></div>
            <span class="outcome-badge ${result.historyItem.supply.unserved > 5 ? 'warning' : ''}"><i data-lucide="${result.historyItem.supply.unserved > 5 ? 'triangle-alert' : 'circle-check'}"></i>${result.historyItem.supply.unserved > 5 ? (zh ? '仍有供电缺口' : 'Gap remains') : (zh ? '关键负荷已覆盖' : 'Critical load covered')}</span>
          </header>
          <div class="delta-grid">
            ${METRICS.map((metric) => {
              const delta = result.deltas[metric.key];
              const positive = metric.key === 'emissions' ? delta <= 0 : delta >= 0;
              return `<article><span>${loc(metric.label, language)}</span><b>${Math.round(result.state.metrics[metric.key])}</b><em class="${positive ? 'positive' : 'negative'}">${signed(delta)}</em></article>`;
            }).join('')}
          </div>
          <div class="resolution-grid">
            <article>
              <span>${zh ? '供需平衡' : 'POWER BALANCE'}</span>
              <div class="balance-row"><b>${result.historyItem.supply.available}</b><i data-lucide="arrow-right"></i><b>${result.historyItem.supply.demand}</b><small>MWh ${zh ? '可用 / 需求' : 'available / demand'}</small></div>
              <div class="balance-bar"><i style="width:${clamp((result.historyItem.supply.available / result.historyItem.supply.demand) * 100, 0, 100)}%"></i></div>
            </article>
            <article>
              <span>${zh ? '风险机制' : 'RISK MECHANISM'}</span>
              <div class="risk-pairs"><p><b>${Math.round(result.historyItem.risk.preparedness * 100)}%</b>${zh ? '准备度' : 'Preparedness'}</p><p><b>${Math.round(result.historyItem.risk.actionFit * 100)}%</b>${zh ? '行动匹配' : 'Action fit'}</p><p><b>${result.historyItem.risk.avoidedLoss}</b>${zh ? '避免损失' : 'Avoided loss'}</p></div>
            </article>
          </div>
          <div class="advisor-result"><span><i data-lucide="sparkles"></i>AI</span><p>${escapeHtml(loc(result.advisor, language))}</p></div>
          ${result.terminalReason ? `<p class="terminal-reason"><i data-lucide="triangle-alert"></i>${escapeHtml(loc(result.terminalReason, language))}</p>` : ''}
          <footer>
            <span>${escapeHtml(loc(result.historyItem.summary, language))}</span>
            <button class="primary-button" data-action="settlement-next">${result.isTerminal || this.state.round >= this.state.maxRounds ? (zh ? '查看城市结局' : 'View city outcome') : (zh ? '进入下一回合' : 'Continue to next round')}<i data-lucide="arrow-right"></i></button>
          </footer>
        </section>
      </div>`;
  }

  private renderResult(): string {
    const language = this.state.language;
    const zh = language === 'zh';
    const outcome = this.engine.evaluateOutcome(this.state);
    const postComplete = this.state.postTestAnswers.length === KNOWLEDGE_QUESTIONS.length;
    if (!postComplete) {
      return this.renderQuiz('post');
    }
    const gain = this.state.postTestScore - this.state.preTestScore;
    const counterfactual = this.engine.getCounterfactual(this.state);
    return `
      <main class="result-screen" style="--outcome:${outcome.accent}">
        <header class="result-header">${this.renderBrand()}${this.renderTopControls()}</header>
        <section class="outcome-hero">
          <div class="outcome-copy">
            <span>${escapeHtml(loc(outcome.eyebrow, language))}</span>
            <h1>${escapeHtml(loc(outcome.title, language))}</h1>
            <p>${escapeHtml(loc(outcome.description, language))}</p>
            <div class="outcome-actions">
              <button class="primary-button" data-action="reset-game"><i data-lucide="rotate-ccw"></i>${zh ? '再挑战一次' : 'Play again'}</button>
              <span><i data-lucide="badge-check"></i>SDG 7 · SDG 13</span>
            </div>
          </div>
          <div class="score-orbit">
            <div class="orbit-ring"><span>${Math.round((this.state.metrics.stability + this.state.metrics.resilience + this.state.metrics.satisfaction) / 3)}</span><small>${zh ? '综合韧性分' : 'COMPOSITE'}</small></div>
            <div class="orbit-label one">${zh ? '可靠' : 'RELIABLE'}</div><div class="orbit-label two">${zh ? '低碳' : 'LOW-CARBON'}</div><div class="orbit-label three">${zh ? '公平' : 'EQUITABLE'}</div>
          </div>
        </section>
        <section class="review-grid">
          <article class="review-card metric-review">
            <header><span>${zh ? '最终城市状态' : 'FINAL CITY STATE'}</span><b>${zh ? '五项指标' : 'Five indicators'}</b></header>
            ${METRICS.map((metric) => `<div class="review-metric"><span>${loc(metric.label, language)}</span><div><i style="width:${metric.key === 'emissions' ? clamp(100 - ((this.state.metrics.emissions - 60) / 300) * 100, 4, 100) : clamp(metric.key === 'budget' ? this.state.metrics.budget / 1.2 : this.state.metrics[metric.key], 0, 100)}%;background:${metric.tone}"></i></div><b>${Math.round(this.state.metrics[metric.key])}</b></div>`).join('')}
          </article>
          <article class="review-card knowledge-review">
            <header><span>${zh ? '学习变化' : 'LEARNING CHANGE'}</span><b>${zh ? '前测 / 后测' : 'Pre / post'}</b></header>
            <div class="knowledge-score"><div><span>${this.state.preTestScore}</span><small>/ 3 ${zh ? '前测' : 'PRE'}</small></div><i data-lucide="arrow-right"></i><div><span>${this.state.postTestScore}</span><small>/ 3 ${zh ? '后测' : 'POST'}</small></div><em>${gain >= 0 ? '+' : ''}${gain}</em></div>
            <p>${gain > 0 ? (zh ? '你对“可靠供能不等于单纯增加装机”的理解更完整了。' : 'Your understanding of reliability beyond capacity became more complete.') : (zh ? '可继续从关键决策时间线回看供能与韧性的取舍。' : 'Use the decision timeline to revisit supply–resilience trade-offs.')}</p>
          </article>
          <article class="review-card timeline-review">
            <header><span>${zh ? '关键决策时间线' : 'DECISION TIMELINE'}</span><b>${this.state.history.length} ${zh ? '个回合记录' : 'recorded rounds'}</b></header>
            <div class="decision-timeline">
              ${this.state.history.map((item) => {
                const event = this.engine.getEvent(item.eventId);
                const action = event?.actions.find((candidate) => candidate.id === item.actionId);
                return `<div><span>R${item.round}</span><i class="${item.supply.unserved > 5 ? 'warning' : ''}"></i><p><b>${event ? escapeHtml(loc(event.title, language)) : item.eventId}</b><small>${action ? escapeHtml(loc(action.title, language)) : item.actionId} · ${zh ? '缺口' : 'gap'} ${item.supply.unserved} MWh</small></p></div>`;
              }).join('')}
            </div>
          </article>
          <article class="review-card counterfactual-review">
            <header><span>${zh ? '反事实对照' : 'COUNTERFACTUAL'}</span><b>${zh ? '另一条可能路径' : 'One alternative path'}</b></header>
            <div class="counterfactual-icon"><i data-lucide="git-compare-arrows"></i></div>
            <p>${escapeHtml(loc(counterfactual, language))}</p>
          </article>
        </section>
        <footer class="result-footer"><span>${zh ? 'AI 辅助个性化复盘 · 所有结果来自透明规则引擎' : 'AI-assisted personalized review · all outcomes use a transparent rules engine'}</span><button data-action="show-about">${zh ? '查看方法说明' : 'View methodology'}<i data-lucide="arrow-up-right"></i></button></footer>
      </main>`;
  }

  private renderAboutOverlay(): string {
    if (!this.aboutOpen) return '';
    const zh = this.state.language === 'zh';
    return `
      <div class="modal-backdrop about-backdrop">
        <section class="about-modal" role="dialog" aria-modal="true" aria-labelledby="about-title">
          <button class="icon-button close-about" data-action="close-about" aria-label="${zh ? '关闭' : 'Close'}"><i data-lucide="x"></i></button>
          <span class="step-kicker">${zh ? '模型与隐私' : 'MODEL & PRIVACY'}</span>
          <h2 id="about-title">${zh ? '透明、匿名、可替换的原型' : 'A transparent, anonymous and replaceable prototype'}</h2>
          <div class="about-grid">
            <article><i data-lucide="flask-conical"></i><b>${zh ? '教育模拟' : 'Educational simulation'}</b><p>${zh ? '数值为公开关系支持的情景参数，不代表太原真实工程预测。' : 'Values are scenario parameters grounded in public relationships, not engineering forecasts for Taiyuan.'}</p></article>
            <article><i data-lucide="bot"></i><b>${zh ? '本地规则顾问' : 'Local rules advisor'}</b><p>${zh ? '当前 AI 反馈由透明规则生成，不调用外部模型，也不替玩家决策。' : 'Current AI feedback uses transparent local rules, calls no external model and never decides for the player.'}</p></article>
            <article><i data-lucide="shield-check"></i><b>${zh ? '设备内存档' : 'On-device save'}</b><p>${zh ? '不收集姓名、邮箱或精确位置；存档仅保留在当前浏览器。' : 'No name, email or precise location is collected; the save stays in this browser.'}</p></article>
          </div>
          <button class="primary-button" data-action="close-about">${zh ? '我知道了' : 'Got it'}</button>
        </section>
      </div>`;
  }

  private bindCommonActions(): void {
    this.root.querySelectorAll<HTMLButtonElement>('[data-language]').forEach((button) => {
      button.addEventListener('click', () => {
        this.state = { ...this.state, language: button.dataset.language as Language };
        this.repository.save(this.state);
        this.render();
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-action="show-about"]').forEach((button) => {
      button.addEventListener('click', () => {
        this.aboutOpen = true;
        this.render();
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-action="close-about"]').forEach((button) => {
      button.addEventListener('click', () => {
        this.aboutOpen = false;
        this.render();
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-action="toggle-sound"]').forEach((button) => {
      button.addEventListener('click', () => {
        this.soundOn = !this.soundOn;
        this.render();
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-action="reset-game"]').forEach((button) => {
      button.addEventListener('click', () => void this.resetGame());
    });
  }

  private bindPhaseActions(): void {
    if (this.state.phase === 'welcome') {
      this.root.querySelector('[data-action="begin-onboarding"]')?.addEventListener('click', () => {
        this.state = { ...this.state, consent: true, phase: 'pretest' };
        this.repository.save(this.state);
        this.analytics.record({ sessionId: this.state.sessionId, name: 'session_started' });
        this.notice = '';
        this.render();
      });
    }

    const knowledgeForm = this.root.querySelector<HTMLFormElement>('#knowledge-form');
    knowledgeForm?.addEventListener('submit', (event) => {
      event.preventDefault();
      const formData = new FormData(knowledgeForm);
      const answers = KNOWLEDGE_QUESTIONS.map((_, index) => Number(formData.get(`q${index}`)));
      if (answers.some((answer) => Number.isNaN(answer))) {
        this.notice = this.state.language === 'zh' ? '请先完成全部 3 题。' : 'Please answer all three questions.';
        this.render();
        return;
      }
      const score = scoreAnswers(answers);
      if (this.state.phase === 'pretest') {
        this.state = { ...this.state, preTestAnswers: answers, preTestScore: score, phase: 'briefing' };
        this.analytics.record({ sessionId: this.state.sessionId, name: 'quiz_completed' });
      } else {
        this.state = { ...this.state, postTestAnswers: answers, postTestScore: score };
      }
      this.repository.save(this.state);
      this.notice = '';
      this.render();
    });

    this.root.querySelector('[data-action="launch-game"]')?.addEventListener('click', () => {
      this.state = this.engine.prepareNextRound({ ...this.state, phase: 'game', round: 1 });
      this.repository.save(this.state);
      this.render();
    });

    if (this.state.phase === 'game') {
      this.root.querySelectorAll<HTMLElement>('[data-focus-district]').forEach((button) => {
        button.addEventListener('click', () => this.focusDistrict(button.dataset.focusDistrict as DistrictId));
      });
      this.root.querySelector('[data-action="close-district"]')?.addEventListener('click', () => {
        this.districtFocus = undefined;
        this.selectedActionId = undefined;
        this.render();
      });
      this.root.querySelector('[data-action="zoom-in"]')?.addEventListener('click', () => this.cityGame?.zoomIn());
      this.root.querySelector('[data-action="zoom-out"]')?.addEventListener('click', () => this.cityGame?.zoomOut());
      this.root.querySelector('[data-action="reset-view"]')?.addEventListener('click', () => this.cityGame?.resetView());
      this.root.querySelectorAll<HTMLButtonElement>('[data-action-id]').forEach((button) => {
        button.addEventListener('click', () => {
          this.selectedActionId = button.dataset.actionId;
          this.render();
        });
      });
      this.root.querySelector('[data-action="confirm-action"]')?.addEventListener('click', () => {
        if (!this.selectedActionId) return;
        try {
          const activeEvent = this.engine.getEvent(this.state.currentEventId);
          const action = activeEvent?.actions.find((candidate) => candidate.id === this.selectedActionId);
          const timing = getDecisionTiming(this.state.currentEventStartedAt);
          this.settlement = this.engine.resolveRound(this.state, this.selectedActionId, timing.elapsedSeconds);
          this.state = this.settlement.state;
          this.pendingEffect = activeEvent && action
            ? {
                districtId: activeEvent.district,
                kind: action.effect.emissions > 4
                  ? 'emissions'
                  : action.effect.supply > 18
                    ? 'power'
                    : action.effect.resilience > 5
                      ? 'resilience'
                      : 'repair',
                label: `${loc(action.title, this.state.language)} · ${this.settlement.historyItem.supply.unserved > 5 ? (this.state.language === 'zh' ? '仍有缺口' : 'gap remains') : (this.state.language === 'zh' ? '行动生效' : 'deployed')}`,
              }
            : undefined;
          this.analytics.record({
            sessionId: this.state.sessionId,
            name: 'decision_confirmed',
            round: this.state.round,
            eventId: this.settlement.historyItem.eventId,
            actionId: this.selectedActionId,
          });
          this.repository.save(this.state);
          this.render();
        } catch (error) {
          this.notice = error instanceof Error ? error.message : 'Action failed.';
          this.render();
        }
      });
      this.root.querySelector('[data-action="settlement-next"]')?.addEventListener('click', () => {
        if (!this.settlement) return;
        if (this.settlement.isTerminal || this.state.round >= this.state.maxRounds) {
          this.state = { ...this.state, phase: 'result' };
          this.analytics.record({ sessionId: this.state.sessionId, name: 'game_completed' });
        } else {
          this.state = this.engine.prepareNextRound({ ...this.state, round: this.state.round + 1 });
        }
        this.selectedActionId = undefined;
        this.settlement = undefined;
        this.districtFocus = undefined;
        this.pendingEffect = undefined;
        this.repository.save(this.state);
        this.render();
      });
    }
  }

  private mountCityMap(): void {
    const parent = this.root.querySelector<HTMLElement>('#city-map');
    const event = this.engine.getEvent(
      this.settlement?.historyItem.eventId ?? this.state.currentEventId,
    );
    if (!parent || !event) return;
    this.cityGame = new CityGame(parent, {
      language: this.state.language,
      round: this.state.round,
      maxRounds: this.state.maxRounds,
      affectedDistrict: event.district,
      selectedDistrict: this.districtFocus,
      stability: this.state.metrics.stability,
      resilience: this.state.metrics.resilience,
      telemetry: this.telemetry.length ? this.telemetry : simulateDistricts(this.state, event),
      view: this.mapView,
    });
    if (this.pendingEffect) {
      const effect = this.pendingEffect;
      this.pendingEffect = undefined;
      window.setTimeout(() => this.cityGame?.playEffect(effect), 260);
    }
  }

  private readonly handleDistrictSelected = (event: CustomEvent<{ districtId: DistrictId }>): void => {
    this.focusDistrict(event.detail.districtId);
  };

  private readonly handleMapView = (event: CustomEvent<MapViewState>): void => {
    this.mapView = { ...event.detail };
    const label = this.root.querySelector<HTMLElement>('[data-role="zoom-label"]');
    if (label) label.textContent = `${Math.round(event.detail.zoom * 100)}%`;
  };

  private focusDistrict(districtId: DistrictId): void {
    if (this.state.phase !== 'game' || this.settlement) return;
    this.districtFocus = districtId;
    this.selectedActionId = undefined;
    this.render();
  }

  private startLiveSimulation(): void {
    if (this.state.phase !== 'game' || this.settlement) return;
    this.liveTimer = window.setInterval(() => this.updateLiveSimulation(), 500);
  }

  private stopLiveSimulation(): void {
    if (this.liveTimer !== undefined) {
      window.clearInterval(this.liveTimer);
      this.liveTimer = undefined;
    }
  }

  private updateLiveSimulation(): void {
    if (this.state.phase !== 'game' || this.settlement) return;
    const event = this.engine.getEvent(this.state.currentEventId);
    if (!event) return;
    const timing = getDecisionTiming(this.state.currentEventStartedAt);
    this.telemetry = simulateDistricts(this.state, event);
    this.cityGame?.update({
      language: this.state.language,
      round: this.state.round,
      maxRounds: this.state.maxRounds,
      affectedDistrict: event.district,
      selectedDistrict: this.districtFocus,
      stability: this.state.metrics.stability,
      resilience: this.state.metrics.resilience,
      telemetry: this.telemetry,
      view: this.mapView,
    });
    const clock = this.root.querySelector<HTMLElement>('[data-role="incident-clock"]');
    const value = this.root.querySelector<HTMLElement>('[data-role="clock-value"]');
    const caption = this.root.querySelector<HTMLElement>('[data-role="clock-caption"]');
    const progress = this.root.querySelector<HTMLElement>('[data-role="clock-progress"]');
    if (clock && value && caption && progress) {
      const zh = this.state.language === 'zh';
      clock.classList.toggle('overdue', timing.overdueSeconds > 0);
      value.textContent = timing.overdueSeconds > 0 ? `+${Math.ceil(timing.overdueSeconds)}s` : `${Math.ceil(timing.remainingSeconds)}s`;
      caption.textContent = timing.overdueSeconds > 0 ? (zh ? '已逾期，损失持续上升' : 'Overdue — losses keep rising') : (zh ? '建议响应窗口' : 'Recommended response window');
      progress.style.width = `${clamp(timing.escalation * 100, 2, 100)}%`;
    }
    if (this.districtFocus) {
      const focused = this.telemetry.find((item) => item.districtId === this.districtFocus);
      const panel = this.root.querySelector<HTMLElement>('[data-role="focused-telemetry"]');
      if (focused && panel) {
        const set = (field: string, valueText: string) => {
          const element = panel.querySelector<HTMLElement>(`[data-field="${field}"]`);
          if (element) element.textContent = valueText;
        };
        set('power', String(focused.power));
        set('demand', String(focused.demand));
        set('risk', String(Math.round(focused.risk)));
        set('condition', String(Math.round(focused.condition)));
        const trend = this.root.querySelector<HTMLElement>('[data-field="trend"]');
        if (trend) trend.textContent = `${focused.trend > 0 ? '+' : ''}${focused.trend}`;
      }
    }
  }

  private async resetGame(): Promise<void> {
    const language = this.state.language;
    await this.repository.clear();
    this.state = this.engine.createInitialState(createSessionId(), language, false);
    this.selectedActionId = undefined;
    this.settlement = undefined;
    this.notice = '';
    this.aboutOpen = false;
    this.districtFocus = undefined;
    this.pendingEffect = undefined;
    this.mapView = { zoom: 1, x: 0, y: 0 };
    this.stopLiveSimulation();
    this.render();
  }
}
