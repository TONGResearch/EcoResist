import type { DistrictId, LocalizedText } from '../domain/models/types';

export interface DistrictDefinition {
  id: DistrictId;
  name: LocalizedText;
  identity: LocalizedText;
  mapX: number;
  mapY: number;
  color: number;
}

export const DISTRICTS: DistrictDefinition[] = [
  {
    id: 'jiancaoping',
    name: { zh: '尖草坪', en: 'Jiancaoping' },
    identity: { zh: '工业与风电带', en: 'Industry & wind' },
    mapX: 0.22,
    mapY: 0.19,
    color: 0xf1a54a,
  },
  {
    id: 'xinghualing',
    name: { zh: '杏花岭', en: 'Xinghualing' },
    identity: { zh: '行政生活区', en: 'Civic neighborhoods' },
    mapX: 0.73,
    mapY: 0.2,
    color: 0xe6c875,
  },
  {
    id: 'yingze',
    name: { zh: '迎泽', en: 'Yingze' },
    identity: { zh: '历史中心城区', en: 'Historic downtown' },
    mapX: 0.7,
    mapY: 0.45,
    color: 0xe27c55,
  },
  {
    id: 'wanbailin',
    name: { zh: '万柏林', en: 'Wanbailin' },
    identity: { zh: '西山生态能源带', en: 'Western eco-energy' },
    mapX: 0.25,
    mapY: 0.46,
    color: 0x77b978,
  },
  {
    id: 'jinyuan',
    name: { zh: '晋源', en: 'Jinyuan' },
    identity: { zh: '文化与滨水生态', en: 'Culture & lake ecology' },
    mapX: 0.25,
    mapY: 0.78,
    color: 0x57b1aa,
  },
  {
    id: 'xiaodian',
    name: { zh: '小店', en: 'Xiaodian' },
    identity: { zh: '高新与商业负荷区', en: 'High-tech & commerce' },
    mapX: 0.71,
    mapY: 0.77,
    color: 0x62a8dc,
  },
];

export const DISTRICT_BY_ID = new Map(DISTRICTS.map((district) => [district.id, district]));
