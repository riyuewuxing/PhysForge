import type { PresetSpec } from '@physforge/sim-sdk';
import type { ElectrostaticInductionParams } from './engine.js';

export const electrostaticInductionPresets: readonly PresetSpec<ElectrostaticInductionParams>[] = [
  {
    id: 'conductor-near-far',
    name: '1. 枕形导体感应起电（近异远同）',
    description: '带正电橡胶/玻璃棒靠近彼此接触的绝缘导体 A、B，近端 A 感应出负电荷，远端 B 感应出等量正电荷，总净电荷守恒为零。',
    params: {
      mode: 'conductor-induction',
      rodChargeMicroC: 6,
      rodDistanceM: 0.75,
      separated: false,
      grounded: false,
      shieldOn: false,
      electroscopeInitMicroC: 0,
    },
  },
  {
    id: 'conductor-grounded',
    name: '2. 导体接地导出远端电荷（接地只留近端异种电）',
    description: '人教版核心易错点：无论接在 A 端还是 B 端，人体与大地成为新的“远端”，远端正电荷被中和，近端负电荷被带电棒束缚保留。',
    params: {
      mode: 'conductor-induction',
      rodChargeMicroC: 6,
      rodDistanceM: 0.7,
      separated: false,
      grounded: true,
      shieldOn: false,
      electroscopeInitMicroC: 0,
    },
  },
  {
    id: 'electroscope-foil',
    name: '3. 验电器同种/异种电荷张角检验',
    description: '验电器原带 +2 μC 正电，将带正电或负电棒靠近金属球，观察金属箔片因电荷转移产生的张角增大或先合拢再张开现象。',
    params: {
      mode: 'electroscope',
      rodChargeMicroC: 5,
      rodDistanceM: 0.85,
      separated: false,
      grounded: false,
      shieldOn: false,
      electroscopeInitMicroC: 2,
    },
  },
  {
    id: 'faraday-shielding',
    name: '4. 法拉第金属网罩静电屏蔽（E_内 ≈ 0）',
    description: '金属网罩在外部强电场下瞬间完成静电平衡，感应电荷产生的附加场强与外场等大反向，罩内合场强趋近于零，保护内部小验电器。',
    params: {
      mode: 'shielding',
      rodChargeMicroC: 8,
      rodDistanceM: 0.9,
      separated: false,
      grounded: false,
      shieldOn: true,
      electroscopeInitMicroC: 0,
    },
  },
];
