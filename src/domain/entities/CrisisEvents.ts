import { BaseCrisisEvent } from '../models/BaseCrisisEvent';
import { GameAction } from '../models/GameAction';

export class HeatwaveEvent extends BaseCrisisEvent {
  constructor() {
    super(
      'heatwave',
      'xiaodian',
      'sun',
      { zh: '高温负荷', en: 'Heat load' },
      { zh: '持续高温推升制冷峰值', en: 'Persistent heat drives a cooling peak' },
      {
        zh: '连续热夜让小店区商业与居民制冷负荷同时攀升，晚高峰备用容量快速收窄。',
        en: 'Hot nights raise residential and commercial cooling demand in Xiaodian, squeezing evening reserves.',
      },
      { zh: '文献关系 · 情景参数', en: 'Literature relationship · scenario parameter' },
      {
        demandMultiplier: 1.34,
        renewableMultiplier: 0.94,
        hazard: 0.68,
        exposure: 0.88,
        baseLoss: 18,
        carbonPressure: 4,
      },
      [
        new GameAction(
          'heat-storage',
          { zh: '释放储能顶峰', en: 'Dispatch storage at peak' },
          { zh: '在晚高峰分时释放电池，保住关键负荷。', en: 'Time battery discharge to protect critical evening loads.' },
          { cost: 14, supply: 25, storageUse: 13, stability: 6, resilience: 2, satisfaction: 2, actionFit: 0.94 },
          { zh: '可靠保供', en: 'Reliable supply' },
          {
            key: 'storageCapacity',
            minimum: 12,
            label: { zh: '需要至少 12 MWh 储能', en: 'Requires at least 12 MWh storage' },
          },
        ),
        new GameAction(
          'heat-demand-response',
          { zh: '需求响应与错峰', en: 'Demand response' },
          { zh: '向楼宇发出降载激励，短时减少非关键用电。', en: 'Reward buildings for shifting non-critical demand.' },
          {
            cost: 11,
            demandReduction: 22,
            stability: 4,
            resilience: 3,
            satisfaction: -2,
            preparedness: 0.03,
            longTermSavings: 2,
            actionFit: 0.88,
            upgrades: { efficiency: 0.02 },
          },
          { zh: '需求侧', en: 'Demand-side' },
        ),
        new GameAction(
          'heat-fossil-backup',
          { zh: '启动燃气应急机组', en: 'Start gas backup' },
          { zh: '快速补足缺口，但将锁入更高排放与燃料成本。', en: 'Close the gap quickly at the cost of emissions and fuel.' },
          { cost: 8, supply: 37, fossilEnergy: 37, stability: 9, emissions: 10, resilience: -2, actionFit: 0.72 },
          { zh: '高碳保供', en: 'Carbon backup' },
        ),
      ],
    );
  }
}

export class FloodEvent extends BaseCrisisEvent {
  constructor() {
    super(
      'flood',
      'yingze',
      'cloud-rain',
      { zh: '暴雨内涝', en: 'Urban flood' },
      { zh: '强降雨冲击迎泽低洼片区', en: 'Cloudburst hits low-lying Yingze' },
      {
        zh: '短时强降雨超过部分排水节点能力，道路积水正在靠近变电与公共服务设施。',
        en: 'Intense rainfall exceeds local drainage and threatens substations and public services.',
      },
      { zh: '水文关系 · 教育模拟', en: 'Hydrology relationship · educational simulation' },
      {
        demandMultiplier: 1.08,
        renewableMultiplier: 0.67,
        hazard: 0.82,
        exposure: 0.78,
        baseLoss: 24,
        carbonPressure: 2,
      },
      [
        new GameAction(
          'flood-drainage',
          { zh: '抢修排水关键节点', en: 'Repair drainage chokepoints' },
          { zh: '清理泵站与易堵节点，并铺设临时导流。', en: 'Clear pumps and chokepoints, then deploy temporary diversion.' },
          {
            cost: 22,
            resilience: 9,
            satisfaction: 3,
            preparedness: 0.06,
            actionFit: 1,
            upgrades: { drainage: 0.1 },
          },
          { zh: '基础设施', en: 'Infrastructure' },
        ),
        new GameAction(
          'flood-inspection',
          { zh: '网格巡查优先', en: 'Prioritize field checks' },
          { zh: '先核查积水点与重点住户，再精准调度物资。', en: 'Verify flood points and priority households before dispatch.' },
          {
            cost: 12,
            resilience: 6,
            satisfaction: 6,
            preparedness: 0.08,
            fieldVerification: 0.1,
            localKnowledge: 0.07,
            actionFit: 0.96,
          },
          { zh: '地方知识', en: 'Local knowledge' },
        ),
        new GameAction(
          'flood-emergency-grid',
          { zh: '应急电力保障', en: 'Emergency power bridge' },
          { zh: '调入移动电源，优先保障医院与泵站。', en: 'Bring mobile power to hospitals and pumping stations.' },
          { cost: 16, supply: 24, importEnergy: 18, stability: 7, emissions: 5, satisfaction: 5, actionFit: 0.82 },
          { zh: '关键服务', en: 'Critical services' },
        ),
      ],
    );
  }
}

