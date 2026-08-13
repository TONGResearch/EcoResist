import type { LocalizedText } from '../domain/models/types';

export interface KnowledgeQuestion {
  id: string;
  prompt: LocalizedText;
  options: LocalizedText[];
  correctIndex: number;
  explanation: LocalizedText;
}

export const KNOWLEDGE_QUESTIONS: KnowledgeQuestion[] = [
  {
    id: 'reliability',
    prompt: {
      zh: '可再生能源装机增加后，城市是否一定不会停电？',
      en: 'Does more renewable capacity guarantee zero outages?',
    },
    options: [
      { zh: '是，只要装机足够多', en: 'Yes, if capacity is high enough' },
      { zh: '否，还需要储能、电网和需求管理', en: 'No, storage, grid and demand response still matter' },
      { zh: '否，因为可再生能源不能并网', en: 'No, renewables cannot connect to grids' },
    ],
    correctIndex: 1,
    explanation: {
      zh: '装机只是供能的一部分；出力时序、储能、输配能力和需求响应共同决定可靠性。',
      en: 'Capacity is one input; timing, storage, networks and demand response jointly determine reliability.',
    },
  },
  {
    id: 'preparedness',
    prompt: {
      zh: '同样的暴雨下，哪项更可能降低真实损失？',
      en: 'Under the same storm, what is most likely to reduce real losses?',
    },
    options: [
      { zh: '只发布一条全市预警', en: 'Issue one citywide alert only' },
      { zh: '现场核查、重点住户清单和物资准备', en: 'Field checks, priority-household lists and prepared resources' },
      { zh: '等待积水后再统计', en: 'Wait for flooding, then count impacts' },
    ],
    correctIndex: 1,
    explanation: {
      zh: '预警覆盖、现场核查和资源准备共同构成可执行的防灾能力。',
      en: 'Alert reach, field verification and resources turn warnings into preparedness.',
    },
  },
  {
    id: 'tradeoff',
    prompt: {
      zh: '短期启动化石备用电源的主要取舍是什么？',
      en: 'What is the central trade-off of fossil backup generation?',
    },
    options: [
      { zh: '稳定性上升，但预算和排放承压', en: 'Reliability rises while budget and emissions worsen' },
      { zh: '稳定性和减排一定同时改善', en: 'Reliability and emissions always improve together' },
      { zh: '只影响地图颜色', en: 'It only changes the map color' },
    ],
    correctIndex: 0,
    explanation: {
      zh: '高碳保供能快速缓解缺口，却会增加燃料支出、当期排放与长期转型风险。',
      en: 'Carbon backup closes gaps quickly but raises fuel costs, emissions and transition risk.',
    },
  },
];

export function scoreAnswers(answers: number[]): number {
  return KNOWLEDGE_QUESTIONS.reduce(
    (score, question, index) => score + (answers[index] === question.correctIndex ? 1 : 0),
    0,
  );
}
