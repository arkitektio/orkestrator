import wasmUrl from '@rdkit/rdkit/RDKit_minimal.wasm?url'
import { useEffect, useState } from 'react'

/** RDKit.js (about 7 MB of wasm), loaded on first use. */
type RDKit = Awaited<ReturnType<typeof import('@rdkit/rdkit').default>>

let loading: Promise<RDKit> | null = null
const rdkit = () =>
  (loading ??= import('@rdkit/rdkit').then((m) => m.default({ locateFile: () => wasmUrl })))

const SYMBOLS = `H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge
As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy
Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn`.split(/\s+/)

type Atom = { z?: number; impHs?: number; chg?: number }
type MolJson = {
  defaults: { atom: Required<Pick<Atom, 'z' | 'impHs' | 'chg'>> }
  molecules: { atoms: Atom[] }[]
}

/** Hill order (C, H, then alphabetical; alphabetical throughout without carbon), net charge last. */
export const formulaOf = (json: MolJson): string => {
  const counts = new Map<string, number>()
  let charge = 0
  const add = (symbol: string, n: number) => counts.set(symbol, (counts.get(symbol) ?? 0) + n)
  for (const molecule of json.molecules)
    for (const atom of molecule.atoms) {
      const z = atom.z ?? json.defaults.atom.z
      add(SYMBOLS[z - 1] ?? `[${z}]`, 1)
      const hs = atom.impHs ?? json.defaults.atom.impHs
      if (hs) add('H', hs)
      charge += atom.chg ?? json.defaults.atom.chg
    }
  const carbon = counts.has('C')
  const order = [...counts.keys()].sort((a, b) => {
    const rank = (s: string) => (carbon ? (s === 'C' ? 0 : s === 'H' ? 1 : 2) : 2)
    return rank(a) - rank(b) || a.localeCompare(b)
  })
  const body = order.map((s) => (counts.get(s) === 1 ? s : `${s}${counts.get(s)}`)).join('')
  if (!charge) return body
  const size = Math.abs(charge) === 1 ? '' : Math.abs(charge)
  return `${body}${size}${charge > 0 ? '+' : '−'}`
}

export type Molecule = { svg: string; formula: string; weight: number }

/** Draw a SMILES and read its formula and average weight; null while loading, an error if it does not parse. */
export const useMolecule = (smiles: string | null | undefined, width = 260, height = 180) => {
  const key = smiles ? `${smiles}|${width}|${height}` : null
  const [state, setState] = useState<{ key?: string; molecule?: Molecule; error?: string }>({})
  useEffect(() => {
    if (!smiles || !key) return
    let live = true
    rdkit()
      .then((RDKit) => {
        const mol = RDKit.get_mol(smiles)
        if (!mol) throw new Error(`Not a structure RDKit can read: ${smiles}`)
        try {
          const molecule = {
            svg: mol.get_svg(width, height),
            formula: formulaOf(JSON.parse(mol.get_json())),
            weight: JSON.parse(mol.get_descriptors()).amw as number
          }
          if (live) setState({ key, molecule })
        } finally {
          mol.delete()
        }
      })
      .catch((e) => live && setState({ key, error: e instanceof Error ? e.message : String(e) }))
    return () => {
      live = false
    }
  }, [key, smiles, width, height])
  // A result for another structure is not this one's.
  return state.key === key ? state : {}
}