export class ColdSnapEvent extends BaseCrisisEvent {
  constructor() {
    super(
      'cold-snap',
      'jinyuan',
      'snowflake',
      { zh: '寒潮供暖', en: 'Cold-wave heating' },
      { zh: '寒潮叠加老旧建筑热损失', en: 'Cold wave exposes inefficient buildings' },
      {
        zh: '晋源片区供暖需求陡增，老旧建筑与脆弱家庭的能源负担风险同步上升。',
        en: 'Heating demand surges in Jinyuan while inefficient buildings raise household energy stress.',
      },
      { zh: '山西转型情境 · 情景参数', en: 'Shanxi transition context · scenario parameter' },
      {
        demandMultiplier: 1.29,
        renewableMultiplier: 0.79,
        hazard: 0.71,
        exposure: 0.72,
        baseLoss: 20,
        carbonPressure: 6,
      },
      [
        new GameAction(
          'cold-clean-heat',
          { zh: '重点住户清洁供暖补贴', en: 'Targeted clean-heat support' },
          { zh: '优先支持脆弱家庭，兼顾保暖、公平与减排。', en: 'Protect vulnerable households while lowering heat emissions.' },
          {
            cost: 24,
            demandReduction: 10,
            emissions: -4,
            resilience: 5,
            satisfaction: 9,
            actionFit: 0.98,
            upgrades: { cleanHeat: 0.09 },
          },
          { zh: '公平转型', en: 'Just transition' },
        ),
        new GameAction(
          'cold-insulation',
          { zh: '建筑保温快改', en: 'Rapid insulation retrofit' },
          { zh: '封堵热损失并改造控制系统，收益延续至后续回合。', en: 'Seal heat loss and upgrade controls for lasting savings.' },
          {
            cost: 22,
            demandReduction: 16,
            resilience: 6,
            satisfaction: 4,
            longTermSavings: 4,
            actionFit: 0.9,
            upgrades: { efficiency: 0.05 },
          },
          { zh: '长期节能', en: 'Long-term efficiency' },
        ),
        new GameAction(
          'cold-grid-redundancy',
          { zh: '增加电网冗余', en: 'Add grid redundancy' },
          { zh: '改接备用线路，减少单点故障。', en: 'Reroute backup feeders to remove single points of failure.' },
          {
            cost: 28,
            supply: 14,
            stability: 5,
            resilience: 8,
            longTermSavings: 2,
            actionFit: 0.88,
            upgrades: { gridRedundancy: 0.09 },
          },
          { zh: '韧性投资', en: 'Resilience investment' },
        ),
      ],
    );
  }
}

export class RenewableFaultEvent extends BaseCrisisEvent {
  constructor() {
    super(
      'renewable-fault',
      'jiancaoping',
      'wind',
      { zh: '新能源波动', en: 'Renewable volatility' },
      { zh: '风光出力波动叠加设备故障', en: 'Renewable dip meets equipment failure' },
      {
        zh: '尖草坪能源带风速骤降，逆变与并网设备告警让可用出力进一步下降。',
        en: 'A wind lull and converter alarms cut output across the Jiancaoping energy belt.',
      },
      { zh: '工程关系 · 情景参数', en: 'Engineering relationship · scenario parameter' },
      {
        demandMultiplier: 1.06,
        renewableMultiplier: 0.42,
        hazard: 0.59,
        exposure: 0.84,
        baseLoss: 19,
        carbonPressure: 2,
      },
      [
        new GameAction(
          'renewable-import',
          { zh: '跨区购电', en: 'Interregional imports' },
          { zh: '以较高价格购买外部电力，快速稳住电网。', en: 'Buy higher-priced external power to stabilize the grid.' },
          { cost: 16, supply: 34, importEnergy: 34, stability: 7, emissions: 6, actionFit: 0.84 },
          { zh: '短期调度', en: 'Short-term dispatch' },
        ),
        new GameAction(
          'renewable-storage',
          { zh: '储能协同调度', en: 'Coordinate storage' },
          { zh: '分区释放储能并压低并网冲击。', en: 'Coordinate batteries to smooth the renewable shortfall.' },
          { cost: 14, supply: 25, storageUse: 14, stability: 6, resilience: 3, actionFit: 0.95 },
          { zh: '灵活性', en: 'Flexibility' },
          {
            key: 'storageCapacity',
            minimum: 12,
            label: { zh: '需要至少 12 MWh 储能', en: 'Requires at least 12 MWh storage' },
          },
        ),
        new GameAction(
          'renewable-microgrid',
          { zh: '微电网与检修投资', en: 'Microgrid and maintenance' },
          { zh: '修复并网设备，并建立可孤岛运行的示范微网。', en: 'Repair grid interfaces and establish an islandable microgrid.' },
          {
            cost: 30,
            supply: 12,
            stability: 3,
            resilience: 10,
            longTermSavings: 3,
            actionFit: 0.92,
            upgrades: { gridRedundancy: 0.12, renewableShare: 0.03 },
          },
          { zh: '系统升级', en: 'System upgrade' },
        ),
      ],
    );
  }
}

