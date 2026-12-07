/** Common fluorophores and their peaks (nm), so naming one fills them in. Approximate, from vendor spectra. */
export type FluorophorePreset = {
  key: string
  label: string
  excitation: number
  emission: number
  /** What a dye binds by itself (DAPI → DNA); a kind label. */
  binds?: string
  aliases?: string[]
}

export const FLUOROPHORES: FluorophorePreset[] = [
  { key: 'DAPI', label: 'DAPI', excitation: 358, emission: 461, binds: 'DNA' },
  {
    key: 'Hoechst33342',
    label: 'Hoechst 33342',
    excitation: 350,
    emission: 461,
    binds: 'DNA',
    aliases: ['hoechst']
  },
  { key: 'DRAQ5', label: 'DRAQ5', excitation: 647, emission: 681, binds: 'DNA' },
  {
    key: 'PropidiumIodide',
    label: 'Propidium iodide',
    excitation: 535,
    emission: 617,
    binds: 'DNA',
    aliases: ['pi']
  },
  { key: 'AF405', label: 'Alexa Fluor 405', excitation: 401, emission: 421 },
  { key: 'AF488', label: 'Alexa Fluor 488', excitation: 495, emission: 519 },
  { key: 'AF514', label: 'Alexa Fluor 514', excitation: 518, emission: 540 },
  { key: 'AF532', label: 'Alexa Fluor 532', excitation: 532, emission: 554 },
  { key: 'AF546', label: 'Alexa Fluor 546', excitation: 556, emission: 573 },
  { key: 'AF555', label: 'Alexa Fluor 555', excitation: 555, emission: 565 },
  { key: 'AF568', label: 'Alexa Fluor 568', excitation: 578, emission: 603 },
  { key: 'AF594', label: 'Alexa Fluor 594', excitation: 590, emission: 617 },
  { key: 'AF633', label: 'Alexa Fluor 633', excitation: 632, emission: 647 },
  { key: 'AF647', label: 'Alexa Fluor 647', excitation: 650, emission: 665 },
  { key: 'AF680', label: 'Alexa Fluor 680', excitation: 679, emission: 702 },
  { key: 'AF750', label: 'Alexa Fluor 750', excitation: 749, emission: 775 },
  { key: 'FITC', label: 'FITC', excitation: 495, emission: 519 },
  { key: 'TRITC', label: 'TRITC', excitation: 557, emission: 576 },
  { key: 'Cy2', label: 'Cy2', excitation: 492, emission: 508 },
  { key: 'Cy3', label: 'Cy3', excitation: 550, emission: 570 },
  { key: 'Cy5', label: 'Cy5', excitation: 649, emission: 670 },
  { key: 'Cy7', label: 'Cy7', excitation: 750, emission: 773 },
  { key: 'Atto488', label: 'ATTO 488', excitation: 501, emission: 523 },
  { key: 'Atto565', label: 'ATTO 565', excitation: 564, emission: 590 },
  { key: 'Atto647N', label: 'ATTO 647N', excitation: 646, emission: 664 },
  { key: 'StarOrange', label: 'Abberior STAR ORANGE', excitation: 589, emission: 616 },
  { key: 'StarRed', label: 'Abberior STAR RED', excitation: 638, emission: 655 },
  { key: 'SiR', label: 'SiR', excitation: 652, emission: 674 },
  { key: 'JF549', label: 'Janelia Fluor 549', excitation: 549, emission: 571 },
  { key: 'JF646', label: 'Janelia Fluor 646', excitation: 646, emission: 664 },
  { key: 'EGFP', label: 'EGFP', excitation: 488, emission: 507, aliases: ['gfp'] },
  { key: 'ECFP', label: 'ECFP', excitation: 433, emission: 475, aliases: ['cfp'] },
  { key: 'EYFP', label: 'EYFP', excitation: 514, emission: 527, aliases: ['yfp'] },
  { key: 'mCherry', label: 'mCherry', excitation: 587, emission: 610 },
  { key: 'tdTomato', label: 'tdTomato', excitation: 554, emission: 581 },
  { key: 'mScarlet', label: 'mScarlet', excitation: 569, emission: 594 },
  { key: 'DsRed', label: 'DsRed', excitation: 558, emission: 583 },
  { key: 'TagRFP', label: 'TagRFP', excitation: 555, emission: 584 }
]

const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '')

/** "Alexa Fluor 488", "alexa-488", "AF488" → the AF488 preset. */
export const presetOf = (name: string): FluorophorePreset | undefined => {
  const said = plain(name).replace(/^alexa(fluor)?/, 'af')
  if (!said) return undefined
  return FLUOROPHORES.find((p) =>
    [p.key, p.label, ...(p.aliases ?? [])].some(
      (n) => plain(n).replace(/^alexa(fluor)?/, 'af') === said
    )
  )
}

export const nm = (value: number) => `${value} nm`
