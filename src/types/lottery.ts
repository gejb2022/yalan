export type LotteryWave = "red" | "blue" | "green";

export interface LotteryDraw {
  issue: string;
  drawAt: string;
  drawDate: string;
  numbers: number[];
  waves: LotteryWave[];
  zodiacs: string[];
}

export interface BillEntry {
  id: string;
  kind: "income" | "expense";
  amount: number;
  note: string;
  date: string;
  issue?: string;
  createdAt?: string;
}

export interface FrequencyItem {
  label: string;
  count: number;
}

export interface LotteryStatistics {
  numberFrequency: FrequencyItem[];
  zodiacFrequency: FrequencyItem[];
  waveFrequency: FrequencyItem[];
  drawCount: number;
}