export class DustStormEvent extends BaseCrisisEvent {
  constructor() {
    super(
      'dust-storm',
      'wanbailin',
      'cloud',
      { zh: '空气与生态', en: 'Air and ecology' },
      { zh: '沙尘降低光伏效率并抬升健康压力', en: 'Dust cuts solar output and raises health stress' },
      {
        zh: '西山生态带遭遇沙尘，光伏积灰与呼吸健康风险同时显现。',
        en: 'Dust across the western hills fouls solar panels and raises respiratory risk.',
      },
      { zh: '气候风险方向 · 情景参数', en: 'Climate-risk direction · scenario parameter' },
      {
        demandMultiplier: 1.11,
        renewableMultiplier: 0.58,
        hazard: 0.63,
        exposure: 0.76,
        baseLoss: 16,
        carbonPressure: 3,
      },
      [
        new GameAction(
          'dust-shelters',
          { zh: '健康避护与过滤', en: 'Clean-air shelters' },
          { zh: '开放清洁空气空间并支援重点人群。', en: 'Open clean-air rooms and support vulnerable residents.' },
          { cost: 18, resilience: 5, satisfaction: 8, preparedness: 0.05, actionFit: 0.92 },
          { zh: '公共健康', en: 'Public health' },
        ),
        new GameAction(
          'dust-curtailment',
          { zh: '工业错峰降载', en: 'Industrial curtailment' },
          { zh: '压低高排放工序与尖峰需求，但影响部分产出。', en: 'Curtail high-emission processes and peak demand.' },
          { cost: 11, demandReduction: 18, emissions: -7, stability: 3, satisfaction: -3, actionFit: 0.85 },
          { zh: '减排优先', en: 'Emission-first' },
        ),
        new GameAction(
          'dust-clean-grid',
          { zh: '光伏清洁与电网检修', en: 'Clean solar and service grid' },
          { zh: '快速清洁组件并排查输电设备积尘故障。', en: 'Clean modules and inspect dust-sensitive grid equipment.' },
          {
            cost: 20,
            supply: 17,
            stability: 5,
            resilience: 4,
            longTermSavings: 2,
            actionFit: 0.97,
            upgrades: { gridRedundancy: 0.03 },
          },
          { zh: '运维', en: 'Maintenance' },
        ),
      ],
    );
  }
}

export class GridOverloadEvent extends BaseCrisisEvent {
  constructor() {
    super(
      'grid-overload',
      'xinghualing',
      'zap',
      { zh: '电网安全', en: 'Grid security' },
      { zh: '中心城区配电网过载', en: 'Downtown feeders are overloaded' },
      {
        zh: '杏花岭生活与公共服务负荷集中，多条馈线接近安全上限。',
        en: 'Concentrated civic and residential loads push several Xinghualing feeders near their limits.',
      },
      { zh: '工程关系 · 情景参数', en: 'Engineering relationship · scenario parameter' },
      {
        demandMultiplier: 1.22,
        renewableMultiplier: 0.86,
        hazard: 0.66,
        exposure: 0.92,
        baseLoss: 21,
        carbonPressure: 3,
      },
      [
        new GameAction(
          'grid-pricing',
          { zh: '动态电价与错峰', en: 'Dynamic peak pricing' },
          { zh: '发布分时价格，推动大用户主动移峰。', en: 'Use time-based pricing to shift major loads.' },
          { cost: 10, demandReduction: 20, stability: 5, satisfaction: -3, preparedness: 0.03, actionFit: 0.84 },
          { zh: '市场响应', en: 'Market response' },
        ),
        new GameAction(
          'grid-substation',
          { zh: '升级关键变电站', en: 'Upgrade key substations' },
          { zh: '扩容关键节点并部署自愈保护，后续持续受益。', en: 'Add capacity and self-healing protection for lasting benefits.' },
          {
            cost: 28,
            supply: 18,
            stability: 6,
            resilience: 9,
            longTermSavings: 3,
            actionFit: 0.95,
            upgrades: { gridRedundancy: 0.12 },
          },
          { zh: '长期基建', en: 'Long-term grid' },
        ),
        new GameAction(
          'grid-critical-services',
          { zh: '关键服务保供', en: 'Protect critical services' },
          { zh: '医院、交通和供水进入优先供电清单。', en: 'Prioritize hospitals, transit and water services.' },
          { cost: 16, supply: 14, stability: 4, resilience: 5, satisfaction: 8, actionFit: 0.91 },
          { zh: '公共服务', en: 'Public services' },
        ),
      ],
    );
  }
}

export const CRISIS_EVENTS = [
  new HeatwaveEvent(),
  new FloodEvent(),
  new ColdSnapEvent(),
  new RenewableFaultEvent(),
  new DustStormEvent(),
  new GridOverloadEvent(),
];

export const CRISIS_EVENT_BY_ID = new Map(CRISIS_EVENTS.map((event) => [event.id, event]));
