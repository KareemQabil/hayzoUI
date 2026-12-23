/** Internal strings of Slider and RangeSlider. Override any of them through `labels`. Values arrive already formatted. */
export interface SliderLabels {
  /** Second half of the name of the lower thumb: «السعر» + «الحد الأدنى». */
  lower: string
  upper: string
  /** Words, not a dash: a dash between two numbers can swap them on screen. */
  range: (from: string, to: string) => string
}

export const SLIDER_LABELS: { ar: SliderLabels; en: SliderLabels } = {
  ar: { lower: 'الحد الأدنى', upper: 'الحد الأعلى', range: (from, to) => `من ${from} إلى ${to}` },
  en: { lower: 'minimum', upper: 'maximum', range: (from, to) => `${from} to ${to}` },
}
